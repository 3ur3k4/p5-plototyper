// スケッチを動かす iframe と、SVG / G-code / PNG の書き出し。
// iframe とのやりとりは lib/sketch-frame.ts、変換は converter/、用紙は page ストアに任せる。

import { defineStore } from 'pinia';
import { computed, ref, shallowRef } from 'vue';
import { SketchFrame, sketchUrl } from '@/lib/sketch-frame';
import { saveFile } from '@/lib/download';
import { loadConverter } from '@/lib/converter';
import { withDpi } from '@shared/png';
import type { CanvasSize, PageSettings } from '@shared/paper';
import { usePageStore } from './page';
import { useSeedStore } from './seed';
import { useProfilesStore } from './profiles';
import { useDevSettingsStore } from './devSettings';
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
  const svg = ref<string | null>(null);
  const svgUrl = ref<string | null>(null);
  const busy = ref<SketchTask | null>(null);
  const svgStats = computed(() => (svg.value ? countElements(svg.value) : null));

  const layoutListeners = new Set<() => void>();
  const log = () => useLogStore();

  function setSvg(text: string | null): void {
    if (svgUrl.value) URL.revokeObjectURL(svgUrl.value);
    svg.value = text;
    svgUrl.value = text ? URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' })) : null;
  }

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
    name, seed, loaded, source, ready, canvas, svg, svgUrl, svgStats, busy,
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
      const text = svg.value ?? (await captureNow(f));
      const profiles = useProfilesStore();
      const converter = await loadConverter();
      const t0 = performance.now();
      const gcode = converter.convert(text, profiles.options());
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
