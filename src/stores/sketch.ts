// スケッチを動かす iframe と、SVG / G-code / PNG の書き出し。
// iframe とのやりとりは lib/sketch-frame.ts、後処理と変換は converter/、用紙は page ストア、後処理の設定は postprocess ストアに任せる。

import { defineStore } from 'pinia';
import { computed, ref, shallowRef, watch } from 'vue';
import { SketchFrame, sketchUrl } from '@/lib/sketch-frame';
import { saveFile } from '@/lib/download';
import { loadConverter } from '@/lib/converter';
import { withDpi } from '@shared/png';
import { paperMm, type CanvasSize, type PageSettings } from '@shared/paper';
import { movesOrigin, postprocessSvg, type PostprocessResult } from '@converter/svg/postprocess';
import { usePageStore } from './page';
import { useSeedStore } from './seed';
import { useProfilesStore } from './profiles';
import { useDevSettingsStore } from './devSettings';
import { usePostprocessStore } from './postprocess';
import { useLogStore } from './log';

/** 実行中の操作。同時に 1 つだけ実行する */
export type SketchTask = 'capture' | 'svg' | 'gcode' | 'png';

type LoadedParams = Pick<PageSettings, 'width' | 'height' | 'layoutOrientation'>;

const SVG_TAGS = ['path', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'rect'];

function countElements(svg: string): Record<string, number> {
  return Object.fromEntries(
    SVG_TAGS.map((t) => [t, (svg.match(new RegExp(`<${t}[\\s>/]`, 'g')) ?? []).length] as const).filter(([, n]) => n),
  );
}

