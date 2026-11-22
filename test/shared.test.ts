// shared/ の純粋な部分のテスト（フォルダのハンドルは小さな偽物で代える）

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { contentTypeFor, DEFAULT_CONTENT_TYPE } from '../shared/content-type';
import { isNotFound, listSketchNames, readFile, readPermission, type SketchRoot } from '../shared/folder';

const notFound = (name: string) => Promise.reject(new DOMException(`${name} not found`, 'NotFoundError'));

type Tree = { [name: string]: string | Tree };

/** File System Access API のハンドルの、使う分だけの偽物（型は使う側に合わせてキャストする） */
function fakeDir(tree: Tree, permission?: PermissionState): SketchRoot {
  const handle: Record<string, unknown> = {
    kind: 'directory',
    async getDirectoryHandle(name: string) {
      const v = tree[name];
      if (v === undefined) return notFound(name);
      if (typeof v === 'string') throw new DOMException(name, 'TypeMismatchError');
      return fakeDir(v);
    },
    async getFileHandle(name: string) {
      const v = tree[name];
      if (v === undefined) return notFound(name);
      if (typeof v !== 'string') throw new DOMException(name, 'TypeMismatchError');
      return { kind: 'file', getFile: async () => ({ lastModified: 42, arrayBuffer: async () => new TextEncoder().encode(v).buffer }) };
    },
    async *entries() {
      for (const [name, v] of Object.entries(tree)) yield [name, typeof v === 'string' ? { kind: 'file' } : fakeDir(v)];
    },
  };
  if (permission) handle.queryPermission = async () => permission;
  return handle as unknown as SketchRoot;
}

const root = fakeDir({
  b_sketch: { 'main.html': '<html>', 'sketch.js': 'draw()' },
  a_sketch: { 'main.html': '<html>', lib: { 'x.js': 'x' } },
  notes: { 'readme.txt': 'no main' },
  'loose.txt': 'file',
});

test('contentTypeFor: 拡張子で決め、大文字・不明・拡張子なしも扱う', () => {
  assert.equal(contentTypeFor('main.html'), 'text/html; charset=utf-8');
  assert.equal(contentTypeFor('sketch.JS'), 'text/javascript; charset=utf-8');
  assert.equal(contentTypeFor('font.woff2'), 'font/woff2');
  assert.equal(contentTypeFor('data.bin'), DEFAULT_CONTENT_TYPE);
  assert.equal(contentTypeFor('Makefile'), DEFAULT_CONTENT_TYPE);
  assert.equal(contentTypeFor('.hidden'), DEFAULT_CONTENT_TYPE);
});

test('readFile: 入れ子のパスを読み、中身と更新時刻を返す', async () => {
  const { body, lastModified } = await readFile(root, ['a_sketch', 'lib', 'x.js']);
  assert.equal(new TextDecoder().decode(body), 'x');
  assert.equal(lastModified, 42);
});

test('readFile: 無いファイルや、途中がファイルのパスは isNotFound な例外になる', async () => {
  await assert.rejects(readFile(root, ['a_sketch', 'nope.js']), isNotFound);
  await assert.rejects(readFile(root, ['loose.txt', 'x.js']), isNotFound);
});

test('listSketchNames: main.html を持つフォルダだけを名前順に返す', async () => {
  assert.deepEqual(await listSketchNames(root), ['a_sketch', 'b_sketch']);
});

test('readPermission: queryPermission が無いハンドル（OPFS など）は granted', async () => {
  assert.equal(await readPermission(root), 'granted');
  assert.equal(await readPermission(fakeDir({}, 'prompt')), 'prompt');
});
