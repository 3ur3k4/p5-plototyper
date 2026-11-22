// PNG に解像度（pHYs）を書き込む処理を確かめる。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { crc32, withDpi, readPngInfo, dpiToPixelsPerMeter } from '../shared/png';

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head.subarray(4), data])));
  return Buffer.concat([head, data, crc]);
}

/** 2 × 1 px、RGBA の PNG。extra を IHDR の後に挟める */
function samplePng(extra: Buffer[] = []): Uint8Array {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(1, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.from([0, 255, 0, 0, 255, 0, 0, 255, 255]);
  return new Uint8Array(Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), ...extra, chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0)),
  ]));
}

/** すべてのチャンクの CRC が正しいか */
function assertCrcs(bytes: Uint8Array): void {
  const buf = Buffer.from(bytes);
  for (let pos = 8; pos < buf.length;) {
    const len = buf.readUInt32BE(pos);
    assert.equal(buf.readUInt32BE(pos + 8 + len), zlib.crc32(buf.subarray(pos + 4, pos + 8 + len)));
    pos += 12 + len;
  }
}

test('crc32 は zlib と同じ', () => {
  for (const s of ['', 'IEND', 'pHYs hello']) assert.equal(crc32(Buffer.from(s)), zlib.crc32(Buffer.from(s)));
});

test('200 dpi → 7874 px/m を IHDR の直後に書く', () => {
  const out = withDpi(samplePng(), 200);
  const info = readPngInfo(out);
  assert.deepEqual(info.chunkTypes, ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  assert.deepEqual(info.pixelsPerMeter, { x: 7874, y: 7874, unit: 1 });
  assert.equal(info.width, 2);
  assert.equal(info.height, 1);
  assertCrcs(out);
  assert.equal(dpiToPixelsPerMeter(300), 11811);
});

test('もとの pHYs は置き換える。画像のデータには触らない', () => {
  const old = Buffer.alloc(9);
  old.writeUInt32BE(2835, 0);
  old.writeUInt32BE(2835, 4);
  old[8] = 1;
  const src = samplePng([chunk('pHYs', old)]);
  const out = withDpi(src, 300);
  assert.deepEqual(readPngInfo(out).chunkTypes, ['IHDR', 'pHYs', 'IDAT', 'IEND']);
  assert.equal(readPngInfo(out).pixelsPerMeter?.x, 11811);
  assert.equal(out.length, src.length);
  const idat = (b: Uint8Array) => Buffer.from(b).subarray(Buffer.from(b).indexOf('IDAT') - 4);
  assert.deepEqual(idat(out), idat(src));
});

test('PNG でないもの、正でない DPI は拒む', () => {
  assert.throws(() => withDpi(new Uint8Array(20), 200), /not a PNG/);
  assert.throws(() => withDpi(samplePng(), 0), /dpi/);
});
