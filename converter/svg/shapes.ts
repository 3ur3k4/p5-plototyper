// SVG の図形の要素を、絶対座標の線分と 3 次ベジェ（Subpath）に直す。座標は要素自身の座標系のまま。
// 図形の種類ごとの読み方は表（SHAPES）に並べる。

import { ellipseArc, quadToCubic, svgArc, type Point, type Segment, type Subpath } from './geometry';
import { attr, numAttr, type XmlElement } from './xml';

const NUMBER = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/y;
const SEP = /[\s,]*/y;

/** path の d を読み、Subpath の並びにする。読めない書き方なら例外を投げる */
export function parsePathData(d: string): Subpath[] {
  let i = 0;
  const skip = () => {
    SEP.lastIndex = i;
    SEP.exec(d);
    i = SEP.lastIndex;
  };
  const num = (): number => {
    skip();
    NUMBER.lastIndex = i;
    const m = NUMBER.exec(d);
    if (!m) throw new Error(`path: number expected at ${i} in "${d.slice(0, 40)}"`);
    i = NUMBER.lastIndex;
    return parseFloat(m[0]);
  };
  const flag = (): boolean => {
    skip();
    const c = d[i];
    if (c !== '0' && c !== '1') throw new Error(`path: flag expected at ${i}`);
    i++;
    return c === '1';
  };
  const hasNumber = (): boolean => {
    skip();
    return i < d.length && /[-+.\d]/.test(d[i]!);
  };

  const out: Subpath[] = [];
  let current: Subpath | null = null;
  let pos: Point = { x: 0, y: 0 };
  let start: Point = { x: 0, y: 0 };
  /** 直前の C / S の 2 つ目の制御点、Q / T の制御点（S と T の鏡映に使う） */
  let lastCubic: Point | null = null;
  let lastQuad: Point | null = null;
  const push = (s: Segment) => {
    if (!current) {
      current = { segments: [], closed: false };
      out.push(current);
    }
    current.segments.push(s);
  };

  skip();
  while (i < d.length) {
    const cmd = d[i]!;
    if (!/[MmLlHhVvCcSsQqTtAaZz]/.test(cmd)) throw new Error(`path: unknown command "${cmd}"`);
    i++;
    const rel = cmd === cmd.toLowerCase();
    const pt = (): Point => {
      const x = num();
      const y = num();
      return rel ? { x: pos.x + x, y: pos.y + y } : { x, y };
    };
    const upper = cmd.toUpperCase();
    let first = true;
    do {
      let nextCubic: Point | null = null;
      let nextQuad: Point | null = null;
      switch (upper) {
        case 'M': {
          const p = pt();
          if (first) {
            current = null;
            start = p;
          } else push({ kind: 'L', p0: pos, p1: p });
          pos = p;
          break;
        }
        case 'L': {
          const p = pt();
          push({ kind: 'L', p0: pos, p1: p });
          pos = p;
          break;
        }
        case 'H': {
          const x = num();
          const p = { x: rel ? pos.x + x : x, y: pos.y };
          push({ kind: 'L', p0: pos, p1: p });
          pos = p;
          break;
        }
        case 'V': {
          const y = num();
          const p = { x: pos.x, y: rel ? pos.y + y : y };
          push({ kind: 'L', p0: pos, p1: p });
          pos = p;
          break;
        }
        case 'C':
        case 'S': {
          const p1: Point = upper === 'C' ? pt() : lastCubic ? { x: 2 * pos.x - lastCubic.x, y: 2 * pos.y - lastCubic.y } : pos;
          const p2 = pt();
          const p3 = pt();
          push({ kind: 'C', p0: pos, p1, p2, p3 });
          nextCubic = p2;
          pos = p3;
          break;
        }
        case 'Q':
        case 'T': {
          const q: Point = upper === 'Q' ? pt() : lastQuad ? { x: 2 * pos.x - lastQuad.x, y: 2 * pos.y - lastQuad.y } : pos;
          const p = pt();
          push(quadToCubic(pos, q, p));
          nextQuad = q;
          pos = p;
          break;
        }
        case 'A': {
          const [rx, ry, angle] = [num(), num(), num()];
          const [large, sweep] = [flag(), flag()];
          const p = pt();
          svgArc(pos, rx, ry, angle, large, sweep, p).forEach(push);
          pos = p;
          break;
        }
        case 'Z': {
          if (current) {
            const sp: Subpath = current;
            if (pos.x !== start.x || pos.y !== start.y) sp.segments.push({ kind: 'L', p0: pos, p1: start });
            sp.closed = true;
          }
          current = null;
          pos = start;
          break;
        }
      }
      lastCubic = nextCubic;
      lastQuad = nextQuad;
      first = false;
    } while (upper !== 'Z' && hasNumber());
    skip();
  }
  return out;
}

