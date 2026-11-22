// 画面の配線: フォルダを選ぶ → 用紙を決めてスケッチを iframe で動かす → SVG を取り出す → G-code にする

import { getHandle, setHandle, getConfig, setConfig } from '../shared/handle-store.js';
import { listSketchNames, readPermission } from '../shared/folder.js';
import { DEFAULT_READ_MODE, newSeed } from '../shared/protocol.js';
import { startServiceWorker, answerRelayRequests } from './service-worker.js';
import { SketchFrame, sketchUrl } from './sketch-frame.js';
import { PageForm } from './page-form.js';
import { ViewControl } from './view-control.js';
import { ProfileStore } from './profile-store.js';
import { ProfilePanel } from './profile-panel.js';
import { withDpi } from '../shared/png.js';

const $ = (id) => document.getElementById(id);

function log(...args) {
  const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  $('log').textContent += `${new Date().toLocaleTimeString()}  ${line}\n`;
  $('log').scrollTop = $('log').scrollHeight;
  console.log('[plototyper]', ...args);
}

const state = { root: null, svg: null, sketchName: null, seed: null };

// --- フォルダ ---

async function showPermission() {
  if (!state.root) {
    $('folder').textContent = '（未選択）';
    $('grant').hidden = true;
    return 'none';
  }
  const permission = await readPermission(state.root);
  $('folder').textContent = `${state.root.name} — permission: ${permission}`;
  $('grant').hidden = permission === 'granted';
  return permission;
}

async function listSketches() {
  const list = $('sketches');
  list.replaceChildren();
  if (!state.root || (await showPermission()) !== 'granted') return;
  const names = await listSketchNames(state.root);
  list.append(...names.map((name) => new Option(name, name)));
  log(`found ${names.length} sketches with main.html`);
}

async function useHandle(handle) {
  state.root = handle;
  await setHandle(handle);
  log('saved folder handle to IndexedDB:', handle.name);
  await listSketches();
}

$('pick').addEventListener('click', async () => {
  try {
    await useHandle(await window.showDirectoryPicker({ id: 'plototyper-sketches', mode: 'read' }));
  } catch (e) {
    if (e.name !== 'AbortError') log('pick failed:', `${e.name}: ${e.message}`);
  }
});

$('grant').addEventListener('click', async () => {
  log('requestPermission →', await state.root.requestPermission({ mode: 'read' }));
  await listSketches();
});

$('readMode').addEventListener('change', async (e) => {
  await setConfig('readMode', e.target.value);
  log('SW read mode =', e.target.value);
});

// --- スケッチ ---

const sketch = new SketchFrame($('frame'), {
  onReady: (info) => log('sketch ready:', info),
  onSketchError: (message) => log('sketch error:', message),
  onLayout: () => view.fit(),
});

const page = new PageForm($('page'), { getConfig, setConfig }, {
  onOrientation: () => view.fit(),
  onSize: () => log('page =', page.value()),
});

const view = new ViewControl(sketch, { slider: $('zoom'), value: $('zoomValue'), fit: $('fit') }, () => page.value().paperOrientation);

async function loadSketch(name) {
  if (!name) return;
  state.sketchName = name;
  const { width, height, layoutOrientation } = page.value();
  const url = sketchUrl(name, { width, height, layoutOrientation, seed: state.seed });
  const head = await fetch(url, { method: 'HEAD' });
  const header = (k) => head.headers.get(`X-Plototyper-${k}`);
  log(`load ${url} → ${head.status} source=${header('Source')} bridge=${header('Bridge')}`);
  if (header('Errors')) log('  errors:', header('Errors'));
  sketch.load(url);
}

$('sketches').addEventListener('change', (e) => loadSketch(e.target.value));
$('load').addEventListener('click', () => loadSketch($('sketches').value));

// --- 乱数のシード ---

async function useSeed(seed) {
  state.seed = seed >>> 0;
  $('seed').value = state.seed;
  await setConfig('seed', state.seed);
}

$('seed').addEventListener('change', async (e) => {
  if (!/^\d+$/.test(e.target.value)) {
    e.target.value = state.seed;
    return;
  }
  await useSeed(Number(e.target.value));
  log('seed =', state.seed);
  await loadSketch(state.sketchName);
});

