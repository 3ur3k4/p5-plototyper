// 用紙サイズ・DPI・用紙の向き・レイアウトの向き・width / height の入力欄。
// 計算は shared/paper.js に任せ、ここは画面との受け渡しと保存だけを受け持つ。

import { PAPER_SIZES, CUSTOM_PAPER, canvasSize, normalizePage, paperLabel } from '../shared/paper.js';

const CONFIG_KEY = 'page';

const radioValue = (form, name) => form.querySelector(`input[name="${name}"]:checked`)?.value;
const setRadio = (form, name, value) => {
  const input = form.querySelector(`input[name="${name}"][value="${value}"]`);
  if (input) input.checked = true;
};

export class PageForm {
  /**
   * @param {HTMLElement} form 入力欄を囲む要素。中の要素は name で探す
   * @param {{ getConfig: (key: string) => Promise<any>, setConfig: (key: string, value: any) => Promise<void> }} store
   * @param {{ onOrientation?: () => void, onSize?: () => void }} [handlers]
   *   onOrientation: 用紙の向きが変わった（表示の回転だけが変わる）
   *   onSize: width / height が変わった（スケッチを読み込み直すと反映される）
   */
  constructor(form, store, { onOrientation, onSize } = {}) {
    this.form = form;
    this.store = store;
    this.el = {
      paper: form.querySelector('[name="paper"]'),
      dpi: form.querySelector('[name="dpi"]'),
      width: form.querySelector('[name="width"]'),
      height: form.querySelector('[name="height"]'),
    };
    this.el.paper.append(
      new Option('カスタム', CUSTOM_PAPER),
      ...Object.keys(PAPER_SIZES).map((name) => new Option(paperLabel(name), name)),
    );
    const changed = (recompute, notify) => async () => {
      if (recompute) this.#applyPaper();
      await this.save();
      notify?.();
    };
    this.el.paper.addEventListener('change', changed(true, onSize));
    this.el.dpi.addEventListener('change', changed(true, onSize));
    form.querySelectorAll('input[name="layoutOrientation"]').forEach((r) => r.addEventListener('change', changed(true, onSize)));
    form.querySelectorAll('input[name="paperOrientation"]').forEach((r) => r.addEventListener('change', changed(false, onOrientation)));
    // 手で width / height を変えたら「カスタム」に戻す（前身と同じ）
    for (const input of [this.el.width, this.el.height]) {
      input.addEventListener('input', () => (this.el.paper.value = CUSTOM_PAPER));
      input.addEventListener('change', changed(false, onSize));
    }
  }

  /** 今の値 */
  value() {
    const int = (input) => Number.parseInt(input.value, 10);
    return {
      paper: this.el.paper.value,
      dpi: Number(this.el.dpi.value),
      paperOrientation: radioValue(this.form, 'paperOrientation'),
      layoutOrientation: radioValue(this.form, 'layoutOrientation'),
      width: int(this.el.width),
      height: int(this.el.height),
    };
  }

  /** 保存してあった値を画面に戻す。無ければ前身と同じ既定値 */
  async restore() {
    const page = normalizePage(await this.store.getConfig(CONFIG_KEY));
    this.el.paper.value = page.paper;
    this.el.dpi.value = String(page.dpi);
    setRadio(this.form, 'paperOrientation', page.paperOrientation);
    setRadio(this.form, 'layoutOrientation', page.layoutOrientation);
    if (page.width) this.el.width.value = String(page.width);
    if (page.height) this.el.height.value = String(page.height);
    this.#applyPaper();
    return this.value();
  }

  save() {
    return this.store.setConfig(CONFIG_KEY, this.value());
  }

  /** 用紙サイズが選ばれていれば、width / height を計算し直す。カスタムなら手で入れた値のまま */
  #applyPaper() {
    const size = canvasSize(this.value());
    if (!size) return;
    this.el.width.value = String(size.width);
    this.el.height.value = String(size.height);
  }
}
