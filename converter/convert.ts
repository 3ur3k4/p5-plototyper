// 変換: SVG 文字列 → G-code 文字列。純関数で、WASM のモジュールは引数で受ける。

import { roundGcode } from './format';
import type { ConvertOptions, WasmConvert } from './types';

export interface PostProcess {
  /** 丸める桁数（既定 4）。false で丸めない */
  round?: number | false;
}

export function svgToGcode(wasm: WasmConvert, svg: string, options: ConvertOptions, { round = 4 }: PostProcess = {}): string {
  const raw = wasm.convert(svg, options);
  return round === false ? raw : roundGcode(raw, round);
}