$('reseed').addEventListener('click', async () => {
  await useSeed(newSeed());
  log('seed =', state.seed);
  await loadSketch(state.sketchName);
});

// --- 書き出し ---

function countElements(svg) {
  const tags = ['path', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'rect', 'g'];
  const counts = tags.map((t) => [t, (svg.match(new RegExp(`<${t}[\\s>/]`, 'g')) ?? []).length]);
  return Object.fromEntries([['bytes', svg.length], ...counts.filter(([, n]) => n)]);
}

/** 保存するファイル名: <スケッチ名>_seed<シード>.<拡張子> */
const outputName = (ext) => `${state.sketchName ?? 'sketch'}_seed${state.seed}.${ext}`;

/** @param {string | Uint8Array} data */
function offerDownload(linkId, data, type, filename) {
  URL.revokeObjectURL($(linkId).href);
  const url = URL.createObjectURL(new Blob([data], { type }));
  Object.assign($(linkId), { href: url, download: filename, hidden: false });
  return url;
}

$('capture').addEventListener('click', async () => {
  try {
    const msg = await sketch.captureSvg({ instanceShim: !$('noShim').checked });
    state.svg = msg.svg;
    log(`svg captured in ${msg.ms.toFixed(1)} ms (target=${msg.target}, shim=${msg.instanceShim})`, countElements(msg.svg));
    log('  info:', msg.info);
    $('preview').src = offerDownload('downloadSvg', msg.svg, 'image/svg+xml', outputName('svg'));
    $('convert').disabled = false;
  } catch (e) {
    log('capture failed:', e.message, e.info ?? '');
  }
});

// PNG はキャンバスの px のまま。解像度には用紙の欄の DPI を書き込む
$('png').addEventListener('click', async () => {
  try {
    const { blob, width, height, density } = await sketch.capturePng();
    const { dpi } = page.value();
    const bytes = withDpi(new Uint8Array(await blob.arrayBuffer()), dpi);
    offerDownload('downloadPng', bytes, 'image/png', outputName('png'));
    log(`png: ${width} x ${height} px, ${dpi} dpi, ${bytes.length} bytes${density === 1 ? '' : ` (pixelDensity ${density} から縮小)`}`);
  } catch (e) {
    log('png failed:', e.message);
  }
});

// 変換器（WASM）は使うときに読み込む
const loadConverter = () => import('../converter/index.js').then((m) => m.loadConverter());

// --- プロッタの設定 ---

const profiles = new ProfileStore({ getConfig, setConfig });
const profilePanel = new ProfilePanel($('profile'), profiles, {
  findOptionErrors: async (options) => (await loadConverter()).findOptionErrors(options),
  log,
});

$('convert').addEventListener('click', async () => {
  if (!state.svg) return;
  try {
    const converter = await loadConverter();
    const options = profilePanel.options();
    log('profile:', profiles.selected().name);
    const t0 = performance.now();
    const gcode = converter.convert(state.svg, options);
    log(`gcode: ${gcode.split('\n').length} lines, ${gcode.length} bytes, ${(performance.now() - t0).toFixed(0)} ms`);
    offerDownload('downloadGcode', gcode, 'text/plain', outputName('gcode'));
  } catch (e) {
    log('convert failed:', e.message);
  }
});

// --- 起動 ---

answerRelayRequests(async () => state.root ?? (await getHandle()) ?? null);

(async () => {
  try {
    const reg = await startServiceWorker();
    log('service worker ready, scope =', reg.scope);
    $('readMode').value = (await getConfig('readMode')) ?? DEFAULT_READ_MODE;
    await useSeed((await getConfig('seed')) ?? newSeed());
    log('page =', await page.restore());
    await profiles.load();
    profilePanel.render();
    state.root = (await getHandle()) ?? null;
    const permission = await showPermission();
    if (state.root) log(`restored folder handle "${state.root.name}" from IndexedDB, permission = ${permission}`);
    if (permission === 'granted') await listSketches();
  } catch (e) {
    log('startup failed:', `${e.name}: ${e.message}`);
  }
})();

// 開発用: コンソールや自動テストから使う
window.plototyper = { useHandle, requestSvg: (options) => sketch.captureSvg(options), getHandle, log };