/** points 属性（"x,y x,y …"）を読む */
function pointsList(text: string | undefined): Point[] {
  const nums = (text ?? '').trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const out: Point[] = [];
  for (let k = 0; k + 1 < nums.length; k += 2) out.push({ x: nums[k]!, y: nums[k + 1]! });
  return out;
}

function polyline(points: Point[], closed: boolean): Subpath[] {
  if (points.length < 2) return [];
  const segments: Segment[] = points.slice(1).map((p, k) => ({ kind: 'L', p0: points[k]!, p1: p }));
  const first = points[0]!;
  const last = points[points.length - 1]!;
  if (closed && (first.x !== last.x || first.y !== last.y)) segments.push({ kind: 'L', p0: last, p1: first });
  return [{ segments, closed }];
}

function ellipse(cx: number, cy: number, rx: number, ry: number): Subpath[] {
  if (!(rx > 0 && ry > 0)) return [];
  return [{ segments: ellipseArc({ x: cx, y: cy }, rx, ry, 0, 0, 2 * Math.PI), closed: true }];
}

function rect(el: XmlElement): Subpath[] {
  const [x, y, w, h] = ['x', 'y', 'width', 'height'].map((k) => numAttr(el, k)) as [number, number, number, number];
  if (!(w > 0 && h > 0)) return [];
  let rx = numAttr(el, 'rx', NaN);
  let ry = numAttr(el, 'ry', NaN);
  if (Number.isNaN(rx)) rx = Number.isNaN(ry) ? 0 : ry;
  if (Number.isNaN(ry)) ry = rx;
  [rx, ry] = [Math.min(Math.max(rx, 0), w / 2), Math.min(Math.max(ry, 0), h / 2)];
  if (rx === 0 || ry === 0) return polyline([{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }], true);
  const a = (fx: number, fy: number, t0: number) => ellipseArc({ x: fx, y: fy }, rx, ry, 0, t0, Math.PI / 2);
  const line = (p0: Point, p1: Point): Segment[] => (p0.x === p1.x && p0.y === p1.y ? [] : [{ kind: 'L', p0, p1 }]);
  const segs: Segment[] = [
    ...line({ x: x + rx, y }, { x: x + w - rx, y }),
    ...a(x + w - rx, y + ry, -Math.PI / 2),
    ...line({ x: x + w, y: y + ry }, { x: x + w, y: y + h - ry }),
    ...a(x + w - rx, y + h - ry, 0),
    ...line({ x: x + w - rx, y: y + h }, { x: x + rx, y: y + h }),
    ...a(x + rx, y + h - ry, Math.PI / 2),
    ...line({ x, y: y + h - ry }, { x, y: y + ry }),
    ...a(x + rx, y + ry, Math.PI),
  ];
  return [{ segments: segs, closed: true }];
}

/** 図形の要素の名前 → 読み方 */
export const SHAPES: Readonly<Record<string, (el: XmlElement) => Subpath[]>> = Object.freeze({
  path: (el) => parsePathData(attr(el, 'd') ?? ''),
  line: (el) => polyline([{ x: numAttr(el, 'x1'), y: numAttr(el, 'y1') }, { x: numAttr(el, 'x2'), y: numAttr(el, 'y2') }], false),
  polyline: (el) => polyline(pointsList(attr(el, 'points')), false),
  polygon: (el) => polyline(pointsList(attr(el, 'points')), true),
  rect,
  circle: (el) => ellipse(numAttr(el, 'cx'), numAttr(el, 'cy'), numAttr(el, 'r'), numAttr(el, 'r')),
  ellipse: (el) => ellipse(numAttr(el, 'cx'), numAttr(el, 'cy'), numAttr(el, 'rx'), numAttr(el, 'ry')),
});

/** 図形の数値に NaN（単位付きや % の値）が混じっていないか */
export const isFiniteSubpaths = (sps: Subpath[]): boolean =>
  sps.every((sp) => sp.segments.every((s) => Object.values(s).every((p) => typeof p === 'string' || (Number.isFinite(p.x) && Number.isFinite(p.y)))));
