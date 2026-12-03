// プロッタの設定（プロファイル）と、svg2gcode CLI の設定ファイル（version "V5"）との読み替え。
// プロファイルの中身は CLI の設定ファイルそのものを持つので、書き出した JSON は CLI の --settings にそのまま渡せる。

import { optionsFromCliSettings, type CliSettings } from './settings';
import type { FieldError } from './types';

export const CLI_SETTINGS_VERSION = 'V5';

/** 最初から入っているプロファイル。値は前身の svg2gcode_settings.json から作る */
export const BUILTIN_PROFILE_ID = 'p5js-sketch-browser';
export const BUILTIN_PROFILE_NAME = 'p5js-sketch-browser と同じ';

/** 画面の欄の値 */
export interface ProfileFields {
  tool_on: string;
  tool_off: string;
  feedrate: number;
  tolerance: number;
  dpi: number;
  origin_x: number | null;
  origin_y: number | null;
}

export type ProfileFieldKey = keyof ProfileFields;

export interface ProfileFieldSpec {
  key: ProfileFieldKey;
  label: string;
  type: 'gcode' | 'number';
  /** 0 より大きくなければならない */
  positive?: boolean;
  /** 空にできる（指定しない） */
  optional?: boolean;
}

/** 画面で編集する欄 */
export const PROFILE_FIELDS: readonly ProfileFieldSpec[] = Object.freeze([
  { key: 'tool_on', label: 'Tool On', type: 'gcode' },
  { key: 'tool_off', label: 'Tool Off', type: 'gcode' },
  { key: 'feedrate', label: 'feedrate (mm/min)', type: 'number', positive: true },
  { key: 'tolerance', label: 'tolerance (mm)', type: 'number', positive: true },
  { key: 'dpi', label: 'dpi', type: 'number', positive: true },
  { key: 'origin_x', label: 'origin X (mm)', type: 'number', optional: true },
  { key: 'origin_y', label: 'origin Y (mm)', type: 'number', optional: true },
]);

/** CLI の設定 → 画面の欄の値。対応していない設定（円弧補間、begin / end）は optionsFromCliSettings が拒む */
export function fieldsFromCliSettings(settings: unknown): ProfileFields {
  const o = optionsFromCliSettings(settings);
  return {
    tool_on: o.tool_on,
    tool_off: o.tool_off,
    feedrate: o.feedrate,
    tolerance: o.tolerance,
    dpi: o.dpi,
    origin_x: o.origin.x ?? null,
    origin_y: o.origin.y ?? null,
  };
}

/** 画面の欄の値 → CLI の設定。CLI の --export と同じ形にする（空の Tool On / Off は null） */
export function cliSettingsFromFields(f: ProfileFields): CliSettings {
  return {
    conversion: {
      tolerance: f.tolerance,
      feedrate: f.feedrate,
      dpi: f.dpi,
      origin: [f.origin_x ?? null, f.origin_y ?? null],
    },
    machine: {
      supported_functionality: { circular_interpolation: false },
      tool_on_sequence: f.tool_on === '' ? null : f.tool_on,
      tool_off_sequence: f.tool_off === '' ? null : f.tool_off,
      begin_sequence: null,
      end_sequence: null,
    },
    postprocess: { checksums: false, line_numbers: false, newline_before_comment: false },
    version: CLI_SETTINGS_VERSION,
  };
}

/**
 * 画面の入力（文字列）を欄の値にする。数値として読めない欄はエラーにする。
 * Tool On / Off の中身は WASM でしか確かめられないので、ここでは見ない（converter/validate.ts）。
 */
export function parseFieldInputs(raw: Partial<Record<ProfileFieldKey, string>>): { fields: ProfileFields; errors: FieldError[] } {
  const fields: Record<string, string | number | null> = {};
  const errors: FieldError[] = [];
  for (const { key, type, positive, optional } of PROFILE_FIELDS) {
    const text = String(raw[key] ?? '');
    if (type === 'gcode') {
      fields[key] = text;
      continue;
    }
    if (text.trim() === '' && optional) {
      fields[key] = null;
      continue;
    }
    const value = Number(text);
    if (text.trim() === '' || !Number.isFinite(value)) errors.push({ field: key, message: '数値を入れてください' });
    else if (positive && !(value > 0)) errors.push({ field: key, message: '0 より大きい数値を入れてください' });
    fields[key] = value;
  }
  return { fields: fields as unknown as ProfileFields, errors };
}

/** 欄の値を、画面の入力（文字列）に戻す（null は空） */
export const fieldInputs = (f: ProfileFields): Record<ProfileFieldKey, string> =>
  Object.fromEntries(PROFILE_FIELDS.map(({ key }) => [key, f[key] === null ? '' : String(f[key])])) as Record<ProfileFieldKey, string>;

/** JSON の文字列を CLI の設定として読む。形が違うときは、理由を書いた Error を投げる */
export function parseCliSettingsJson(text: string): CliSettings {
  let settings: unknown;
  try {
    settings = JSON.parse(text);
  } catch (e) {
    throw new Error(`JSON として解釈できません: ${(e as Error).message}`);
  }
  if ((settings as { version?: unknown } | null)?.version !== CLI_SETTINGS_VERSION) {
    throw new Error(`svg2gcode の設定ファイル（version "${CLI_SETTINGS_VERSION}"）ではありません`);
  }
  const fields = fieldsFromCliSettings(settings);
  const { errors } = parseFieldInputs(fieldInputs(fields));
  if (errors.length) throw new Error(errors.map((e) => `${e.field}: ${e.message}`).join(', '));
  return cliSettingsFromFields(fields);
}

/** 書き出す JSON の文字列（CLI の --export と同じく 2 字下げ） */
export const cliSettingsJson = (settings: CliSettings): string => `${JSON.stringify(settings, null, 2)}\n`;
