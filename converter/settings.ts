// svg2gcode CLI の設定ファイル（svg2gcode_settings.json, version "V5"）を
// WASM の convert() に渡す options に読み替える。値は変えない。

import type { ConvertOptions } from './types';

/** svg2gcode CLI の設定ファイル（version "V5"）の形。CLI の --export と同じ */
export interface CliSettings {
  conversion: {
    tolerance: number;
    feedrate: number;
    dpi: number;
    origin: [number | null, number | null];
  };
  machine: {
    supported_functionality: { circular_interpolation: boolean };
    tool_on_sequence: string | null;
    tool_off_sequence: string | null;
    begin_sequence: string | null;
    end_sequence: string | null;
  };
  postprocess: { checksums: boolean; line_numbers: boolean; newline_before_comment: boolean };
  version: string;
}

/** settings は JSON.parse したもの（形は確かめていないので、足りない値は undefined のまま渡す） */
export function optionsFromCliSettings(settings: unknown): ConvertOptions {
  const s = settings as Partial<CliSettings> | null | undefined;
  const c: Partial<CliSettings['conversion']> = s?.conversion ?? {};
  const m: Partial<CliSettings['machine']> = s?.machine ?? {};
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
    feedrate: c.feedrate as number,
    tolerance: c.tolerance as number,
    dpi: c.dpi as number,
    origin: { x: ox ?? undefined, y: oy ?? undefined },
  };
}
