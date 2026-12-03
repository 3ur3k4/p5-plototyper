// プロッタの設定（プロファイル）。保存は lib/profile-repository.ts、読み替えは converter/profile.ts に任せ、
// ここは一覧と選択、画面の下書き（draft）、保存の前の検証を受け持つ。

import { defineStore } from 'pinia';
import { computed, reactive, ref } from 'vue';
import builtinSettingsJson from '../../fixtures/svg2gcode_settings.json?raw';
import { getConfig, setConfig, type ConfigStore } from '@shared/handle-store';
import {
  PROFILE_FIELDS, fieldsFromCliSettings, fieldInputs, cliSettingsFromFields, parseFieldInputs, parseCliSettingsJson,
  cliSettingsJson, optionsFromCliSettings, type CliSettings, type ConvertOptions, type FieldError, type ProfileFieldKey,
} from '@converter/index';
import { builtinProfile, loadProfiles, saveProfiles, saveSelectedId, uniqueName, type Profile } from '@/lib/profile-repository';
import { saveFile, safeFileName } from '@/lib/download';
import { loadConverter } from '@/lib/converter';
import { useLogStore } from './log';

const config: ConfigStore = { getConfig, setConfig };

/** 画面の欄の下書き。errors は「欄の名前 → メッセージ」（'' は欄を特定できないもの） */
interface Draft {
  name: string;
  fields: Record<ProfileFieldKey, string>;
  errors: Partial<Record<ProfileFieldKey | '', string>>;
}

export const useProfilesStore = defineStore('profiles', () => {
  const builtin = builtinProfile(builtinSettingsJson);
  const profiles = ref<Profile[]>([builtin]);
  const selectedId = ref(builtin.id);
  const selected = computed(() => profiles.value.find((p) => p.id === selectedId.value) ?? builtin);
  const readOnly = computed(() => !!selected.value.builtin);

  const draft = reactive<Draft>({ name: '', fields: fieldInputs(fieldsFromCliSettings(builtin.settings)), errors: {} });
  const status = ref('');

  function resetDraft(): void {
    draft.name = selected.value.name;
    draft.fields = fieldInputs(fieldsFromCliSettings(selected.value.settings));
    draft.errors = {};
  }
  resetDraft();

  const persist = (): Promise<void> => saveProfiles(config, profiles.value);

  async function select(id: string): Promise<void> {
    if (!profiles.value.some((p) => p.id === id)) return;
    selectedId.value = id;
    await saveSelectedId(config, id);
    resetDraft();
    status.value = '';
  }

  async function add(name: string, settings: CliSettings): Promise<Profile> {
    const profile: Profile = { id: crypto.randomUUID(), name: uniqueName(profiles.value, name), settings };
    profiles.value.push(profile);
    await persist();
    await select(profile.id);
    return profile;
  }

  /** Tool On と Tool Off を 1 つずつ WASM に通す（数値の欄が間違っていても、両方の欄の問題を出すため） */
  async function snippetErrors(fields: { tool_on: string; tool_off: string }): Promise<FieldError[]> {
    const converter = await loadConverter();
    const base: ConvertOptions = { tool_on: '', tool_off: '', feedrate: 1, tolerance: 1, dpi: 1, origin: {} };
    return (['tool_on', 'tool_off'] as const).flatMap((key) => converter.findOptionErrors({ ...base, [key]: fields[key] }));
  }

  /** 下書きを確かめ、問題が無ければ CLI の設定を返す。問題があれば draft.errors に入れて null */
  async function validDraftSettings(): Promise<CliSettings | null> {
    const { fields, errors } = parseFieldInputs(draft.fields);
    errors.push(...(await snippetErrors(fields)));
    draft.errors = Object.fromEntries(errors.map((e) => [e.field ?? '', e.message]));
    if (!errors.length) return cliSettingsFromFields(fields);
    status.value = '読み取れない値があります。赤く表示された欄を修正してください';
    return null;
  }

  /** 例外を画面の状態の表示に出す */
  async function guarded(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (e) {
      status.value = (e as Error).message;
      useLogStore().error('profile error:', status.value);
    }
  }

  return {
    profiles,
    selectedId,
    selected,
    readOnly,
    draft,
    status,
    fields: PROFILE_FIELDS,
    /** 変換に使う options（保存されている値） */
    options: (): ConvertOptions => optionsFromCliSettings(selected.value.settings),

    async load(): Promise<void> {
      const loaded = await loadProfiles(config, builtin);
      profiles.value = loaded.profiles;
      selectedId.value = loaded.selectedId;
      resetDraft();
    },
    select,
    edit(key: ProfileFieldKey | 'name', value: string): void {
      if (key === 'name') draft.name = value;
      else draft.fields[key] = value;
      status.value = '未保存の変更があります';
    },
    save: () => guarded(async () => {
      if (readOnly.value) throw new Error('このプロファイルは変更できません。複製してから編集してください');
      const settings = await validDraftSettings();
      if (!settings) return;
      const profile = selected.value;
      profile.name = uniqueName(profiles.value, draft.name.trim() || profile.name, profile.id);
      profile.settings = settings;
      await persist();
      resetDraft();
      status.value = '保存しました';
      useLogStore().info('profile saved:', profile.name);
    }),
    /** 欄に出ている値で複製する（最初から入っているプロファイルも複製できる） */
    duplicate: () => guarded(async () => {
      const settings = await validDraftSettings();
      if (!settings) return;
      const profile = await add(`${draft.name.trim() || selected.value.name} のコピー`, settings);
      status.value = '複製しました。名前と値を変えて保存できます';
      useLogStore().info('profile duplicated:', profile.name);
    }),
    remove: () => guarded(async () => {
      const { id, name, builtin: isBuiltin } = selected.value;
      if (isBuiltin) throw new Error('このプロファイルは削除できません');
      profiles.value = profiles.value.filter((p) => p.id !== id);
      await persist();
      await select(builtin.id);
      status.value = `「${name}」を削除しました`;
      useLogStore().info('profile removed:', name);
    }),
    /** 保存されている値を、svg2gcode CLI の設定ファイルとして書き出す */
    exportJson(): void {
      const profile = selected.value;
      saveFile(cliSettingsJson(profile.settings), 'application/json', `${safeFileName(profile.name)}.json`);
      useLogStore().info('profile exported:', profile.name);
    },
    /** svg2gcode CLI の設定ファイルを読み、新しいプロファイルとして足す */
    importJson: (file: File) => guarded(async () => {
      let settings: CliSettings;
      try {
        settings = parseCliSettingsJson(await file.text());
        const errors = (await loadConverter()).findOptionErrors(optionsFromCliSettings(settings));
        if (errors.length) throw new Error(errors.map((e) => `${e.field ?? 'options'}: ${e.message}`).join(', '));
      } catch (e) {
        throw new Error(`「${file.name}」を読み込めません: ${(e as Error).message}`);
      }
      const profile = await add(file.name.replace(/\.json$/i, ''), settings);
      status.value = `「${file.name}」を読み込みました`;
      useLogStore().info('profile imported:', profile.name);
    }),
  };
});
