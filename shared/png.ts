// PNG のバイト列に解像度（pHYs チャンク）を書き込む。DOM に依存しない純関数。
// pHYs は「1 メートルあたりの画素数」で持つので、DPI を 0.0254 で割って整数に丸める。

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const UNIT_METER = 1;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** PNG の CRC-32（チャンクの種類とデータにかける） */
export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export const dpiToPixelsPerMeter = (dpi: number): number => Math.round(dpi / 0.0254);

function assertPng(bytes: Uint8Array): void {
  if (!SIGNATURE.every((b, i) => bytes[i] === b)) throw new Error('png: not a PNG file');
}

interface Chunk {
  type: string;
  /** 長さの位置 */
  start: number;
  /** 次のチャンクの位置 */
  end: number;
  data: Uint8Array;
}

/** チャンクを順に返す */
function* chunks(bytes: Uint8Array): Generator<Chunk> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = SIGNATURE.length;
  while (pos + 12 <= bytes.length) {
    const length = view.getUint32(pos);
    const type = String.fromCharCode(...bytes.subarray(pos + 4, pos + 8));
    const end = pos + 12 + length;
    if (end > bytes.length) throw new Error('png: truncated chunk');
    yield { type, start: pos, end, data: bytes.subarray(pos + 8, pos + 8 + length) };
    pos = end;
  }
}

function makeChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

/** IHDR の直後に pHYs を置いた PNG を返す。もとの pHYs は取り除く */
export function withDpi(bytes: Uint8Array, dpi: number): Uint8Array<ArrayBuffer> {
  assertPng(bytes);
  if (!(dpi > 0)) throw new Error('png: dpi must be positive');
  const ppm = dpiToPixelsPerMeter(dpi);
  const data = new Uint8Array(9);
  const view = new DataView(data.buffer);
  view.setUint32(0, ppm);
  view.setUint32(4, ppm);
  data[8] = UNIT_METER;
  const phys = makeChunk('pHYs', data);

  const parts = [bytes.subarray(0, SIGNATURE.length)];
  for (const chunk of chunks(bytes)) {
    if (chunk.type === 'pHYs') continue;
    parts.push(bytes.subarray(chunk.start, chunk.end));
    if (chunk.type === 'IHDR') parts.push(phys);
  }
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

export interface PngInfo {
  width: number;
  height: number;
  pixelsPerMeter: { x: number; y: number; unit: number } | null;
  chunkTypes: string[];
}

/** PNG の大きさと解像度を読む（確かめるため） */
export function readPngInfo(bytes: Uint8Array): PngInfo {
  assertPng(bytes);
  let width = 0;
  let height = 0;
  let pixelsPerMeter: PngInfo['pixelsPerMeter'] = null;
  const chunkTypes: string[] = [];
  for (const { type, data } of chunks(bytes)) {
    chunkTypes.push(type);
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (type === 'IHDR') [width, height] = [view.getUint32(0), view.getUint32(4)];
    if (type === 'pHYs') pixelsPerMeter = { x: view.getUint32(0), y: view.getUint32(4), unit: data[8] };
  }
  return { width, height, pixelsPerMeter, chunkTypes };
}
