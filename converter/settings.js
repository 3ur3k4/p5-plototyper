// svg2gcode CLI の設定ファイル（svg2gcode_settings.json, version "V5"）を
// WASM の convert() に渡す options に読み替える。値は変えない。

/**
 * @param {object} settings svg2gcode_settings.json を JSON.parse したもの
 * @returns {{tool_on: string, tool_off: string, feedrate: number, tolerance: number, dpi: number, origin: {x?: number, y?: number}}}
 */
export function optionsFromCliSettings(settings) {
  const c = settings?.conversion ?? {};
  const m = settings?.machine ?? {};
  if (m.supported_functionality?.circular_interpolation) {
    throw new Error('settings: circular_interpolation is not supported');
  }
  if (m.begin_sequence || m.end_sequence) {
    throw new Error('settings: begin_sequence / end_sequence are not supported');
  }
  const [ox, oy] = Array.isArray(c.origin) ? c.origin : [];
  return {
    tool_on: m.tool_on_sequence ?? '',
    tool_off: m.tool_off_sequence ?? '',
    feedrate: c.feedrate,
    tolerance: c.tolerance,
    dpi: c.dpi,
    origin: { x: ox ?? undefined, y: oy ?? undefined },
  };
}
