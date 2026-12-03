// SVG の後処理: 作品の枠で切る・点を長さ 0 のパスにする・用紙に置く。SVG 文字列を受けて返す純関数。
//
// 段を 1 つでも入れると、<g> と図形の transform を座標に焼き込み、図形をすべて絶対座標の <path> に書き直す
// （p5.plotSvg 0.1.x は translate / rotate を <g transform> で残し、円弧を A で書くため）。
// 3 段とも切ると、受け取った文字列をそのまま返す（CLI と同じ出力になる）。

import { roundNumber } from '../format';
import type { ConvertOptions } from '../types';
import { clipSubpath, insideFrame, type Frame } from './clip';
import { IDENTITY, applyMatrix, isIdentity, multiply, parseTransform, transformSubpath, type Matrix, type Point, type Subpath } from './geometry';
import { placeOnPaper, type PaperMm, type Placement } from './place';
import { SHAPES, isFiniteSubpaths } from './shapes';
import { attr, element, numAttr, parseXml, serializeXml, type XmlElement, type XmlNode } from './xml';

/** 画面で入り切りする設定（保存する値） */
export interface PostprocessSettings {
  /** 作品の枠で切る */
  clip: boolean;
  /** 点（plotSvg の小さな <circle>）を長さ 0 のパスにする */
  points: boolean;
  /** 用紙に置く */
  place: boolean;
  /** 用紙に置くときの余白（mm） */
  marginMm: number;
}

export const DEFAULT_POSTPROCESS: Readonly<PostprocessSettings> = Object.freeze({ clip: true, points: true, place: true, marginMm: 0 });

/** 保存されていた値を、使える値に直す */
export function normalizePostprocess(saved: unknown): PostprocessSettings {
  const s = (saved ?? {}) as Partial<Record<keyof PostprocessSettings, unknown>>;
  const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
  return {
    clip: bool(s.clip, DEFAULT_POSTPROCESS.clip),
    points: bool(s.points, DEFAULT_POSTPROCESS.points),
    place: bool(s.place, DEFAULT_POSTPROCESS.place),
    marginMm: typeof s.marginMm === 'number' && Number.isFinite(s.marginMm) && s.marginMm >= 0 ? s.marginMm : DEFAULT_POSTPROCESS.marginMm,
  };
}

/** p5.plotSvg 0.1.x の setSvgPointRadius() の既定値。この半径の <circle> を点とみなす */
export const PLOTSVG_POINT_RADIUS = 0.25;

export interface PostprocessOptions extends PostprocessSettings {
  /** 用紙の大きさ（mm、向きを反映したもの）。place のときに使う */
  paper: PaperMm;
  pointRadius?: number;
}

export interface PostprocessReport {
  /** 枠の外にあって、丸ごと消した図形と点の数 */
  removed: number;
  /** 枠で切った図形の数 */
  cut: number;
  /** 長さ 0 のパスにした点の数 */
  points: number;
}

export interface PostprocessResult {
  /** 保存とプレビューに使う SVG（用紙に置いたときは width / height が mm） */
  svg: string;
  /**
   * svg2gcode に渡す SVG。用紙に置いたときは、width / height を dpi での px に書き直す。
   * svg2gcode 0.3.4 は mm を 96 dpi で px に直してから dpi で mm に戻すので、こうしないと dpi が 96 以外で大きさがずれる。
   */
  forGcode: (dpi: number) => string;
  placement: Placement | null;
  report: PostprocessReport;
  warnings: string[];
}

/**
 * origin で G-code が動くか（0 以外の値がある軸があるか）。
 * svg2gcode 0.3.4 は「origin − 外接矩形の左下」だけ動かすが、外接矩形は (0, 0) から広げて求めるので、
 * 線がすべて用紙の内側（座標が 0 以上）にあれば左下は (0, 0) のままで、origin [0, 0] は未指定と同じになる。
 * 0 以外の origin は、mm を 96 dpi で読んだあとプロファイルの dpi で戻すため、origin × 96 ÷ dpi mm だけ動く。
 */
export const movesOrigin = (options: Pick<ConvertOptions, 'origin'>): boolean => !!options.origin.x || !!options.origin.y;

