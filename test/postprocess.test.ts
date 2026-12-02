// SVG の後処理（枠で切る・点を直す・用紙に置く）のテスト。幾何は曲線上の点で確かめ、G-code は WASM で変換して確かめる。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadConverter, postprocessSvg, movesOrigin, DEFAULT_POSTPROCESS, normalizePostprocess, type ConvertOptions, type PostprocessOptions } from '../converter/index';
import { cubicRoots, clipSegment, type Frame } from '../converter/svg/clip';
import { pointAt, svgArc, parseTransform, applyMatrix, type Cubic, type Segment } from '../converter/svg/geometry';
import { parsePathData } from '../converter/svg/shapes';
import { placeOnPaper } from '../converter/svg/place';
import { parseXml, serializeXml, type XmlElement, type XmlNode } from '../converter/svg/xml';

const here = (p: string) => new URL(p, import.meta.url);
const read = (p: string) => readFileSync(here(p), 'utf8');
const converter = await loadConverter(readFileSync(here('../converter/wasm/svg2gcode_wasm_bg.wasm')));

const A4 = { width: 210, height: 297 };
const ALL: PostprocessOptions = { ...DEFAULT_POSTPROCESS, paper: A4 };
const OFF: PostprocessOptions = { clip: false, points: false, place: false, marginMm: 0, paper: A4 };
const gcodeOptions = (dpi: number): ConvertOptions => ({ tool_on: 'G0 Z10', tool_off: 'G0 Z0', feedrate: 6000, tolerance: 0.002, dpi, origin: {} });

const svgDoc = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" version="1.1" width="${w / 96}in" height="${h / 96}in" viewBox="0 0 ${w} ${h}">\n<g vector-effect="non-scaling-stroke">\n${body}\n</g>\n</svg>`;

function elements(svg: string): XmlElement[] {
  const out: XmlElement[] = [];
  const walk = (ns: XmlNode[]) => ns.forEach((n) => n.type === 'element' && (out.push(n), walk(n.children)));
  walk(parseXml(svg));
  return out;
}
const attrOf = (el: XmlElement, k: string) => el.attrs.find(([n]) => n === k)?.[1];
const paths = (svg: string) => elements(svg).filter((e) => e.name === 'path').map((e) => parsePathData(attrOf(e, 'd')!));

/** 各区間を 64 等分した曲線上の点がすべて枠の中か */
function allInside(svg: string, f: Frame, eps = 1e-6): boolean {
  return paths(svg).every((sps) =>
    sps.every((sp) =>
      sp.segments.every((s) =>
        Array.from({ length: 65 }, (_, k) => pointAt(s, k / 64)).every(
          (p) => p.x >= f.x - eps && p.x <= f.x + f.width + eps && p.y >= f.y - eps && p.y <= f.y + f.height + eps,
        ),
      ),
    ),
  );
}

/** G-code の G0 / G1 の X / Y（Z だけの行は除く） */
function moves(gcode: string): { g: string; x: number; y: number }[] {
  return gcode
    .split('\n')
    .map((l) => l.match(/^(G[01])\s+X(-?[\d.]+)\s+Y(-?[\d.]+)/))
    .filter((m): m is RegExpMatchArray => !!m)
    .map((m) => ({ g: m[1]!, x: Number(m[2]), y: Number(m[3]) }));
}

test('3 段とも切ると、受け取った文字列をそのまま返す', () => {
  const svg = read('../fixtures/svg/tree.svg');
  const r = postprocessSvg(svg, OFF);
  assert.equal(r.svg, svg);
  assert.equal(r.forGcode(200), svg);
});

test('保存されていた値を直す: 壊れた値は既定値に戻す', () => {
  assert.deepEqual(normalizePostprocess(undefined), DEFAULT_POSTPROCESS);
  assert.deepEqual(normalizePostprocess({ clip: false, marginMm: -3, place: 'yes' }), { ...DEFAULT_POSTPROCESS, clip: false });
  assert.deepEqual(normalizePostprocess({ marginMm: 12.5 }), { ...DEFAULT_POSTPROCESS, marginMm: 12.5 });
});

