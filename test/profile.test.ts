// プロファイルと svg2gcode CLI の設定ファイルとの読み替え、Tool On / Off の検証を確かめる。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  loadConverter, optionsFromCliSettings, roundGcode,
  fieldsFromCliSettings, cliSettingsFromFields, parseFieldInputs, parseCliSettingsJson, cliSettingsJson, describeSnippetError,
} from '../converter/index';

const here = (p: string) => new URL(p, import.meta.url);
const read = (p: string) => readFileSync(here(p), 'utf8');

const converter = await loadConverter(readFileSync(here('../converter/wasm/svg2gcode_wasm_bg.wasm')));
const fixture = JSON.parse(read('../fixtures/svg2gcode_settings.json'));

/** 「p5js-sketch-browser と同じ」プロファイルの中身は、こうして作る */
const builtin = parseCliSettingsJson(read('../fixtures/svg2gcode_settings.json'));

test('「p5js-sketch-browser と同じ」は前身の設定ファイルと同じ内容になる（CLI の --export と同じ形）', () => {
  assert.deepEqual(builtin, fixture);
  assert.deepEqual(JSON.parse(cliSettingsJson(builtin)), fixture);
});

test('欄の値 → CLI の設定 → 欄の値 で元に戻る', () => {
  const fields = fieldsFromCliSettings(fixture);
  assert.deepEqual(fields, { tool_on: 'G0 Z10', tool_off: 'G0 Z0', feedrate: 6000, tolerance: 0.002, dpi: 200, origin_x: 0, origin_y: 0 });
  assert.deepEqual(cliSettingsFromFields(fields), fixture);
  const blank = { ...fields, tool_on: '', origin_x: null, origin_y: null };
  const settings = cliSettingsFromFields(blank);
  assert.equal(settings.machine.tool_on_sequence, null);
  assert.deepEqual(settings.conversion.origin, [null, null]);
  assert.deepEqual(fieldsFromCliSettings(settings), blank);
});

test('「p5js-sketch-browser と同じ」で変換した G-code は、fixtures の CLI の出力と一致する', () => {
  const options = optionsFromCliSettings(builtin);
  for (const name of ['flow', 'tree', 'cord']) {
    const wasm = converter.convert(read(`../fixtures/svg/${name}.svg`), options);
    assert.equal(wasm, roundGcode(read(`../fixtures/cli/${name}.gcode`)), name);
  }
});

test('parseFieldInputs: 数値でない欄、正でない欄を指摘する', () => {
  const ok = parseFieldInputs({ tool_on: 'G0 Z10', tool_off: '', feedrate: '6000', tolerance: '0.002', dpi: '200', origin_x: '', origin_y: '-5' });
  assert.deepEqual(ok.errors, []);
  assert.deepEqual(ok.fields, { tool_on: 'G0 Z10', tool_off: '', feedrate: 6000, tolerance: 0.002, dpi: 200, origin_x: null, origin_y: -5 });
  const bad = parseFieldInputs({ tool_on: '', tool_off: '', feedrate: 'fast', tolerance: '0', dpi: '', origin_x: 'x', origin_y: '' });
  assert.deepEqual(bad.errors.map((e) => e.field), ['feedrate', 'tolerance', 'dpi', 'origin_x']);
});

test('parseCliSettingsJson: 読めない JSON や別の形式は理由つきで拒む', () => {
  assert.throws(() => parseCliSettingsJson('{'), /JSON として解釈できません/);
  assert.throws(() => parseCliSettingsJson('{"version":"V4"}'), /version "V5"/);
  const circular = structuredClone(fixture);
  circular.machine.supported_functionality.circular_interpolation = true;
  assert.throws(() => parseCliSettingsJson(JSON.stringify(circular)), /circular_interpolation/);
  const negative = structuredClone(fixture);
  negative.conversion.feedrate = -1;
  assert.throws(() => parseCliSettingsJson(JSON.stringify(negative)), /feedrate/);
});

test('findOptionErrors: snippet_parser が読めない Tool On / Off を、欄の名前つきで返す', () => {
  const options = optionsFromCliSettings(fixture);
  assert.deepEqual(converter.findOptionErrors(options), []);
  const on = converter.findOptionErrors({ ...options, tool_on: 'G0 Z10 (x' });
  assert.equal(on.length, 1);
  assert.equal(on[0].field, 'tool_on');
  assert.equal(on[0].message, '1 行目の 10 文字目を解釈できません（想定していた値: closing parenthesis）');
  assert.equal(converter.findOptionErrors({ ...options, tool_off: '%' })[0].field, 'tool_off');
  assert.equal(converter.findOptionErrors({ ...options, feedrate: Number.NaN })[0].field, null);
});

test('describeSnippetError: 形の違う文はそのまま返す', () => {
  assert.equal(describeSnippetError('something else'), 'something else');
});
