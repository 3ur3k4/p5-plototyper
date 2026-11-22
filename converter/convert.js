// 変換: SVG 文字列 → G-code 文字列。純関数で、WASM のモジュールは引数で受ける。

import { roundGcode } from './format.js';

/**
 * @param {{convert: (svg: string, options: object) => string}} wasm 初期化済みの WASM モジュール
 * @param {string} svg
 * @param {object} options tool_on / tool_off / feedrate / tolerance / dpi / origin {x, y}
 * @param {{round?: number | false}} [post] round: 丸める桁数（既定 4）。false で丸めない
 * @returns {string}
 */
export function svgToGcode(wasm, svg, options, { round = 4 } = {}) {
  const raw = wasm.convert(svg, options);
  return round === false ? raw : roundGcode(raw, round);
}
