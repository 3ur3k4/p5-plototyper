// 2 次元の幾何: 点、アフィン変換、線分と 3 次ベジェ。純関数だけを置く。

export interface Point {
  x: number;
  y: number;
}

/** SVG の matrix(a b c d e f) と同じ並び: x' = a x + c y + e, y' = b x + d y + f */
export interface Matrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export type Segment =
  | { kind: 'L'; p0: Point; p1: Point }
  | { kind: 'C'; p0: Point; p1: Point; p2: Point; p3: Point };

export type Cubic = Extract<Segment, { kind: 'C' }>;

/** M から始まる 1 本のつながった線（closed なら最後に Z を書く） */
export interface Subpath {
  segments: Segment[];
  closed: boolean;
}

export const IDENTITY: Readonly<Matrix> = Object.freeze({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

/** m × n（n を先に、m を後に当てる） */
export function multiply(m: Matrix, n: Matrix): Matrix {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

export const applyMatrix = (m: Matrix, p: Point): Point => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });

export const isIdentity = (m: Matrix): boolean => m.a === 1 && m.b === 0 && m.c === 0 && m.d === 1 && m.e === 0 && m.f === 0;

const DEG = Math.PI / 180;
const translate = (x: number, y: number): Matrix => ({ ...IDENTITY, e: x, f: y });
const rotate = (deg: number): Matrix => {
  const [c, s] = [Math.cos(deg * DEG), Math.sin(deg * DEG)];
  return { a: c, b: s, c: -s, d: c, e: 0, f: 0 };
};

/** transform 属性を読む。読めない書き方なら null */
export function parseTransform(text: string): Matrix | null {
  let m: Matrix = { ...IDENTITY };
  const re = /\s*,?\s*([a-zA-Z]+)\s*\(([^)]*)\)/y;
  let rest = text.trim();
  if (rest === '') return m;
  re.lastIndex = 0;
  let end = 0;
  for (let hit = re.exec(rest); hit; hit = re.exec(rest)) {
    end = re.lastIndex;
    const args = hit[2]!.trim() === '' ? [] : hit[2]!.trim().split(/[\s,]+/).map(Number);
    if (args.some((v) => !Number.isFinite(v))) return null;
    const [p = 0, q, r] = args;
    let t: Matrix;
    switch (hit[1]) {
      case 'matrix':
        if (args.length !== 6) return null;
        t = { a: args[0]!, b: args[1]!, c: args[2]!, d: args[3]!, e: args[4]!, f: args[5]! };
        break;
      case 'translate':
        t = translate(p, q ?? 0);
        break;
      case 'scale':
        t = { ...IDENTITY, a: p, d: q ?? p };
        break;
      case 'rotate':
        t = q === undefined ? rotate(p) : multiply(multiply(translate(q, r ?? 0), rotate(p)), translate(-q, -(r ?? 0)));
        break;
      case 'skewX':
        t = { ...IDENTITY, c: Math.tan(p * DEG) };
        break;
      case 'skewY':
        t = { ...IDENTITY, b: Math.tan(p * DEG) };
        break;
      default:
        return null;
    }
    m = multiply(m, t);
  }
  return rest.slice(end).trim() === '' ? m : null;
}

export function transformSegment(m: Matrix, s: Segment): Segment {
  const t = (p: Point) => applyMatrix(m, p);
  return s.kind === 'L' ? { kind: 'L', p0: t(s.p0), p1: t(s.p1) } : { kind: 'C', p0: t(s.p0), p1: t(s.p1), p2: t(s.p2), p3: t(s.p3) };
}

export const transformSubpath = (m: Matrix, sp: Subpath): Subpath => ({ closed: sp.closed, segments: sp.segments.map((s) => transformSegment(m, s)) });

