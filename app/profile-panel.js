// プロッタの設定（プロファイル）の欄: 選ぶ・編集する・複製する・削除する・JSON で書き出す / 読み込む。
// 値の読み替えは converter/profile.js、保存は ProfileStore、Tool On / Off の検証は外から受け取った関数に任せる。

import {
  PROFILE_FIELDS, fieldsFromCliSettings, cliSettingsFromFields, parseFieldInputs, parseCliSettingsJson, cliSettingsJson,
} from '../converter/profile.js';
import { optionsFromCliSettings } from '../converter/settings.js';

const DELETE_CONFIRM_MS = 3000;

/** ファイル名に使えない文字を置き換える */
const safeFileName = (name) => name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'profile';

/** 欄を PROFILE_FIELDS から作る。Tool On / Off は複数行を書けるようにする */
function buildFields(container) {
  for (const { key, label, type, optional } of PROFILE_FIELDS) {
    const input = type === 'gcode'
      ? Object.assign(document.createElement('textarea'), { rows: 2 })
      : Object.assign(document.createElement('input'), { type: 'text', inputMode: 'decimal' });
    input.name = key;
    input.spellcheck = false;
    if (optional) input.placeholder = '空なら指定しない';
    const row = document.createElement('label');
    row.className = 'field';
    const error = Object.assign(document.createElement('small'), { className: 'error', hidden: true });
    error.dataset.errorFor = key;
    row.append(label, input, error);
    container.append(row);
  }
}