export const useSketchStore = defineStore('sketch', () => {
  const frame = shallowRef<SketchFrame | null>(null);
  const name = ref<string | null>(null);
  /** 読み込んだときの seed（ファイル名に使う） */
  const seed = ref<number | null>(null);
  /** 読み込んだときの用紙の値（いまの用紙の欄と違えば、読み込み直すと反映される） */
  const loaded = ref<LoadedParams | null>(null);
  /** sw-direct | page-relay（Service Worker がどちらで読んだか） */
  const source = ref<string | null>(null);
  const ready = ref(false);
  /** p5 のキャンバスの大きさ（px） */
  const canvas = ref<CanvasSize | null>(null);
  /** スケッチから取り出したままの SVG */
  const rawSvg = ref<string | null>(null);
  /** 後処理の結果（後処理に失敗したときは null で、取り出したままの SVG を使う） */
  const processed = shallowRef<PostprocessResult | null>(null);
  /** 保存とプレビューに使う SVG（後処理を通したもの） */
  const svg = ref<string | null>(null);
  const svgUrl = ref<string | null>(null);
  const busy = ref<SketchTask | null>(null);
  const svgStats = computed(() => (svg.value ? countElements(svg.value) : null));

  const layoutListeners = new Set<() => void>();
  const log = () => useLogStore();

  /** 取り出したままの SVG に、いまの設定で後処理をかけ直す */
  function reprocess(): void {
    const raw = rawSvg.value;
    processed.value = null;
    if (raw) {
      try {
        const t0 = performance.now();
        const r = postprocessSvg(raw, { ...usePostprocessStore().settings, paper: paperMm(usePageStore().page) });
        processed.value = r;
        if (r.svg !== raw) log().info(`postprocess in ${(performance.now() - t0).toFixed(1)} ms:`, r.report);
        r.warnings.forEach((w) => log().info('postprocess warning:', w));
      } catch (e) {
        log().error('postprocess failed (取り出したままの SVG を使います):', (e as Error).message);
      }
    }
    const text = processed.value?.svg ?? raw;
    if (svgUrl.value) URL.revokeObjectURL(svgUrl.value);
    svg.value = text;
    svgUrl.value = text ? URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })) : null;
  }

  function setSvg(text: string | null): void {
    rawSvg.value = text;
    reprocess();
  }

  // 後処理の設定や用紙を変えたら、取り出した SVG にかけ直す（取り出し直さなくてよい）
  watch(
    () => [{ ...usePostprocessStore().settings }, paperMm(usePageStore().page)],
    () => rawSvg.value && reprocess(),
    { deep: true },
  );

  /** 保存するファイル名: <スケッチ名>_seed<シード>.<拡張子> */
  const outputName = (ext: string): string => `${name.value ?? 'sketch'}_seed${seed.value}.${ext}`;

  /** iframe を受け取って使い始める（SketchViewport から 1 回だけ呼ぶ） */
  function attach(iframe: HTMLIFrameElement): void {
    frame.value = new SketchFrame(iframe, {
      onReady: (info) => {
        ready.value = true;
        log().info('sketch ready:', info);
      },
      onSketchError: (message) => log().error('sketch error:', message),
      onLayout: () => {
        canvas.value = frame.value?.canvasSize() ?? null;
        layoutListeners.forEach((fn) => fn());
      },
    });
  }

  async function load(sketchName: string | null): Promise<void> {
    if (!sketchName || !frame.value) return;
    const { page } = usePageStore();
    const current = useSeedStore().seed;
    const params: LoadedParams = { width: page.width, height: page.height, layoutOrientation: page.layoutOrientation };
    name.value = sketchName;
    seed.value = current;
    loaded.value = params;
    ready.value = false;
    canvas.value = null;
    source.value = null;
    setSvg(null);
    const url = sketchUrl(sketchName, { ...params, seed: current });
    const head = await fetch(url, { method: 'HEAD' });
    const header = (k: string) => head.headers.get(`X-Plototyper-${k}`);
    source.value = header('Source');
    log().info(`load ${url} → ${head.status} source=${source.value} bridge=${header('Bridge')}`);
    if (header('Errors')) log().error('  errors:', header('Errors'));
    frame.value.load(url);
  }

  /** 1 つずつ実行する（実行中は busy に名前を入れる） */
  async function run(task: SketchTask, action: (f: SketchFrame) => Promise<void>): Promise<void> {
    if (busy.value || !frame.value) return;
    busy.value = task;
    try {
      await action(frame.value);
    } catch (e) {
      log().error(`${task} failed:`, (e as Error).message, (e as { info?: unknown }).info ?? '');
    } finally {
      busy.value = null;
    }
  }

  async function captureNow(f: SketchFrame): Promise<string> {
    const msg = await f.captureSvg({ instanceShim: useDevSettingsStore().instanceShim });
    setSvg(msg.svg);
    log().info(`svg captured in ${msg.ms.toFixed(1)} ms (target=${msg.target}, shim=${msg.instanceShim})`, svgStats.value);
    return msg.svg;
  }

  return {
    name, seed, loaded, source, ready, canvas, rawSvg, processed, svg, svgUrl, svgStats, busy,
    frame,
    attach,
    load,
    reload: () => load(name.value),
    outputName,
    /** キャンバスの大きさが決まったときに呼ばれる関数を登録する */
    onLayout: (fn: () => void) => layoutListeners.add(fn),

    capture: () => run('capture', async (f) => void (await captureNow(f))),
    saveSvg: () => run('svg', async (f) => {
      saveFile(svg.value ?? (await captureNow(f)), 'image/svg+xml', outputName('svg'));
    }),
    /** 選んでいるプロファイルで G-code にして保存する。SVG がまだ無ければ先に取り出す */
    saveGcode: () => run('gcode', async (f) => {
      if (!rawSvg.value) await captureNow(f);
      const profiles = useProfilesStore();
      const options = profiles.options();
      const result = processed.value;
      const text = result ? result.forGcode(options.dpi) : rawSvg.value!;
      if (result?.placement && movesOrigin(options)) log().info(`gcode warning: プロファイル「${profiles.selected.name}」の origin が 0 以外なので、G-code は用紙の位置からずれます`);
      const converter = await loadConverter();
      const t0 = performance.now();
      const gcode = converter.convert(text, options);
      log().info(`gcode (${profiles.selected.name}): ${gcode.split('\n').length} lines, ${(performance.now() - t0).toFixed(0)} ms`);
      saveFile(gcode, 'text/plain', outputName('gcode'));
    }),
    /** キャンバスの px のまま PNG にし、用紙の欄の DPI を pHYs に書き込む */
    savePng: () => run('png', async (f) => {
      const { blob, width, height, density } = await f.capturePng();
      const { dpi } = usePageStore().page;
      const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
      saveFile(bytes, 'image/png', outputName('png'));
      log().info(`png: ${width} x ${height} px, ${dpi} dpi${density === 1 ? '' : ` (pixelDensity ${density} から縮小)`}`);
    }),
  };
});
