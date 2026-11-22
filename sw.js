// Plototyper Service Worker
//
// ./sketches/<path> への fetch を受け、ユーザーが選んだフォルダ（FileSystemDirectoryHandle）
// の中身を返す。パスと scope はすべて registration.scope からの相対で扱う。
//
// 読み方は 2 通り:
//   direct: IndexedDB に保存したハンドルを SW が自分で開いて読む
//   relay : 開いているページ（top-level の window）に postMessage で読んでもらう
// 設定（IndexedDB の config/readMode）が 'auto' なら direct を試し、失敗したら relay。
// どちらで返したかは X-Plototyper-Source ヘッダに入れる。
//
// HTML を返すときは、<head> の先頭にブリッジの <script> を差し込む（スケッチのファイルは変えない）。

const SKETCH_PREFIX = 'sketches/';
const BRIDGE_PATH = 'bridge/sketch-bridge.js';
const DB_NAME = 'plototyper';
const DB_VERSION = 1;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// --- IndexedDB（app/handle-store.js と同じ形。SW は classic なので複製している） ---

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
      if (!db.objectStoreNames.contains('config')) db.createObjectStore('config');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(store, key) {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

// --- Content-Type ---

const TYPES = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  map: 'application/json; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  md: 'text/markdown; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  xml: 'application/xml',
  glsl: 'text/plain; charset=utf-8',
  vert: 'text/plain; charset=utf-8',
  frag: 'text/plain; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
  wasm: 'application/wasm',
  ttf: 'font/ttf',
  otf: 'font/otf',
  woff: 'font/woff',
  woff2: 'font/woff2',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp4: 'video/mp4',
  webm: 'video/webm',
  obj: 'text/plain; charset=utf-8',
  gcode: 'text/plain; charset=utf-8',
};

function contentTypeFor(name) {
  const ext = name.includes('.') ? name.split('.').pop().toLowerCase() : '';
  return TYPES[ext] ?? 'application/octet-stream';
}

// --- 読み方 1: direct ---

async function readDirect(segments) {
  const root = await idbGet('handles', 'sketchRoot');
  if (!root) throw new Error('no folder handle in IndexedDB');
  if (typeof root.queryPermission === 'function') {
    const state = await root.queryPermission({ mode: 'read' });
    if (state !== 'granted') throw new Error(`permission is "${state}" in the service worker`);
  }
  let dir = root;
  for (const name of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(name);
  const file = await (await dir.getFileHandle(segments.at(-1))).getFile();
  return { body: await file.arrayBuffer(), lastModified: file.lastModified };
}

// --- 読み方 2: relay（ページに読んでもらう） ---

async function readViaPage(segments, requesterId) {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const pages = all.filter((c) => c.frameType === 'top-level' && c.url.startsWith(self.registration.scope));
  if (pages.length === 0) throw new Error('no open Plototyper page to relay through');
  // 要求元の iframe の親を特定する API はないので、フォーカスのあるページ → 最初のページの順
  const page = pages.find((c) => c.focused) ?? pages[0];
  const channel = new MessageChannel();
  const reply = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('relay timed out')), 10000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      if (e.data.ok) resolve(e.data);
      else reject(Object.assign(new Error(e.data.error), { notFound: e.data.notFound }));
    };
  });
  page.postMessage({ type: 'plototyper:read-file', segments, requesterId }, [channel.port2]);
  return reply;
}

// --- 応答を組み立てる ---

function injectBridge(html) {
  const src = new URL(BRIDGE_PATH, self.registration.scope).href;
  const tag = `<script src="${src}" data-plototyper-bridge></script>`;
  // <head> の直後（p5.js の読み込みより前）に入れる。<head> が無ければ先頭の <script> の前、
  // それも無ければ先頭に置く。
  const head = html.match(/<head(\s[^>]*)?>/i);
  if (head) {
    const at = head.index + head[0].length;
    return html.slice(0, at) + tag + html.slice(at);
  }
  const script = html.search(/<script[\s>]/i);
  if (script >= 0) return html.slice(0, script) + tag + html.slice(script);
  return tag + html;
}

async function serveSketchFile(request, rel, clientId) {
  let segments;
  try {
    segments = rel.split('/').map(decodeURIComponent);
  } catch {
    return new Response('bad path', { status: 400 });
  }
  if (segments.at(-1) === '') segments[segments.length - 1] = 'index.html';
  if (segments.some((s) => s === '' || s === '.' || s === '..')) {
    return new Response('bad path', { status: 400 });
  }

  const mode = (await idbGet('config', 'readMode').catch(() => null)) ?? 'auto';
  let result;
  let source;
  const errors = [];
  if (mode !== 'relay') {
    try {
      result = await readDirect(segments);
      source = 'sw-direct';
    } catch (e) {
      errors.push(`direct: ${e.name}: ${e.message}`);
      if (e.name === 'NotFoundError' || e.name === 'TypeMismatchError') {
        return notFound(segments, errors);
      }
    }
  }
  if (!result && mode !== 'direct') {
    try {
      result = await readViaPage(segments, clientId);
      source = 'page-relay';
    } catch (e) {
      errors.push(`relay: ${e.message}`);
      if (e.notFound) return notFound(segments, errors);
    }
  }
  if (!result) {
    return new Response(`cannot read ${segments.join('/')}\n${errors.join('\n')}`, {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Plototyper-Errors': errors.join(' | ') },
    });
  }

  const name = segments.at(-1);
  const type = contentTypeFor(name);
  const headers = {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Plototyper-Source': source,
  };
  if (errors.length) headers['X-Plototyper-Errors'] = errors.join(' | ');
  if (result.lastModified) headers['Last-Modified'] = new Date(result.lastModified).toUTCString();

  let body = result.body;
  if (type.startsWith('text/html') && request.destination !== 'script') {
    body = injectBridge(new TextDecoder().decode(body));
    headers['X-Plototyper-Bridge'] = 'injected';
  }
  return new Response(body, { status: 200, headers });
}

function notFound(segments, errors) {
  return new Response(`not found: ${segments.join('/')}`, {
    status: 404,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Plototyper-Errors': errors.join(' | ') },
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  const scope = self.registration.scope;
  if (!url.href.startsWith(scope)) return;
  const rel = url.href.slice(scope.length).split(/[?#]/)[0];
  if (!rel.startsWith(SKETCH_PREFIX)) return; // アプリ自身のファイルは素通し
  if (event.request.method !== 'GET' && event.request.method !== 'HEAD') return;
  const clientId = event.resultingClientId || event.clientId;
  event.respondWith(serveSketchFile(event.request, rel.slice(SKETCH_PREFIX.length), clientId));
});