test('XML を読んで書き戻すと、要素と属性が保たれる', () => {
  const svg = read('../fixtures/svg/cord.svg');
  const again = serializeXml(parseXml(svg));
  assert.deepEqual(elements(again).map((e) => [e.name, e.attrs]), elements(svg).map((e) => [e.name, e.attrs]));
});

test('transform の読み方: translate・rotate・scale・matrix・rotate(a, cx, cy)', () => {
  const near = (a: { x: number; y: number }, b: { x: number; y: number }) => assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-9, `${JSON.stringify(a)} != ${JSON.stringify(b)}`);
  near(applyMatrix(parseTransform('translate(10, 20) rotate(90)')!, { x: 5, y: 0 }), { x: 10, y: 25 });
  near(applyMatrix(parseTransform('scale(2) translate(1 1)')!, { x: 0, y: 0 }), { x: 2, y: 2 });
  near(applyMatrix(parseTransform('matrix(1 0 0 1 3 4)')!, { x: 1, y: 1 }), { x: 4, y: 5 });
  near(applyMatrix(parseTransform('rotate(180, 10, 10)')!, { x: 0, y: 0 }), { x: 20, y: 20 });
  assert.equal(parseTransform('perspective(3)'), null);
});

test('円弧（A）を 3 次ベジェにすると、端点が一致し、途中の点が円の上にある', () => {
  const segs = svgArc({ x: 100, y: 0 }, 100, 100, 0, false, true, { x: -50, y: 86.6025 });
  const last = segs[segs.length - 1] as Cubic;
  assert.deepEqual(last.p3, { x: -50, y: 86.6025 });
  for (const s of segs) for (let k = 0; k <= 8; k++) assert.ok(Math.abs(Math.hypot(pointAt(s, k / 8).x, pointAt(s, k / 8).y) - 100) < 1e-3);
});

test('相対座標・H / V / S / Q / T / Z を含む path を読む', () => {
  const [a, b] = parsePathData('m 10 10 h 10 v 10 z M 0 0 Q 10 0 10 10 T 20 20 S 30 30 40 40');
  assert.equal(a!.closed, true);
  assert.deepEqual(a!.segments.map((s) => s.kind === 'L' && s.p1), [{ x: 20, y: 10 }, { x: 20, y: 20 }, { x: 10, y: 10 }]);
  assert.deepEqual((b!.segments[2] as Cubic).p3, { x: 40, y: 40 });
});

test('3 次ベジェが値をとる t: 退化した係数（直線と同じ制御点）でも求まる', () => {
  const ts = cubicRoots(0, 1 / 3, 2 / 3, 1, 0.25);
  assert.equal(ts.length, 1);
  assert.ok(Math.abs(ts[0]! - 0.25) < 1e-12);
  assert.equal(cubicRoots(0, 1, 1, 0, 2).length, 0);
});

test('切り出した区間の中点が、元の曲線の (t0 + t1) / 2 の点と一致する', () => {
  const s: Segment = { kind: 'C', p0: { x: 10, y: 50 }, p1: { x: 60, y: -150 }, p2: { x: 140, y: 250 }, p3: { x: 190, y: 50 } };
  const parts = clipSegment(s, { x: 0, y: 0, width: 200, height: 100 });
  assert.equal(parts.length, 3);
  for (const { segment, t0, t1 } of parts) {
    const got = pointAt(segment, 0.5);
    const expected = pointAt(s, (t0 + t1) / 2);
    assert.ok(Math.hypot(got.x - expected.x, got.y - expected.y) < 1e-9);
  }
});