const GEOMETRY_ATTRS = new Set(['d', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'transform', 'pathLength']);
/** そのまま残す要素（描かないもの） */
const PASSTHROUGH = new Set(['style', 'defs', 'title', 'desc', 'metadata']);
const CONTAINERS = new Set(['g', 'a', 'switch']);

const fmt = (v: number) => roundNumber(v, 4);
const fmtPoint = (p: Point) => `${fmt(p.x)},${fmt(p.y)}`;

function pathData(sps: Subpath[]): string {
  return sps
    .map((sp) => {
      let d = `M ${fmtPoint(sp.segments[0]!.p0)}`;
      for (const s of sp.segments) d += s.kind === 'L' ? ` L ${fmtPoint(s.p1)}` : ` C ${fmtPoint(s.p1)} ${fmtPoint(s.p2)} ${fmtPoint(s.p3)}`;
      return sp.closed ? `${d} Z` : d;
    })
    .join(' ');
}

const matrixAttr = (m: Matrix): string => `matrix(${[m.a, m.b, m.c, m.d, m.e, m.f].map((v) => roundNumber(v, 6)).join(' ')})`;

function setAttr(attrs: [string, string][], name: string, value: string): [string, string][] {
  return attrs.some(([k]) => k === name) ? attrs.map(([k, v]) => [k, k === name ? value : v]) : [...attrs, [name, value]];
}

/** viewBox（無ければ width / height）から作品の枠を読む */
function readFrame(svg: XmlElement): Frame | null {
  const vb = attr(svg, 'viewBox')?.trim().split(/[\s,]+/).map(Number);
  if (vb && vb.length === 4 && vb.every(Number.isFinite) && vb[2]! > 0 && vb[3]! > 0) return { x: vb[0]!, y: vb[1]!, width: vb[2]!, height: vb[3]! };
  const [w, h] = [numAttr(svg, 'width', NaN), numAttr(svg, 'height', NaN)];
  return w > 0 && h > 0 ? { x: 0, y: 0, width: w, height: h } : null;
}

