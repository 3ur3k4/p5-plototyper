// 用紙・DPI・向きの計算が前身と同じになることを確かめる。
// fixtures/paper-sizes.json は、前身の renderer.js の updatePixelSize を偽の DOM で動かして作った表。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PAPER_SIZES, CUSTOM_PAPER, DEFAULT_PAGE, canvasSize, needsRotation, fitScale, normalizePage, paperLabel,
} from '../shared/paper';

const table = JSON.parse(readFileSync(new URL('../fixtures/paper-sizes.json', import.meta.url), 'utf8'));

test('A4・200 dpi・portrait → 1654 × 2339', () => {
  assert.deepEqual(canvasSize({ paper: 'A4', dpi: 200, layoutOrientation: 'portrait' }), { width: 1654, height: 2339 });
  assert.deepEqual(canvasSize({ paper: 'A4', dpi: 200, layoutOrientation: 'landscape' }), { width: 2339, height: 1654 });
});

test('前身の表（用紙 15 種 × 6 つの DPI × 2 つの向き）と全部一致する', () => {
  assert.equal(table.rows.length, Object.keys(PAPER_SIZES).length * 6 * 2);
  for (const [paper, dpi, layoutOrientation, width, height] of table.rows) {
    assert.deepEqual(canvasSize({ paper, dpi, layoutOrientation }), { width, height }, `${paper} ${dpi} ${layoutOrientation}`);
  }
});

test('カスタム・不明な用紙・正でない DPI では計算しない', () => {
  assert.equal(canvasSize({ paper: CUSTOM_PAPER, dpi: 200, layoutOrientation: 'portrait' }), null);
  assert.equal(canvasSize({ paper: 'Letter', dpi: 200, layoutOrientation: 'portrait' }), null);
  assert.equal(canvasSize({ paper: 'A4', dpi: 0, layoutOrientation: 'portrait' }), null);
});

test('用紙の向きとキャンバスの縦横が食い違うときだけ回す', () => {
  assert.equal(needsRotation('portrait', 1654, 2339), false);
  assert.equal(needsRotation('portrait', 2339, 1654), true);
  assert.equal(needsRotation('landscape', 2339, 1654), false);
  assert.equal(needsRotation('landscape', 1654, 2339), true);
  assert.equal(needsRotation('portrait', 800, 800), false);
  assert.equal(needsRotation('landscape', 800, 800), false);
});

test('fitScale: 回すときは縦横を入れ替えて収める', () => {
  assert.equal(fitScale({ width: 1000, height: 2000, viewWidth: 500, viewHeight: 500, rotate: false }), 0.25);
  assert.equal(fitScale({ width: 2000, height: 1000, viewWidth: 500, viewHeight: 1000, rotate: true }), 0.5);
  assert.equal(fitScale({ width: 0, height: 1000, viewWidth: 500, viewHeight: 500, rotate: false }), null);
});

test('既定値は前身と同じで、壊れた保存値は既定値に戻す', () => {
  assert.deepEqual(DEFAULT_PAGE, { paper: 'A4', dpi: 200, paperOrientation: 'portrait', layoutOrientation: 'portrait', width: 1654, height: 2339 });
  assert.deepEqual(normalizePage(undefined), DEFAULT_PAGE);
  // 用紙が不明なら A4 に戻り、px は A4・200 dpi・横から計算し直す
  assert.deepEqual(
    normalizePage({ paper: 'Letter', dpi: -1, paperOrientation: 'up', layoutOrientation: 'landscape', width: 800, height: 1.5 }),
    { ...DEFAULT_PAGE, layoutOrientation: 'landscape', width: 2339, height: 1654 },
  );
  // カスタムなら、保存してあった px をそのまま使う（壊れた値だけ既定値に戻す）
  assert.deepEqual(normalizePage({ paper: CUSTOM_PAPER, width: 800, height: 0 }), { ...DEFAULT_PAGE, paper: CUSTOM_PAPER, width: 800, height: 2339 });
});

test('選択肢の表示は前身と同じ', () => {
  assert.equal(paperLabel('A4'), 'A4 (210x297mm)');
  assert.equal(paperLabel('postcard'), 'postcard (100x148mm)');
});
