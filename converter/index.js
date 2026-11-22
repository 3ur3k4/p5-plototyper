// ブラウザと Node の両方で使う入口。WASM の初期化を 1 回だけ走らせる。

import init, * as wasm from './wasm/svg2gcode_wasm.js';
import { svgToGcode } from './convert.js';
import { findOptionErrors } from './validate.js';

export { svgToGcode } from './convert.js';
export { roundGcode, roundNumber } from './format.js';
export { optionsFromCliSettings } from './settings.js';
export * from './profile.js';
export { describeSnippetError } from './validate.js';

let ready = null;

/**
 * WASM を初期化して、変換関数を持つオブジェクトを返す。
 * @param {Parameters<typeof init>[0]} [input] 省略時は隣の .wasm を fetch する。Node では bytes を渡す
 */
export function loadConverter(input) {
  ready ??= init(input === undefined ? undefined : { module_or_path: input }).then(() => ({
    convert: (svg, options, post) => svgToGcode(wasm, svg, options, post),
    convertRaw: (svg, options) => wasm.convert(svg, options),
    findOptionErrors: (options) => findOptionErrors(wasm, options),
  }));
  return ready;
}
