// Plototyper Service Worker（module として登録する）
//
// ./sketches/<path> への fetch を受け、ユーザーが選んだフォルダの中身を返す。
// パスと scope はすべて registration.scope からの相対で扱う。
//
// 読み方は reader の並びで表す（どれも segments → { body, lastModified }）:
//   direct: IndexedDB のハンドルを SW が自分で読む
//   relay : 開いているページ（top-level の window）に postMessage で読んでもらう
// 設定 readMode が auto なら direct → relay の順に試す。返した reader の名前は
// X-Plototyper-Source ヘッダに入れる。
//
// HTML を返すときは、<head> の先頭にブリッジの <script> を差し込む（スケッチのファイルは変えない）。

/// <reference lib="webworker" />

import { getHandle, getConfig } from './shared/handle-store';
import { assertReadable, isNotFound, readFile, type FileBody } from './shared/folder';
import { READ_FILE, DEFAULT_READ_MODE, isReadMode, type ReadMode } from './shared/protocol';
import { contentTypeFor } from './shared/content-type';

declare const self: ServiceWorkerGlobalScope;

/** フォルダの読み方。どれも同じ形で差し替えられ、見つからないときは NotFoundError を投げる */
interface Reader {
  name: 'sw-direct' | 'page-relay';
  read(segments: string[]): Promise<FileBody>;
}

interface ReadResult extends Partial<FileBody> {
  source?: Reader['name'];
  notFound?: boolean;
  errors: string[];
}

const SKETCH_PREFIX = 'sketches/';
const BRIDGE_PATH = 'bridge/sketch-bridge.js';
const RELAY_TIMEOUT_MS = 10000;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// --- reader ---

const directReader: Reader = {
  name: 'sw-direct',
  async read(segments) {
    const root = await getHandle();
    if (!root) throw new Error('no folder handle in IndexedDB');
    await assertReadable(root, 'service worker');
    return readFile(root, segments);
  },
};

const relayReader: Reader = {
  name: 'page-relay',
  async read(segments) {
    const page = await findAppPage();
    const channel = new MessageChannel();
    const reply = new Promise<FileBody>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('relay timed out')), RELAY_TIMEOUT_MS);
      channel.port1.onmessage = ({ data }) => {
        clearTimeout(timer);
        if (data.ok) resolve(data);
        else reject(new DOMException(data.error, data.name));
      };
    });
    page.postMessage({ type: READ_FILE, segments }, [channel.port2]);
    return reply;
  },
};

const READERS_BY_MODE: Record<ReadMode, Reader[]> = {
  auto: [directReader, relayReader],
  direct: [directReader],
  relay: [relayReader],
};

async function findAppPage(): Promise<WindowClient> {
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const pages = (all as WindowClient[]).filter((c) => c.frameType === 'top-level' && c.url.startsWith(self.registration.scope));
  if (pages.length === 0) throw new Error('no open Plototyper page to relay through');
  // 要求元の iframe の親を特定する API はないので、フォーカスのあるページ → 最初のページの順
  return pages.find((c) => c.focused) ?? pages[0];
}

/** reader を順に試す。見つからない（404）ことが分かったらそこで止める */
async function readWithFallback(readers: Reader[], segments: string[]): Promise<ReadResult> {
  const errors: string[] = [];
  for (const reader of readers) {
    try {
      return { ...(await reader.read(segments)), source: reader.name, errors };
    } catch (e) {
      const err = e as Error;
      errors.push(`${reader.name}: ${err.name}: ${err.message}`);
      if (isNotFound(e)) return { notFound: true, errors };
    }
  }
  return { errors };
}

// --- パス・応答 ---

/** scope からの相対パス（sketches/ を除いた部分）を、フォルダ内の区切り済みパスにする。不正なら null */
function toSegments(rel: string): string[] | null {
  let segments: string[];
  try {
    segments = rel.split('/').map(decodeURIComponent);
  } catch {
    return null;
  }
  if (segments.at(-1) === '') segments[segments.length - 1] = 'index.html';
  return segments.some((s) => s === '' || s === '.' || s === '..') ? null : segments;
}

function injectBridge(html: string): string {
  const src = new URL(BRIDGE_PATH, self.registration.scope).href;
  const tag = `<script src="${src}" data-plototyper-bridge></script>`;
  // <head> の直後（p5.js の読み込みより前）。無ければ最初の <script> の前、それも無ければ先頭。
  const head = html.match(/<head(\s[^>]*)?>/i);
  const at = head ? (head.index ?? 0) + head[0].length : Math.max(html.search(/<script[\s>]/i), 0);
  return html.slice(0, at) + tag + html.slice(at);
}

function textResponse(status: number, text: string, errors: string[]): Response {
  const headers: Record<string, string> = { 'Content-Type': 'text/plain; charset=utf-8' };
  if (errors.length) headers['X-Plototyper-Errors'] = errors.join(' | ');
  return new Response(text, { status, headers });
}

function fileResponse(request: Request, segments: string[], result: ReadResult & FileBody): Response {
  const type = contentTypeFor(segments.at(-1) ?? '');
  const headers: Record<string, string> = {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Plototyper-Source': result.source ?? '',
  };
  if (result.errors.length) headers['X-Plototyper-Errors'] = result.errors.join(' | ');
  if (result.lastModified) headers['Last-Modified'] = new Date(result.lastModified).toUTCString();

  let body: BodyInit = result.body;
  if (type.startsWith('text/html') && request.destination !== 'script') {
    body = injectBridge(new TextDecoder().decode(body));
    headers['X-Plototyper-Bridge'] = 'injected';
  }
  return new Response(body, { status: 200, headers });
}

async function serveSketchFile(request: Request, rel: string): Promise<Response> {
  const segments = toSegments(rel);
  if (!segments) return textResponse(400, 'bad path', []);
  const saved = await getConfig('readMode').catch(() => null);
  const mode = isReadMode(saved) ? saved : DEFAULT_READ_MODE;
  const result = await readWithFallback(READERS_BY_MODE[mode], segments);
  const path = segments.join('/');
  if (result.notFound) return textResponse(404, `not found: ${path}`, result.errors);
  if (!result.body) return textResponse(503, `cannot read ${path}\n${result.errors.join('\n')}`, result.errors);
  return fileResponse(request, segments, result as ReadResult & FileBody);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const scope = self.registration.scope;
  if (!request.url.startsWith(scope)) return;
  if (request.method !== 'GET' && request.method !== 'HEAD') return;
  const rel = request.url.slice(scope.length).split(/[?#]/)[0];
  if (!rel.startsWith(SKETCH_PREFIX)) return; // アプリ自身のファイルは素通し
  event.respondWith(serveSketchFile(request, rel.slice(SKETCH_PREFIX.length)));
});
