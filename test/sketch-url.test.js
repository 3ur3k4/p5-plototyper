// スケッチの URL の組み立て（前身と同じ形に、乱数のシードを足したもの）

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sketchUrl } from '../app/sketch-frame.js';
import { SEED_PARAM, newSeed } from '../shared/protocol.js';

test('sketchUrl: 前身の 3 つのパラメータとシードを付け、名前をエンコードする', () => {
  const url = sketchUrl('arrow_L copy', { width: 1654, height: 2339, layoutOrientation: 'portrait', seed: 12345 });
  assert.equal(url, `./sketches/arrow_L%20copy/main.html?width=1654&height=2339&layoutOrientation=portrait&${SEED_PARAM}=12345`);
});

test('sketchUrl: シードが無ければ付けない', () => {
  const url = sketchUrl('a', { width: 1, height: 2, layoutOrientation: 'landscape' });
  assert.equal(url, './sketches/a/main.html?width=1&height=2&layoutOrientation=landscape');
});

test('newSeed: 32 bit の符号なし整数を返す', () => {
  for (let i = 0; i < 100; i++) {
    const s = newSeed();
    assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xffffffff);
  }
});
