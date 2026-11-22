// 検証用の最小ページ: フォルダを選ぶ → スケッチを iframe で動かす → SVG を取り出す → G-code にする

import { getHandle, setHandle, getConfig, setConfig } from './handle-store.js';

const $ = (id) => document.getElementById(id);
const logEl = $('log');

function log(...args) {
  const line = args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');
  logEl.textContent += `${new Date().toLocaleTimeString()}  ${line}\n`;
  logEl.scrollTop = logEl.scrollHeight;
  console.log('[plototyper]', ...args);
}

let rootHandle = null;
let lastSvg = null;
let lastGcode = null;
let converterPromise = null;

// --- Service Worker ---

async function startServiceWorker() {
  if (!('serviceWorker' in navigator)) throw new Error('Service Worker is not available');
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }
  log('service worker ready, scope =', reg.scope);
}

// SW からの relay 要求: ページがハンドルを読んで返す
navigator.serviceWorker?.addEventListener('message', async (event) => {
  if (event.data?.type !== 'plototyper:read-file') return;
  const port = event.ports[0];
  const { segments } = event.data;
  try {
    const root = rootHandle ?? (await getHandle());
    if (!root) throw new Error('no folder selected');
    const state = await root.queryPermission({ mode: 'read' });
    if (state !== 'granted') throw new Error(`permission is "${state}" in the page`);
    let dir = root;
    for (const name of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(name);
    const file = await (await dir.getFileHandle(segments.at(-1))).getFile();
    const body = await file.arrayBuffer();
    port.postMessage({ ok: true, body, lastModified: file.lastModified }, [body]);
  } catch (e) {
    const notFound = e.name === 'NotFoundError' || e.name === 'TypeMismatchError';
    port.postMessage({ ok: false, error: `${e.name}: ${e.message}`, notFound });
  }
});

// --- フォルダ ---

async function showPermission() {
  if (!rootHandle) {
    $('folder').textContent = '（未選択）';
    $('grant').hidden = true;
    return 'none';
  }
  const state = typeof rootHandle.queryPermission === 'function' ? await rootHandle.queryPermission({ mode: 'read' }) : 'granted';
  $('folder').textContent = `${rootHandle.name} — permission: ${state}`;
  $('grant').hidden = state === 'granted';
  return state;
}

async function listSketches() {
  const list = $('sketches');
  list.replaceChildren();
  if (!rootHandle || (await showPermission()) !== 'granted') return;
  const names = [];
  for await (const [name, handle] of rootHandle.entries()) {
    if (handle.kind !== 'directory') continue;
    try {
      await handle.getFileHandle('main.html');
      names.push(name);
    } catch {
      /* main.html の無いフォルダは出さない */
    }
  }
  names.sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    const opt = document.createElement('option');
    opt.value = opt.textContent = name;
    list.append(opt);
  }
  log(`found ${names.length} sketches with main.html`);
}

async function useHandle(handle) {
  rootHandle = handle;
  await setHandle(handle);
  log('saved folder handle to IndexedDB:', handle.name);
  await listSketches();
}

$('pick').addEventListener('click', async () => {
  try {
    const handle = await window.showDirectoryPicker({ id: 'plototyper-sketches', mode: 'read' });
    await useHandle(handle);
  } catch (e) {
    if (e.name !== 'AbortError') log('pick failed:', `${e.name}: ${e.message}`);
  }
});

$('grant').addEventListener('click', async () => {
  const state = await rootHandle.requestPermission({ mode: 'read' });
  log('requestPermission →', state);
  await listSketches();
});

$('readMode').addEventListener('change', async (e) => {
  await setConfig('readMode', e.target.value);
  log('SW read mode =', e.target.value);
});

// --- スケッチを iframe で動かす ---

const frame = $('frame');

function sketchUrl(name) {
  const q = new URLSearchParams({
    width: $('width').value,
    height: $('height').value,
    layoutOrientation: $('layout').value,
  });
  return `./sketches/${encodeURIComponent(name)}/main.html?${q}`;
}

$('load').addEventListener('click', async () => {
  const name = $('sketches').value;
  if (!name) return;
  const url = sketchUrl(name);
  const head = await fetch(url, { method: 'HEAD' });
  log(`load ${url} → ${head.status} source=${head.headers.get('X-Plototyper-Source')} bridge=${head.headers.get('X-Plototyper-Bridge')}`);
  if (head.headers.get('X-Plototyper-Errors')) log('  errors:', head.headers.get('X-Plototyper-Errors'));
  frame.src = url;
});