const lerp = (a: Point, b: Point, t: number): Point => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** 区間の t での点 */
export function pointAt(s: Segment, t: number): Point {
  if (s.kind === 'L') return lerp(s.p0, s.p1, t);
  const u = 1 - t;
  const [k0, k1, k2, k3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
  return {
    x: k0 * s.p0.x + k1 * s.p1.x + k2 * s.p2.x + k3 * s.p3.x,
    y: k0 * s.p0.y + k1 * s.p1.y + k2 * s.p2.y + k3 * s.p3.y,
  };
}

/** de Casteljau で t で 2 つに分ける */
function splitCubic(s: Cubic, t: number): [Cubic, Cubic] {
  const a = lerp(s.p0, s.p1, t);
  const b = lerp(s.p1, s.p2, t);
  const c = lerp(s.p2, s.p3, t);
  const ab = lerp(a, b, t);
  const bc = lerp(b, c, t);
  const m = lerp(ab, bc, t);
  return [
    { kind: 'C', p0: s.p0, p1: a, p2: ab, p3: m },
    { kind: 'C', p0: m, p1: bc, p2: c, p3: s.p3 },
  ];
}

/** 区間の [t0, t1] の部分を切り出す */
export function subSegment(s: Segment, t0: number, t1: number): Segment {
  if (s.kind === 'L') return { kind: 'L', p0: lerp(s.p0, s.p1, t0), p1: lerp(s.p0, s.p1, t1) };
  const right = t0 > 0 ? splitCubic(s, t0)[1] : s;
  if (t1 >= 1) return right;
  return splitCubic(right, (t1 - t0) / (1 - t0))[0];
}

/** 2 次ベジェを 3 次にする */
export function quadToCubic(p0: Point, q: Point, p3: Point): Segment {
  return { kind: 'C', p0, p1: lerp(p0, q, 2 / 3), p2: lerp(p3, q, 2 / 3), p3 };
}

/** 1 区間あたりの最大の角度。22.5° で、半径に対する誤差は約 7e-8 */
const MAX_ARC_STEP = Math.PI / 8;

/**
 * 中心 c、半径 rx / ry、x 軸の回転 phi の楕円の、角度 theta から theta + delta までを 3 次ベジェにする。
 * 角度はラジアン。delta の符号が回る向き。
 */
export function ellipseArc(c: Point, rx: number, ry: number, phi: number, theta: number, delta: number): Cubic[] {
  const n = Math.max(1, Math.ceil(Math.abs(delta) / MAX_ARC_STEP - 1e-9));
  const step = delta / n;
  const k = (4 / 3) * Math.tan(step / 4);
  const [cp, sp] = [Math.cos(phi), Math.sin(phi)];
  const at = (a: number): Point => {
    const [x, y] = [rx * Math.cos(a), ry * Math.sin(a)];
    return { x: c.x + cp * x - sp * y, y: c.y + sp * x + cp * y };
  };
  const tangent = (a: number): Point => {
    const [x, y] = [-rx * Math.sin(a), ry * Math.cos(a)];
    return { x: cp * x - sp * y, y: sp * x + cp * y };
  };
  const out: Cubic[] = [];
  for (let i = 0; i < n; i++) {
    const [a0, a1] = [theta + step * i, theta + step * (i + 1)];
    const [p0, p3, d0, d1] = [at(a0), at(a1), tangent(a0), tangent(a1)];
    out.push({ kind: 'C', p0, p1: { x: p0.x + k * d0.x, y: p0.y + k * d0.y }, p2: { x: p3.x - k * d1.x, y: p3.y - k * d1.y }, p3 });
  }
  return out;
}

/**
 * SVG の円弧（A コマンド、端点で表す形）を 3 次ベジェにする。SVG 1.1 の付録 F.6.5 の手順に従う。
 * 半径が 0 なら直線、端点が同じなら何もない。
 */
export function svgArc(p0: Point, rxIn: number, ryIn: number, angleDeg: number, largeArc: boolean, sweep: boolean, p1: Point): Segment[] {
  if (p0.x === p1.x && p0.y === p1.y) return [];
  let [rx, ry] = [Math.abs(rxIn), Math.abs(ryIn)];
  if (rx === 0 || ry === 0) return [{ kind: 'L', p0, p1 }];
  const phi = angleDeg * DEG;
  const [cp, sp] = [Math.cos(phi), Math.sin(phi)];
  const [dx, dy] = [(p0.x - p1.x) / 2, (p0.y - p1.y) / 2];
  const x1 = cp * dx + sp * dy;
  const y1 = -sp * dx + cp * dy;
  const lambda = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lambda > 1) [rx, ry] = [rx * Math.sqrt(lambda), ry * Math.sqrt(lambda)];
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  const coef = (largeArc === sweep ? -1 : 1) * Math.sqrt(Math.max(0, num / den));
  const cx1 = (coef * rx * y1) / ry;
  const cy1 = (-coef * ry * x1) / rx;
  const c = { x: cp * cx1 - sp * cy1 + (p0.x + p1.x) / 2, y: sp * cx1 + cp * cy1 + (p0.y + p1.y) / 2 };
  const angle = (ux: number, uy: number, vx: number, vy: number) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const theta = angle(1, 0, (x1 - cx1) / rx, (y1 - cy1) / ry);
  let delta = angle((x1 - cx1) / rx, (y1 - cy1) / ry, (-x1 - cx1) / rx, (-y1 - cy1) / ry);
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  else if (sweep && delta < 0) delta += 2 * Math.PI;
  const segs = ellipseArc(c, rx, ry, phi, theta, delta);
  // 端点は計算の誤差を残さず、指定どおりの点にする
  segs[0] = { ...segs[0]!, p0 };
  segs[segs.length - 1] = { ...segs[segs.length - 1]!, p3: p1 };
  return segs;
}