test('枠から出て戻る線は別のサブパスになり、枠の中の点だけが残る', () => {
  const svg = svgDoc(100, 100, '<polyline points="10,50 150,50 150,80 50,80"/>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  const [sps] = paths(r.svg);
  assert.equal(sps!.length, 2);
  assert.deepEqual(sps!.map((sp) => [sp.segments[0]!.p0, sp.segments[sp.segments.length - 1]!.kind === 'L' && (sp.segments[sp.segments.length - 1] as { p1: unknown }).p1]), [
    [{ x: 10, y: 50 }, { x: 100, y: 50 }],
    [{ x: 100, y: 80 }, { x: 50, y: 80 }],
  ]);
  assert.equal(r.report.cut, 1);
});

test('枠に沿った線と、枠の中の閉じた図形は切らない', () => {
  const svg = svgDoc(100, 100, '<line x1="0" y1="0" x2="100" y2="0"/><rect x="10" y="10" width="20" height="20"/>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  assert.equal(r.report.cut, 0);
  const [line, rect] = paths(r.svg);
  assert.equal(line!.length, 1);
  assert.equal(rect![0]!.closed, true);
});

test('枠をまたぐ閉じた図形は、切れ目でつないで開いた線になる', () => {
  const svg = svgDoc(100, 100, '<rect x="50" y="20" width="100" height="40"/>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  const [sps] = paths(r.svg);
  assert.equal(sps!.length, 1);
  assert.equal(sps![0]!.closed, false);
  assert.deepEqual(sps![0]!.segments[0]!.p0, { x: 100, y: 60 });
});

test('枠の外の図形は消え、空になったグループも消える', () => {
  const svg = svgDoc(100, 100, '<g id="layer"><line x1="200" y1="0" x2="300" y2="10"/></g><circle cx="50" cy="50" r="10"/>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  assert.equal(r.report.removed, 1);
  assert.ok(!r.svg.includes('id="layer"'));
  assert.equal(paths(r.svg).length, 1);
});

test('fixtures: 3 枚とも transform・円・円弧・line が残らず、曲線上の点がすべて枠の中にある', () => {
  for (const name of ['flow', 'tree', 'cord']) {
    const svg = read(`../fixtures/svg/${name}.svg`);
    const r = postprocessSvg(svg, { ...ALL, place: false });
    const els = elements(r.svg);
    assert.ok(!els.some((e) => attrOf(e, 'transform')), name);
    assert.ok(!els.some((e) => ['circle', 'line', 'ellipse'].includes(e.name)), name);
    assert.ok(!paths(r.svg).some((sps) => sps.length === 0), name);
    const vb = attrOf(els.find((e) => e.name === 'svg')!, 'viewBox')!.split(' ').map(Number);
    assert.ok(allInside(r.svg, { x: vb[0]!, y: vb[1]!, width: vb[2]!, height: vb[3]! }), name);
    assert.deepEqual(r.warnings, [], name);
  }
});

test('大きく暴れる曲線を切っても、曲線上の点がすべて枠の中にある', () => {
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 600 - 250;
  const d = Array.from({ length: 200 }, () => `M ${rand()},${rand()} C ${rand()},${rand()} ${rand()},${rand()} ${rand()},${rand()}`).join(' ');
  const f = { x: 0, y: 0, width: 100, height: 100 };
  const svg = svgDoc(100, 100, `<path d="${d}"/>`);
  assert.ok(!allInside(svg, f));
  const r = postprocessSvg(svg, { ...ALL, place: false });
  assert.equal(r.report.cut, 1);
  assert.ok(allInside(r.svg, f));
});

test('fixtures: 切らずに座標を焼き込むだけなら、G-code の描く範囲は元と同じ', () => {
  for (const name of ['tree', 'cord']) {
    const svg = read(`../fixtures/svg/${name}.svg`);
    const flat = postprocessSvg(svg, { ...OFF, points: true }).svg;
    const box = (g: string) => {
      const ms = moves(converter.convert(g, gcodeOptions(200))).filter((m) => m.g === 'G1');
      return [Math.min(...ms.map((m) => m.x)), Math.max(...ms.map((m) => m.x)), Math.min(...ms.map((m) => m.y)), Math.max(...ms.map((m) => m.y))];
    };
    box(svg).forEach((v, k) => assert.ok(Math.abs(v - box(flat)[k]!) < 0.01, `${name}: ${box(svg)} vs ${box(flat)}`));
  }
});

test('点は長さ 0 のパスになり、ペンを 1 回下ろすだけで XY が動かない', () => {
  const svg = svgDoc(100, 100, '<circle cx="20" cy="30" r="0.25"/><circle cx="150" cy="30" r="0.25"/>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  assert.equal(r.report.points, 1);
  assert.equal(r.report.removed, 1);
  assert.ok(r.svg.includes('d="M 20,30 L 20,30"'));
  assert.ok(r.svg.includes('stroke-linecap="round"'));
  const gcode = converter.convert(r.svg, gcodeOptions(96));
  assert.equal(gcode.split('\n').filter((l) => l.trim() === 'G0 Z10').length, 1);
  const g1 = moves(gcode).filter((m) => m.g === 'G1');
  assert.ok(g1.length >= 1 && g1.every((m) => m.x === g1[0]!.x && m.y === g1[0]!.y));
});

test('点を直さないときは、点の円も普通の円として扱う', () => {
  const svg = svgDoc(100, 100, '<circle cx="20" cy="30" r="0.25"/>');
  const r = postprocessSvg(svg, { ...ALL, points: false, place: false });
  assert.equal(r.report.points, 0);
  assert.ok(!r.svg.includes('stroke-linecap'));
  assert.ok(paths(r.svg)[0]![0]!.segments.length > 1);
});

test('用紙に置く: 余白 0 の A4 は width / height が mm で、viewBox が作品と同じ', () => {
  const r = postprocessSvg(svgDoc(1654, 2339, '<line x1="0" y1="0" x2="10" y2="0"/>'), ALL);
  const svgEl = elements(r.svg).find((e) => e.name === 'svg')!;
  assert.equal(attrOf(svgEl, 'width'), '210mm');
  assert.equal(attrOf(svgEl, 'height'), '297mm');
  const vb = attrOf(svgEl, 'viewBox')!.split(' ').map(Number);
  assert.ok(Math.abs(vb[0]!) < 1 && vb[2]! >= 1654 - 1e-6 && Math.abs(vb[3]! - 2339) < 1);
});

test('用紙に置く: 1920 × 1080 を A3 縦・余白 30 mm に回さずに置くと、docs の例の viewBox になる', () => {
  const p = placeOnPaper({ x: 0, y: 0, width: 1920, height: 1080 }, { width: 297, height: 420 }, 30, false)!;
  assert.deepEqual(p.viewBox.map((v) => Number(v.toFixed(2))), [-243.04, -1161.27, 2406.08, 3402.53]);
});

test('用紙に置く: A4 縦・余白 10 mm で、作品の上端の水平線が G-code で Y = 297 - 余白の位置になる（dpi によらない）', () => {
  // 1654 × 2339 は A4 とほぼ同じ縦横比。上端を左から右へ
  const svg = svgDoc(1654, 2339, '<line x1="0" y1="0" x2="1654" y2="0"/>');
  const r = postprocessSvg(svg, { ...ALL, marginMm: 10 });
  const k = r.placement!.mmPerPx;
  const top = 297 / 2 + (2339 * k) / 2;
  for (const dpi of [96, 200, 300]) {
    const ms = moves(converter.convert(r.forGcode(dpi), gcodeOptions(dpi)));
    assert.ok(ms.every((m) => Math.abs(m.y - top) < 1e-3), `dpi ${dpi}: ${JSON.stringify(ms)}`);
    const xs = ms.map((m) => m.x);
    assert.ok(Math.abs(Math.min(...xs) - (210 - 1654 * k) / 2) < 1e-3 && Math.abs(Math.max(...xs) - (210 + 1654 * k) / 2) < 1e-3, `dpi ${dpi}`);
  }
});

test('用紙に置く: 用紙が横で作品が縦なら、時計回りに 90 度回して置く', () => {
  // 作品の左上の点 → 用紙の右上へ
  const svg = svgDoc(100, 200, '<circle cx="0" cy="0" r="0.25"/>');
  const r = postprocessSvg(svg, { ...ALL, paper: { width: 200, height: 100 } });
  const [m] = moves(converter.convert(r.forGcode(200), gcodeOptions(200)));
  assert.ok(Math.abs(m!.x - 200) < 1e-3 && Math.abs(m!.y - 100) < 1e-3, JSON.stringify(m));
});

test('用紙に置く: 余白が大きすぎるときは置かずに警告する', () => {
  const r = postprocessSvg(svgDoc(100, 100, '<line x1="0" y1="0" x2="10" y2="0"/>'), { ...ALL, marginMm: 200 });
  assert.equal(r.placement, null);
  assert.equal(r.warnings.length, 1);
});

test('fixtures: 用紙に置いた G-code が、用紙の作品の範囲に収まる', () => {
  for (const name of ['flow', 'tree', 'cord']) {
    const r = postprocessSvg(read(`../fixtures/svg/${name}.svg`), { ...ALL, marginMm: 15 });
    const p = r.placement!;
    const [w, h] = [p.art.width * p.mmPerPx, p.art.height * p.mmPerPx];
    const [x0, y0] = [(210 - w) / 2, (297 - h) / 2];
    const ms = moves(converter.convert(r.forGcode(200), gcodeOptions(200))).filter((m) => !(m.x === 0 && m.y === 0));
    assert.ok(ms.length > 0, name);
    assert.ok(ms.every((m) => m.x >= x0 - 1e-3 && m.x <= x0 + w + 1e-3 && m.y >= y0 - 1e-3 && m.y <= y0 + h + 1e-3), name);
  }
});

test('同じ入力からは同じ SVG になる', () => {
  const svg = read('../fixtures/svg/tree.svg');
  assert.equal(postprocessSvg(svg, ALL).svg, postprocessSvg(svg, ALL).svg);
});

test('切れない要素（text）は、合成した transform を付けて残し、警告する', () => {
  const svg = svgDoc(100, 100, '<g transform="translate(5, 6)"><text x="1" y="2">hi</text></g>');
  const r = postprocessSvg(svg, { ...ALL, place: false });
  assert.ok(r.svg.includes('<text x="1" y="2" transform="matrix(1 0 0 1 5 6)">hi</text>'), r.svg);
  assert.equal(r.warnings.length, 1);
});

test('用紙に置いた G-code では origin [0, 0] は未指定と同じで、0 以外は origin × 96 ÷ dpi mm だけずれる', () => {
  const svg = svgDoc(1000, 1000, '<rect x="100" y="100" width="100" height="100" fill="none" stroke="black"/>');
  const placed = postprocessSvg(svg, { ...ALL, marginMm: 10 }).forGcode(200);
  const bbox = (origin: ConvertOptions['origin']) => {
    const g = converter.convert(placed, { ...gcodeOptions(200), origin });
    const xy = [...g.matchAll(/X(-?[\d.]+)\s*Y(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
    return [Math.min(...xy.map((p) => p[0])), Math.min(...xy.map((p) => p[1]))] as const;
  };
  const none = bbox({});
  assert.deepEqual(bbox({ x: 0, y: 0 }), none);
  const moved = bbox({ x: 10, y: 20 });
  assert.ok(Math.abs(moved[0] - none[0] - (10 * 96) / 200) < 1e-3 && Math.abs(moved[1] - none[1] - (20 * 96) / 200) < 1e-3);
  assert.ok(movesOrigin({ origin: { x: 10 } }) && !movesOrigin({ origin: { x: 0, y: 0 } }) && !movesOrigin({ origin: {} }));
});
