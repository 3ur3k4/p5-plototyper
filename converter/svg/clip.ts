// 線分と 3 次ベジェを、軸に平行な枠（作品の枠）で幾何学的に切る。
// 枠と交わる t を求めて区間に分け、各区間の中点が枠の内側なら残す。

import { pointAt, subSegment, type Point, type Segment, type Subpath } from './geometry';

export interface Frame {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 境界ちょうどの点を内側に数えるための誤差（枠に沿った線が細切れにならないように） */
export const EDGE_EPS = 1e-9;

export const insideFrame = (f: Frame, p: Point, eps = EDGE_EPS): boolean =>
  p.x >= f.x - eps && p.x <= f.x + f.width + eps && p.y >= f.y - eps && p.y <= f.y + f.height + eps;

/** 3 次式 c0 + c1 t + c2 t² + c3 t³ の値 */
const cubicValue = ([c0, c1, c2, c3]: number[], t: number) => ((c3! * t + c2!) * t + c1!) * t + c0!;

/** 1 次元の 3 次ベジェ（制御値 a..d）の、多項式の係数 */
const bezierCoefficients = (a: number, b: number, c: number, d: number) => [a, 3 * (b - a), 3 * (a - 2 * b + c), -a + 3 * b - 3 * c + d];

/** 2 次式 c0 + c1 t + c2 t² の (0, 1) にある根 */
function quadraticRoots(c0: number, c1: number, c2: number): number[] {
  const scale = Math.max(Math.abs(c0), Math.abs(c1), Math.abs(c2));
  if (scale === 0) return [];
  if (Math.abs(c2) < 1e-12 * scale) return Math.abs(c1) < 1e-12 * scale ? [] : [-c0 / c1];
  const disc = c1 * c1 - 4 * c2 * c0;
  if (disc < 0) return [];
  const s = Math.sqrt(disc);
  return [(-c1 - s) / (2 * c2), (-c1 + s) / (2 * c2)];
}

/**
 * 1 次元の 3 次ベジェが value をとる t（0 < t < 1）。
 * 導関数の根で [0, 1] を単調な区間に分け、符号が変わる区間だけを二分法で解く（係数が退化しても安定する）。
 */
export function cubicRoots(a: number, b: number, c: number, d: number, value: number): number[] {
  const k = bezierCoefficients(a - value, b - value, c - value, d - value);
  const stops = [0, ...quadraticRoots(k[1]!, 2 * k[2]!, 3 * k[3]!).filter((t) => t > 0 && t < 1).sort((p, q) => p - q), 1];
  const roots: number[] = [];
  for (let n = 0; n + 1 < stops.length; n++) {
    let [lo, hi] = [stops[n]!, stops[n + 1]!];
    let [flo, fhi] = [cubicValue(k, lo), cubicValue(k, hi)];
    if (flo === 0 || fhi === 0 || Math.sign(flo) === Math.sign(fhi)) continue;
    for (let it = 0; it < 80 && hi - lo > 1e-15; it++) {
      const mid = (lo + hi) / 2;
      const fm = cubicValue(k, mid);
      if (Math.sign(fm) === Math.sign(flo)) [lo, flo] = [mid, fm];
      else [hi, fhi] = [mid, fm];
    }
    roots.push((lo + hi) / 2);
  }
  // 区間の端でちょうど 0 になる根（導関数の根と重なる接点）も拾う
  for (const t of stops.slice(1, -1)) if (Math.abs(cubicValue(k, t)) < 1e-12) roots.push(t);
  return roots;
}

/** 区間が枠の 4 辺と交わる t（0 < t < 1、昇順） */
function crossings(s: Segment, f: Frame): number[] {
  const edges: [axis: 'x' | 'y', value: number][] = [
    ['x', f.x],
    ['x', f.x + f.width],
    ['y', f.y],
    ['y', f.y + f.height],
  ];
  const ts: number[] = [];
  for (const [axis, v] of edges) {
    if (s.kind === 'L') {
      const [a, b] = [s.p0[axis], s.p1[axis]];
      if (a !== b) ts.push((v - a) / (b - a));
    } else ts.push(...cubicRoots(s.p0[axis], s.p1[axis], s.p2[axis], s.p3[axis], v));
  }
  return [...new Set(ts.filter((t) => t > 1e-12 && t < 1 - 1e-12))].sort((p, q) => p - q);
}

/** 1 つの区間を、枠の内側に残る部分の並びにする（t の小さい順） */
export function clipSegment(s: Segment, f: Frame): { segment: Segment; t0: number; t1: number }[] {
  const ts = [0, ...crossings(s, f), 1];
  const kept: { segment: Segment; t0: number; t1: number }[] = [];
  for (let n = 0; n + 1 < ts.length; n++) {
    const [t0, t1] = [ts[n]!, ts[n + 1]!];
    if (!insideFrame(f, pointAt(s, (t0 + t1) / 2))) continue;
    const prev = kept[kept.length - 1];
    // 境界に触れただけで続いている区間は、1 つにまとめる
    if (prev && prev.t1 === t0) prev.t1 = t1;
    else kept.push({ segment: s, t0, t1 });
  }
  return kept.map((k) => ({ segment: k.t0 === 0 && k.t1 === 1 ? s : subSegment(s, k.t0, k.t1), t0: k.t0, t1: k.t1 }));
}

/**
 * サブパスを枠で切る。枠から出て戻る線は、別のサブパスになる。
 * 閉じたサブパスの切れ目が途中にあるときは、終わりの部分と始めの部分をつないで 1 本にする。
 */
export function clipSubpath(sp: Subpath, f: Frame): Subpath[] {
  const runs: Segment[][] = [];
  let run: Segment[] | null = null;
  let firstStartsAtZero = false;
  let lastEndsAtOne = false;
  let broken = false;
  sp.segments.forEach((s, idx) => {
    const parts = clipSegment(s, f);
    if (parts.length !== 1 || parts[0]!.t0 !== 0 || parts[0]!.t1 !== 1) broken = true;
    if (parts.length === 0 || parts[0]!.t0 !== 0) run = null;
    parts.forEach((p, k) => {
      if (k > 0 || !run) {
        run = [];
        runs.push(run);
        if (idx === 0 && p.t0 === 0) firstStartsAtZero = true;
      }
      run.push(p.segment);
      if (p.t1 !== 1) run = null;
    });
    if (idx === sp.segments.length - 1) lastEndsAtOne = parts.length > 0 && parts[parts.length - 1]!.t1 === 1;
  });
  if (!broken) return [sp];
  if (sp.closed && runs.length > 1 && firstStartsAtZero && lastEndsAtOne) {
    const last = runs.pop()!;
    runs[0] = [...last, ...runs[0]!];
  }
  return runs.map((segments) => ({ segments, closed: false }));
}
