// プロファイルの一覧と、選んでいるプロファイルを IndexedDB の config に置く。
// 最初から入っているプロファイルは保存せず、毎回 fixtures の設定ファイルから作る（読み取り専用）。

import { BUILTIN_PROFILE_ID, BUILTIN_PROFILE_NAME, parseCliSettingsJson } from '../converter/profile.js';

const PROFILES_KEY = 'profiles';
const SELECTED_KEY = 'profileId';
const BUILTIN_SETTINGS_URL = './fixtures/svg2gcode_settings.json';

/**
 * @typedef {{ id: string, name: string, settings: object, builtin?: true }} Profile
 *   settings は svg2gcode CLI の設定ファイル（version "V5"）そのもの
 */

export class ProfileStore {
  /** @param {{ getConfig: Function, setConfig: Function }} config */
  constructor(config) {
    this.config = config;
    /** @type {Profile[]} */
    this.profiles = [];
    this.selectedId = BUILTIN_PROFILE_ID;
  }

  async load() {
    const text = await (await fetch(BUILTIN_SETTINGS_URL)).text();
    const builtin = { id: BUILTIN_PROFILE_ID, name: BUILTIN_PROFILE_NAME, settings: parseCliSettingsJson(text), builtin: true };
    const saved = (await this.config.getConfig(PROFILES_KEY)) ?? [];
    this.profiles = [builtin, ...saved.filter((p) => p?.id && p.id !== BUILTIN_PROFILE_ID)];
    const id = await this.config.getConfig(SELECTED_KEY);
    this.selectedId = this.get(id) ? id : BUILTIN_PROFILE_ID;
    return this;
  }

  get(id) {
    return this.profiles.find((p) => p.id === id) ?? null;
  }

  selected() {
    return this.get(this.selectedId) ?? this.profiles[0];
  }

  async select(id) {
    if (!this.get(id)) return;
    this.selectedId = id;
    await this.config.setConfig(SELECTED_KEY, id);
  }

  /** 他と重ならない名前（重なるときは「名前 (2)」のようにする） */
  uniqueName(name, exceptId = null) {
    const taken = new Set(this.profiles.filter((p) => p.id !== exceptId).map((p) => p.name));
    if (!taken.has(name)) return name;
    for (let i = 2; ; i++) if (!taken.has(`${name} (${i})`)) return `${name} (${i})`;
  }

  /** 新しいプロファイルを足して選ぶ */
  async add(name, settings) {
    const profile = { id: crypto.randomUUID(), name: this.uniqueName(name), settings };
    this.profiles.push(profile);
    await this.#persist();
    await this.select(profile.id);
    return profile;
  }

  /** 名前と中身を置き換える。最初から入っているプロファイルは変えられない */
  async update(id, { name, settings }) {
    const profile = this.get(id);
    if (!profile || profile.builtin) throw new Error('このプロファイルは変更できません。複製してから編集してください');
    profile.name = this.uniqueName(name.trim() || profile.name, id);
    profile.settings = settings;
    await this.#persist();
    return profile;
  }

  async remove(id) {
    const profile = this.get(id);
    if (!profile || profile.builtin) throw new Error('このプロファイルは削除できません');
    this.profiles = this.profiles.filter((p) => p.id !== id);
    await this.#persist();
    if (this.selectedId === id) await this.select(BUILTIN_PROFILE_ID);
  }

  #persist() {
    return this.config.setConfig(PROFILES_KEY, this.profiles.filter((p) => !p.builtin));
  }
}