frame.addEventListener('load', () => {
  // iframe の中のキャンバスを枠に収める（表示だけ。スケッチには触らない）
  const doc = frame.contentDocument;
  if (!doc) return;
  const style = doc.createElement('style');
  style.textContent = 'html,body{margin:0;overflow:hidden;background:#fff} canvas{transform-origin:0 0}';
  doc.head?.append(style);
  fit();
});

function fit() {
  const canvas = frame.contentDocument?.querySelector('canvas');
  if (!canvas) return;
  const w = canvas.offsetWidth;
  const h = canvas.offsetHeight;
  if (!w || !h) return;
  const s = Math.min(frame.clientWidth / w, frame.clientHeight / h);
  canvas.style.transform = `scale(${s})`;
}

// --- iframe との通信 ---

const pending = new Map();
let nextId = 1;

window.addEventListener('message', (event) => {
  if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
  const msg = event.data;
  switch (msg?.type) {
    case 'plototyper:ready':
      log('sketch ready:', msg.info);
      setTimeout(fit, 0);
      break;
    case 'plototyper:sketch-error':
      log('sketch error:', msg.message);
      break;
    case 'plototyper:svg':
    case 'plototyper:capture-error':
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
      break;
  }
});

function requestSvg(options) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error('capture timed out'));
    }, 30000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      if (msg.type === 'plototyper:svg') resolve(msg);
      else reject(Object.assign(new Error(msg.error), { info: msg.info }));
    });
    frame.contentWindow.postMessage({ type: 'plototyper:capture', id, options }, location.origin);
  });
}

function summarize(svg) {
  const count = (tag) => (svg.match(new RegExp(`<${tag}[\\s>/]`, 'g')) ?? []).length;
  const tags = ['path', 'line', 'polyline', 'polygon', 'circle', 'ellipse', 'rect', 'g'];
  return Object.fromEntries([['bytes', svg.length], ...tags.map((t) => [t, count(t)]).filter(([, n]) => n)]);
}

$('capture').addEventListener('click', async () => {
  try {
    const instanceShim = !$('noShim').checked;
    const msg = await requestSvg({ instanceShim });
    lastSvg = msg.svg;
    log(`svg captured in ${msg.ms.toFixed(1)} ms (target=${msg.target}, shim=${msg.instanceShim})`, summarize(msg.svg));
    log('  info:', msg.info);
    const url = URL.createObjectURL(new Blob([msg.svg], { type: 'image/svg+xml' }));
    $('preview').src = url;
    $('downloadSvg').href = url;
    $('downloadSvg').hidden = false;
    $('convert').disabled = false;
  } catch (e) {
    log('capture failed:', e.message, e.info ?? '');
  }
});

// --- G-code（前身の svg2gcode_settings.json の値をそのまま使う） ---

$('convert').addEventListener('click', async () => {
  if (!lastSvg) return;
  try {
    converterPromise ??= (async () => {
      const [{ loadConverter, optionsFromCliSettings }, settings] = await Promise.all([
        import('../converter/index.js'),
        fetch('./fixtures/svg2gcode_settings.json').then((r) => r.json()),
      ]);
      return { converter: await loadConverter(), options: optionsFromCliSettings(settings) };
    })();
    const { converter, options } = await converterPromise;
    const t0 = performance.now();
    lastGcode = converter.convert(lastSvg, options);
    const lines = lastGcode.split('\n');
    log(`gcode: ${lines.length} lines, ${lastGcode.length} bytes, ${(performance.now() - t0).toFixed(0)} ms`);
    const url = URL.createObjectURL(new Blob([lastGcode], { type: 'text/plain' }));
    $('downloadGcode').href = url;
    $('downloadGcode').hidden = false;
  } catch (e) {
    log('convert failed:', e.message);
  }
});

// --- 起動 ---

(async () => {
  try {
    await startServiceWorker();
    $('readMode').value = (await getConfig('readMode')) ?? 'auto';
    rootHandle = (await getHandle()) ?? null;
    if (rootHandle) {
      const state = await showPermission();
      log(`restored folder handle "${rootHandle.name}" from IndexedDB, permission = ${state}`);
      if (state === 'granted') await listSketches();
    } else {
      await showPermission();
    }
  } catch (e) {
    log('startup failed:', `${e.name}: ${e.message}`);
  }
})();

window.addEventListener('resize', fit);

// 開発用: コンソールや自動テストから使う
window.plototyper = { useHandle, requestSvg, getHandle, log };