function saveFile(text, type, filename) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export class ProfilePanel {
  /**
   * @param {HTMLElement} root 欄を囲む要素
   * @param {import('./profile-store.js').ProfileStore} store
   * @param {{ findOptionErrors: (options: object) => Promise<{field: string | null, message: string}[]>,
   *           log?: (...args: any[]) => void }} deps
   */
  constructor(root, store, { findOptionErrors, log = () => {} }) {
    this.root = root;
    this.store = store;
    this.findOptionErrors = findOptionErrors;
    this.log = log;
    buildFields(root.querySelector('[data-fields]'));
    const q = (name) => root.querySelector(`[name="${name}"]`);
    this.el = {
      select: q('profile'),
      name: q('name'),
      fields: Object.fromEntries(PROFILE_FIELDS.map(({ key }) => [key, q(key)])),
      status: root.querySelector('[data-status]'),
      note: root.querySelector('[data-builtin-note]'),
      importFile: q('importFile'),
    };
    const button = (action) => root.querySelector(`[data-action="${action}"]`);
    this.el.remove = button('remove');
    this.el.save = button('save');

    this.el.select.addEventListener('change', async () => {
      await store.select(this.el.select.value);
      this.render();
    });
    button('save').addEventListener('click', () => this.#run(() => this.save()));
    button('duplicate').addEventListener('click', () => this.#run(() => this.duplicate()));
    button('export').addEventListener('click', () => this.#run(() => this.exportJson()));
    button('import').addEventListener('click', () => this.el.importFile.click());
    this.el.importFile.addEventListener('change', () => this.#run(() => this.importJson()));
    this.el.remove.addEventListener('click', () => this.#run(() => this.remove()));
    root.addEventListener('input', (e) => {
      if (e.target !== this.el.importFile && e.target !== this.el.select) this.#status('未保存の変更があります');
    });
  }

  /** 選んでいるプロファイルを欄に出す */
  render() {
    const { select, name, fields, note, remove, save } = this.el;
    select.replaceChildren(...this.store.profiles.map((p) => new Option(p.name, p.id)));
    const profile = this.store.selected();
    select.value = profile.id;
    name.value = profile.name;
    const values = fieldsFromCliSettings(profile.settings);
    for (const [key, input] of Object.entries(fields)) input.value = values[key] ?? '';
    const readOnly = !!profile.builtin;
    for (const input of [name, ...Object.values(fields)]) input.readOnly = readOnly;
    note.hidden = !readOnly;
    remove.disabled = readOnly;
    save.disabled = readOnly;
    this.#disarmRemove();
    this.#showErrors([]);
    this.#status('');
  }

  /** 変換に使う options（保存されている値） */
  options() {
    return optionsFromCliSettings(this.store.selected().settings);
  }

  async save() {
    const settings = await this.#readValidSettings();
    if (!settings) return;
    const profile = await this.store.update(this.store.selectedId, { name: this.el.name.value, settings });
    this.render();
    this.#status('保存しました');
    this.log('profile saved:', profile.name);
  }

  /** 欄に出ている値で複製する（最初から入っているプロファイルも複製できる） */
  async duplicate() {
    const settings = await this.#readValidSettings();
    if (!settings) return;
    const profile = await this.store.add(`${this.el.name.value.trim() || this.store.selected().name} のコピー`, settings);
    this.render();
    this.#status('複製しました。名前と値を変えて保存できます');
    this.log('profile duplicated:', profile.name);
  }

  /** 1 回目の押下で確認の表示に変え、時間内にもう 1 回押されたら削除する（ブラウザのダイアログは使わない） */
  async remove() {
    if (!this.armedUntil || Date.now() > this.armedUntil) {
      this.armedUntil = Date.now() + DELETE_CONFIRM_MS;
      this.el.remove.textContent = 'もう一度押すと削除';
      clearTimeout(this.disarmTimer);
      this.disarmTimer = setTimeout(() => this.#disarmRemove(), DELETE_CONFIRM_MS);
      return;
    }
    const { name } = this.store.selected();
    await this.store.remove(this.store.selectedId);
    this.render();
    this.#status(`「${name}」を削除しました`);
    this.log('profile removed:', name);
  }

  /** 保存されている値を、svg2gcode CLI の設定ファイルとして書き出す */
  exportJson() {
    const profile = this.store.selected();
    saveFile(cliSettingsJson(profile.settings), 'application/json', `${safeFileName(profile.name)}.json`);
    this.log('profile exported:', profile.name);
  }

  /** svg2gcode CLI の設定ファイルを読み、新しいプロファイルとして足す */
  async importJson() {
    const file = this.el.importFile.files?.[0];
    this.el.importFile.value = '';
    if (!file) return;
    let settings;
    try {
      settings = parseCliSettingsJson(await file.text());
      const errors = await this.findOptionErrors(optionsFromCliSettings(settings));
      if (errors.length) throw new Error(errors.map((e) => `${e.field ?? 'options'}: ${e.message}`).join(', '));
    } catch (e) {
      throw new Error(`「${file.name}」を読み込めません: ${e.message}`);
    }
    const profile = await this.store.add(file.name.replace(/\.json$/i, ''), settings);
    this.render();
    this.#status(`「${file.name}」を読み込みました`);
    this.log('profile imported:', profile.name);
  }

  /** 欄の値を読み、数値と Tool On / Off を確かめる。問題があれば欄の横に出して null を返す */
  async #readValidSettings() {
    const raw = Object.fromEntries(Object.entries(this.el.fields).map(([k, input]) => [k, input.value]));
    const { fields, errors } = parseFieldInputs(raw);
    errors.push(...(await this.#snippetErrors(fields)));
    if (!errors.length) {
      this.#showErrors([]);
      return cliSettingsFromFields(fields);
    }
    this.#showErrors(errors);
    this.#status('読めない値があります。赤く表示した欄を直してください');
    return null;
  }

  /** Tool On と Tool Off を 1 つずつ WASM に通す（数値の欄が間違っていても、両方の欄の問題を出すため） */
  async #snippetErrors(fields) {
    const base = optionsFromCliSettings(cliSettingsFromFields({
      tool_on: '', tool_off: '', feedrate: 1, tolerance: 1, dpi: 1, origin_x: null, origin_y: null,
    }));
    const errors = [];
    for (const key of ['tool_on', 'tool_off']) {
      errors.push(...(await this.findOptionErrors({ ...base, [key]: fields[key] })));
    }
    return errors;
  }

  #showErrors(errors) {
    for (const out of this.root.querySelectorAll('[data-error-for]')) {
      const found = errors.filter((e) => (e.field ?? '') === out.dataset.errorFor);
      out.textContent = found.map((e) => e.message).join(' / ');
      out.hidden = !found.length;
    }
    for (const [key, input] of Object.entries(this.el.fields)) {
      input.setAttribute('aria-invalid', String(errors.some((e) => e.field === key)));
    }
  }

  #disarmRemove() {
    this.armedUntil = 0;
    this.el.remove.textContent = '削除';
  }

  #status(text) {
    this.el.status.textContent = text;
  }

  async #run(action) {
    try {
      await action();
    } catch (e) {
      this.#status(e.message);
      this.log('profile error:', e.message);
    }
  }
}