export function postprocessSvg(input: string, options: PostprocessOptions): PostprocessResult {
  const report: PostprocessReport = { removed: 0, cut: 0, points: 0 };
  const warnings: string[] = [];
  if (!options.clip && !options.points && !options.place) return { svg: input, forGcode: () => input, placement: null, report, warnings };

  const nodes = parseXml(input);
  const root = nodes.find((n): n is XmlElement => n.type === 'element' && n.name === 'svg');
  if (!root) throw new Error('svg: no <svg> element');
  const frame = readFrame(root);
  if (!frame) warnings.push('SVG に viewBox も width / height も無いため、キャンバス外の線の除去と用紙への配置を行いませんでした');

  let placement: Placement | null = null;
  if (options.place && frame) {
    const rotate = options.paper.width > options.paper.height ? frame.height > frame.width : frame.width > frame.height;
    placement = placeOnPaper(frame, options.paper, options.marginMm, rotate);
    if (!placement) warnings.push(`余白（${options.marginMm} mm）が用紙に対して大きすぎるため、用紙に配置しませんでした`);
  }
  const clipFrame = options.clip ? frame : null;
  const after = placement?.matrix ?? IDENTITY;
  const pointRadius = options.pointRadius ?? PLOTSVG_POINT_RADIUS;
  const warned = new Set<string>();
  const warnOnce = (key: string, message: string) => {
    if (!warned.has(key)) warnings.push(message);
    warned.add(key);
  };

  const keptAttrs = (el: XmlElement) => el.attrs.filter(([k]) => !GEOMETRY_ATTRS.has(k));

  /** 変換を焼き込めない要素は、合成した transform を付けてそのまま残す */
  function asIs(el: XmlElement, m: Matrix): XmlElement {
    const total = multiply(after, m);
    const attrs = el.attrs.filter(([k]) => k !== 'transform');
    return { ...el, attrs: isIdentity(total) ? attrs : [...attrs, ['transform', matrixAttr(total)]] };
  }

  function shape(el: XmlElement, m: Matrix): XmlElement | null {
    if (options.points && el.name === 'circle' && Math.abs(numAttr(el, 'r') - pointRadius) < 1e-9) {
      const c = applyMatrix(m, { x: numAttr(el, 'cx'), y: numAttr(el, 'cy') });
      if (clipFrame && !insideFrame(clipFrame, c)) {
        report.removed++;
        return null;
      }
      report.points++;
      const p = applyMatrix(after, c);
      return element('path', [['d', `M ${fmtPoint(p)} L ${fmtPoint(p)}`], ...keptAttrs(el)]);
    }
    let sps: Subpath[];
    try {
      sps = SHAPES[el.name]!(el);
    } catch (e) {
      warnOnce(`bad:${el.name}`, `<${el.name}> を解釈できなかったため、除去せずに残しました（${(e as Error).message}）`);
      return asIs(el, m);
    }
    if (!isFiniteSubpaths(sps)) {
      warnOnce(`unit:${el.name}`, `<${el.name}> に単位や % の付いた値があるため、除去せずに残しました`);
      return asIs(el, m);
    }
    sps = sps.map((sp) => transformSubpath(m, sp));
    if (clipFrame) {
      const clipped = sps.flatMap((sp) => clipSubpath(sp, clipFrame));
      if (clipped.length === 0) {
        if (sps.length > 0) report.removed++;
        return null;
      }
      if (clipped.length !== sps.length || clipped.some((sp, k) => sp !== sps[k])) report.cut++;
      sps = clipped;
    }
    if (sps.length === 0) return null;
    if (!isIdentity(after)) sps = sps.map((sp) => transformSubpath(after, sp));
    return element('path', [['d', pathData(sps)], ...keptAttrs(el)]);
  }

  function walk(children: XmlNode[], m: Matrix): XmlNode[] {
    const out: XmlNode[] = [];
    for (const n of children) {
      if (n.type === 'raw') {
        out.push(n);
        continue;
      }
      const t = attr(n, 'transform');
      let own: Matrix | null = t === undefined ? IDENTITY : parseTransform(t);
      if (!own) {
        warnOnce(`transform:${t}`, `transform="${t}" を解釈できなかったため、無視しました`);
        own = IDENTITY;
      }
      const local = multiply(m, own);
      if (PASSTHROUGH.has(n.name)) out.push(n);
      else if (CONTAINERS.has(n.name)) {
        const kids = walk(n.children, local);
        const attrs = n.attrs.filter(([k]) => k !== 'transform');
        if (!kids.some((k) => k.type === 'element')) continue;
        // 属性の無い <g> は、transform を焼き込んだあとは意味が無いので、中身だけを残す
        if (n.name === 'g' && attrs.length === 0) out.push(...kids);
        else out.push({ ...n, attrs, children: kids });
      } else if (Object.hasOwn(SHAPES, n.name)) {
        const s = shape(n, local);
        if (s) out.push(s);
      } else {
        warnOnce(`tag:${n.name}`, `<${n.name}> は線の除去や配置の変更に対応していないため、そのまま残しました`);
        out.push(asIs(n, local));
      }
    }
    return out;
  }

  const body = walk(root.children, IDENTITY);
  let rootAttrs = root.attrs;
  if (options.points) rootAttrs = setAttr(rootAttrs, 'stroke-linecap', 'round');
  if (placement) rootAttrs = setAttr(rootAttrs, 'viewBox', placement.viewBox.map(fmt).join(' '));

  const steps = [options.clip && 'clip', options.points && 'points', placement && `place ${fmt(placement.paper.width)}x${fmt(placement.paper.height)}mm margin ${fmt(options.marginMm)}mm`].filter(Boolean);
  const comment: XmlNode = { type: 'raw', raw: `<!-- Post-processed by Plototyper: ${steps.join(', ')} -->`, blank: false };
  const render = (size: [width: string, height: string] | null): string => {
    const attrs = size ? setAttr(setAttr(rootAttrs, 'width', size[0]), 'height', size[1]) : rootAttrs;
    const doc = nodes.flatMap((n): XmlNode[] => (n === root ? [comment, { ...root, attrs, children: body }] : [n]));
    return serializeXml(doc);
  };

  const svg = render(placement ? [`${fmt(placement.paper.width)}mm`, `${fmt(placement.paper.height)}mm`] : null);
  const forGcode = (dpi: number) =>
    placement ? render([placement.paper.width, placement.paper.height].map((mm) => roundNumber((mm / 25.4) * dpi, 6)) as [string, string]) : svg;
  return { svg, forGcode, placement, report, warnings };
}
