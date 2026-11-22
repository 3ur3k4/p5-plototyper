// 変換器の型。WASM の convert() に渡す options と、WASM を差し替えられるようにするための最小の形。

/** WASM の convert() に渡す options（wasm/svg2gcode/src/lib.rs の Options と同じ名前） */
export interface ConvertOptions {
  tool_on: string;
  tool_off: string;
  feedrate: number;
  tolerance: number;
  dpi: number;
  /** 指定しない軸は undefined（原点に合わせて動かさない） */
  origin: { x?: number; y?: number };
}

/** 変換に使う WASM の関数だけ（インターフェース分離） */
export interface WasmConvert {
  convert: (svg: string, options: ConvertOptions) => string;
}

/** 問題のある欄（field が null のときは、どの欄か特定できない） */
export interface FieldError {
  field: string | null;
  message: string;
}
