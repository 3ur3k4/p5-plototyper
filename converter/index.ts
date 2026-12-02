// ブラウザと Node の両方で使う入口。WASM の初期化を 1 回だけ走らせる。

import init, * as wasm from './wasm/svg2gcode_wasm.js';
import type { InitInput } from './wasm/svg2gcode_wasm.js';
import { svgToGcode, type PostProcess } from './convert';
import { findOptionErrors } from './validate';
import type { ConvertOptions, FieldError } from './types';

export { svgToGcode } from './convert';
export { roundGcode, roundNumber } from './format';
export { optionsFromCliSettings, type CliSettings } from './settings';
export * from './profile';
export * from './types';
export { describeSnippetError } from './validate';
export * from './svg/postprocess';
export type { PaperMm, Placement } from './svg/place';

export interface Converter {
  /** X / Y / Z / F の値を小数 4 桁に丸めた G-code */
  convert: (svg: string, options: ConvertOptions, post?: PostProcess) => string;
  /** 丸める前の G-code */
  convertRaw: (svg: string, options: ConvertOptions) => string;
  /** options で小さな SVG を変換してみて、問題を返す */
  findOptionErrors: (options: ConvertOptions) => FieldError[];
}

let ready: Promise<Converter> | null = null;

/**
 * WASM を初期化して、変換関数を持つオブジェクトを返す。
 * @param input 省略時は隣の .wasm を fetch する。Node では bytes を渡す
 */
export function loadConverter(input?: InitInput): Promise<Converter> {
  ready ??= init(input === undefined ? undefined : { module_or_path: input }).then(() => ({
    convert: (svg, options, post) => svgToGcode(wasm, svg, options, post),
    convertRaw: (svg, options) => wasm.convert(svg, options),
    findOptionErrors: (options) => findOptionErrors(wasm, options),
  }));
  return ready;
}
