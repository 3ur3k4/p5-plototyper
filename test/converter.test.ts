// fixtures の SVG を WASM で変換し、svg2gcode CLI の出力と比べる。
// 設定は前身の svg2gcode_settings.json をそのまま使う（差を消すために変えない）。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadConverter, optionsFromCliSettings, roundGcode, roundNumber, type ConvertOptions } from '../converter/index';

const here = (p: string) => new URL(p, import.meta.url);
const read = (p: string) => readFileSync(here(p), 'utf8');

const converter = await loadConverter(readFileSync(here('../converter/wasm/svg2gcode_wasm_bg.wasm')));
const settings = JSON.parse(read('../fixtures/svg2gcode_settings.json'));
const options = optionsFromCliSettings(settings);
const FIXTURES = ['flow', 'tree', 'cord'];

/** 比較から外す行: コメントだけの行（日付などが入りうる）。今の CLI 出力には無い */
const comparable = (gcode: string) => gcode.split('\n').filter((l) => !/^\s*(;|\()/.test(l));

test('前身の設定ファイルの値がそのまま options になる', () => {
  assert.deepEqual(options, {
    tool_on: 'G0 Z10',
    tool_off: 'G0 Z0',
    feedrate: 6000,
    tolerance: 0.002,
    dpi: 200,
    origin: { x: 0, y: 0 },
  });
});

for (const name of FIXTURES) {
  const svg = read(`../fixtures/svg/${name}.svg`);
  const cli = read(`../fixtures/cli/${name}.gcode`);

  test(`${name}: 4 桁に丸めると CLI と全行一致する`, () => {
    const wasm = comparable(converter.convert(svg, options));
    const ref = comparable(roundGcode(cli));
    assert.equal(wasm.length, ref.length);
    assert.deepEqual(wasm, ref);
  });

  test(`${name}: 丸める前の差は、円と円弧の行の 1e-9 mm 未満の端数だけ`, () => {
    const wasm = comparable(converter.convertRaw(svg, options));
    const ref = comparable(cli);
    assert.equal(wasm.length, ref.length);
    let owner = '';
    for (let i = 0; i < ref.length; i++) {
      owner = ref[i].match(/;(.*)$/)?.[1] ?? owner;
      if (wasm[i] === ref[i]) continue;
      // 違ってよいのは三角関数を通る図形（circle / ellipse / 弧を含む path）だけ
      assert.match(owner, /(circle|ellipse|path)$/, `line ${i + 1}: ${ref[i]} / ${wasm[i]}`);
      const words = (l: string) => l.replace(/;.*$/, '').trim().split(/\s+/);
      const [a, b] = [words(ref[i]), words(wasm[i])];
      assert.equal(a.length, b.length);
      a.forEach((w, k) => {
        assert.equal(w[0], b[k][0]);
        if (w === b[k]) return;
        assert.ok(Math.abs(Number(w.slice(1)) - Number(b[k].slice(1))) < 1e-9, `line ${i + 1}: ${w} / ${b[k]}`);
      });
    }
  });
}

test('roundNumber: 4 桁・末尾の 0 なし・-0 は 0', () => {
  assert.equal(roundNumber('19.999999999999996'), '20');
  assert.equal(roundNumber('297.4479572999999'), '297.448');
  assert.equal(roundNumber('-0.00001'), '0');
  assert.equal(roundNumber('10'), '10');
  assert.equal(roundNumber('1e-7'), '0');
  assert.equal(roundNumber('-12.34567'), '-12.3457');
});

test('roundGcode: X/Y/Z/F だけ丸め、コメントには触らない', () => {
  const src = [
    'G21',
    'G90;svg > g > path X1.23456789',
    'G1 X297.4479572999999 Y78.1088481 F6000.0000001;svg > line',
    'G0 Z10.00004 (keep X1.234567) Y1.000049',
    'G4 P0.123456',
    '',
  ].join('\n');
  assert.equal(
    roundGcode(src),
    [
      'G21',
      'G90;svg > g > path X1.23456789',
      'G1 X297.448 Y78.1088 F6000;svg > line',
      'G0 Z10 (keep X1.234567) Y1',
      'G4 P0.123456',
      '',
    ].join('\n'),
  );
});

test('origin は x / y を別々に渡せ、未指定の軸は動かない（CLI の --origin と同じ値）', () => {
  // CLI: svg2gcode t.svg --dpi 200 --on "G0 Z10" --off "G0 Z0" --feedrate 6000 --origin 50,50
  //      → G0 X28.8 Y67.2 / G1 X33.6 Y67.2
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="100mm" viewBox="0 0 100 100"><line x1="10" y1="10" x2="20" y2="10"/></svg>';
  const moves = (origin: ConvertOptions['origin'] | undefined) =>
    converter.convert(svg, { ...options, origin: origin as ConvertOptions['origin'] }).split('\n').filter((l) => /^G[01] X/.test(l)).join(' | ');
  assert.equal(moves({}), 'G0 X4.8 Y43.2 | G1 X9.6 Y43.2 F6000');
  assert.equal(moves(undefined), 'G0 X4.8 Y43.2 | G1 X9.6 Y43.2 F6000');
  assert.equal(moves({ x: 50, y: 50 }), 'G0 X28.8 Y67.2 | G1 X33.6 Y67.2 F6000');
  assert.equal(moves({ x: 50 }), 'G0 X28.8 Y43.2 | G1 X33.6 Y43.2 F6000');
  // svg2gcode 0.3.x の挙動: この例と fixtures では origin [0, 0] は未指定と同じ出力になる
  assert.equal(moves({ x: 0, y: 0 }), moves({}));
});

test('壊れた入力は、どの欄かが分かる接頭つきの例外になる', () => {
  const svg = read('../fixtures/svg/cord.svg');
  assert.throws(() => converter.convert(svg, { ...options, tool_on: 'G0 Z(' }), /^Error: tool_on: /);
  assert.throws(() => converter.convert(svg, { ...options, tool_off: 'G0 Z(' }), /^Error: tool_off: /);
  assert.throws(() => converter.convert('<svg', options), /^Error: svg: /);
  assert.throws(() => converter.convert(svg, { ...options, feedrate: undefined as unknown as number }), /^Error: options: feedrate/);
});
