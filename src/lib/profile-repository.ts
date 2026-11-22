// プロファイルの一覧と、選んでいるプロファイルを IndexedDB の config に置く。
// 最初から入っているプロファイルは保存せず、毎回、前身の設定ファイルの文字列から作る（読み取り専用）。
// 状態は持たない（状態は Pinia のストアが持つ）。

import type { ConfigStore } from '@shared/handle-store';
import { BUILTIN_PROFILE_ID, BUILTIN_PROFILE_NAME, parseCliSettingsJson, type CliSettings } from '@converter/index';

const PROFILES_KEY = 'profiles';
const SELECTED_KEY = 'profileId';

export interface Profile {
  id: string;
  name: string;
  /** svg2gcode CLI の設定ファイル（version "V5"）そのもの */
  settings: CliSettings;
  builtin?: true;
}

/** 最初から入っているプロファイル */
export const builtinProfile = (builtinSettingsJson: string): Profile => ({
  id: BUILTIN_PROFILE_ID,
  name: BUILTIN_PROFILE_NAME,
  settings: parseCliSettingsJson(builtinSettingsJson),
  builtin: true,
});

/** 保存してあるプロファイルと、選んでいたプロファイルを読む。壊れたものは捨てる */
export async function loadProfiles(config: ConfigStore, builtin: Profile): Promise<{ profiles: Profile[]; selectedId: string }> {
  const saved = (await config.getConfig<Profile[]>(PROFILES_KEY)) ?? [];
  const profiles = [builtin, ...saved.filter((p) => p?.id && p.id !== builtin.id && p.settings)];
  const id = await config.getConfig<string>(SELECTED_KEY);
  return { profiles, selectedId: profiles.some((p) => p.id === id) ? (id as string) : builtin.id };
}

/** IndexedDB には素のデータだけを置く（画面側の Proxy などを持ち込まない） */
export function saveProfiles(config: ConfigStore, profiles: Profile[]): Promise<void> {
  return config.setConfig(PROFILES_KEY, JSON.parse(JSON.stringify(profiles.filter((p) => !p.builtin))));
}

export const saveSelectedId = (config: ConfigStore, id: string): Promise<void> => config.setConfig(SELECTED_KEY, id);

/** 他と重ならない名前（重なるときは「名前 (2)」のようにする） */
export function uniqueName(profiles: Profile[], name: string, exceptId: string | null = null): string {
  const taken = new Set(profiles.filter((p) => p.id !== exceptId).map((p) => p.name));
  if (!taken.has(name)) return name;
  for (let i = 2; ; i++) if (!taken.has(`${name} (${i})`)) return `${name} (${i})`;
}
