// 用紙・DPI・向きの計算が前身と同じになることを確かめる。
// fixtures/paper-sizes.json は、前身の renderer.js の updatePixelSize を偽の DOM で動かして作った表。

import { test } from 'vitest';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PAPER_SIZES, CUSTOM_PAPER, DEFAULT_PAGE, canvasSize, needsRotation, fitScale, normalizePage, paperLabel, paperMm, customPaperFromMm, customPaperFromPx,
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
  assert.deepEqual(DEFAULT_PAGE, { paper: 'A4', dpi: 200, paperOrientation: 'portrait', layoutOrientation: 'portrait', width: 1654, height: 2339, customMm: [210, 297] });
  assert.deepEqual(normalizePage(undefined), DEFAULT_PAGE);
  // 用紙が不明なら A4 に戻り、px は A4・200 dpi・横から計算し直す
  assert.deepEqual(
    normalizePage({ paper: 'Letter', dpi: -1, paperOrientation: 'up', layoutOrientation: 'landscape', width: 800, height: 1.5 }),
    { ...DEFAULT_PAGE, layoutOrientation: 'landscape', width: 2339, height: 1654 },
  );
  // カスタムなら、保存してあった px をそのまま使う（壊れた値だけ既定値に戻す）
  const custom = normalizePage({ paper: CUSTOM_PAPER, width: 800, height: 0 });
  assert.deepEqual([custom.paper, custom.width, custom.height], [CUSTOM_PAPER, 800, 2339]);
});

test('選択肢の表示は前身と同じ', () => {
  assert.equal(paperLabel('A4'), 'A4 (210x297mm)');
  assert.equal(paperLabel('postcard'), 'postcard (100x148mm)');
});

test('用紙の大きさ（mm）は用紙の向きに合わせる。カスタムは customMm を使う', () => {
  assert.deepEqual(paperMm({ ...DEFAULT_PAGE }), { width: 210, height: 297 });
  assert.deepEqual(paperMm({ ...DEFAULT_PAGE, paperOrientation: 'landscape' }), { width: 297, height: 210 });
  assert.deepEqual(paperMm({ ...DEFAULT_PAGE, paper: CUSTOM_PAPER, customMm: [50, 100] }), { width: 50, height: 100 });
  assert.deepEqual(paperMm({ ...DEFAULT_PAGE, paper: CUSTOM_PAPER, customMm: [50, 100], paperOrientation: 'landscape' }), { width: 100, height: 50 });
});

test('カスタムの用紙は mm と DPI から px を決め、レイアウトの向きで縦横を決める', () => {
  const base = { paper: CUSTOM_PAPER, dpi: 254, customMm: [50, 100] as const };
  assert.deepEqual(canvasSize({ ...base, layoutOrientation: 'portrait' }), { width: 500, height: 1000 });
  assert.deepEqual(canvasSize({ ...base, layoutOrientation: 'landscape' }), { width: 1000, height: 500 });
});

test('用紙の mm を手で決めると、カスタムになり、用紙の向きが縦横に合う', () => {
  assert.deepEqual(customPaperFromMm({ ...DEFAULT_PAGE }, { width: 300 }), { paper: CUSTOM_PAPER, customMm: [297, 300], paperOrientation: 'landscape' });
  assert.deepEqual(customPaperFromMm({ ...DEFAULT_PAGE }, { width: 100, height: 150 }), { paper: CUSTOM_PAPER, customMm: [100, 150], paperOrientation: 'portrait' });
  // 正方形なら、いまの向きのまま
  assert.equal(customPaperFromMm({ ...DEFAULT_PAGE, paperOrientation: 'landscape' }, { width: 200, height: 200 }).paperOrientation, 'landscape');
});

test('px を手で決めると、その px が DPI で直した用紙になり、計算し直しても同じ px に戻る', () => {
  for (const [width, height, dpi] of [[800, 600, 200], [1234, 2345, 300], [1, 1, 72], [4999, 37, 96]] as const) {
    const page = { ...DEFAULT_PAGE, dpi, ...customPaperFromPx({ ...DEFAULT_PAGE, dpi }, { width, height }) };
    assert.equal(page.paper, CUSTOM_PAPER);
    assert.deepEqual(canvasSize(page), { width, height }, `${width} x ${height} @ ${dpi}`);
  }
});

test('用紙の mm を持たない古い保存値のカスタムは、px をそのまま保つ', () => {
  const page = normalizePage({ paper: CUSTOM_PAPER, dpi: 200, layoutOrientation: 'portrait', width: 1200, height: 800 });
  assert.deepEqual([page.width, page.height, page.layoutOrientation], [1200, 800, 'landscape']);
  assert.ok(Math.abs(page.customMm[0] - 101.6) < 1e-9 && Math.abs(page.customMm[1] - 152.4) < 1e-9);
});

test('保存されていた customMm は短辺・長辺に並べ直し、壊れた値は既定値に戻す', () => {
  assert.deepEqual(normalizePage({ paper: 'A4', customMm: [300, 100] }).customMm, [100, 300]);
  assert.deepEqual(normalizePage({ paper: 'A4', customMm: [0, 100] }).customMm, DEFAULT_PAGE.customMm);
});
