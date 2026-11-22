// 用紙・DPI・向き・キャンバスの px。計算は shared/paper.ts に任せ、ここは状態と保存だけを受け持つ。

import { defineStore } from 'pinia';
import { reactive } from 'vue';
import { getConfig, setConfig } from '@shared/handle-store';
import { CUSTOM_PAPER, DEFAULT_PAGE, canvasSize, normalizePage, type Orientation, type PageSettings, type PaperChoice } from '@shared/paper';

const CONFIG_KEY = 'page';

export const usePageStore = defineStore('page', () => {
  const page = reactive<PageSettings>({ ...DEFAULT_PAGE });

  const save = (): Promise<void> => setConfig(CONFIG_KEY, { ...page });

  /** 値を変えて保存する。recompute なら、用紙サイズが選ばれているときに px を計算し直す */
  function update(patch: Partial<PageSettings>, { recompute = true } = {}): Promise<void> {
    Object.assign(page, patch);
    if (recompute) Object.assign(page, canvasSize(page) ?? {});
    return save();
  }

  return {
    page,
    setPaper: (paper: PaperChoice) => update({ paper }),
    setDpi: (dpi: number) => (dpi > 0 ? update({ dpi }) : Promise.resolve()),
    setLayoutOrientation: (layoutOrientation: Orientation) => update({ layoutOrientation }),
    /** 用紙の向きは表示の回転だけに使う */
    setPaperOrientation: (paperOrientation: Orientation) => update({ paperOrientation }, { recompute: false }),
    /** 手で px を変えたら「カスタム」に戻す（前身と同じ） */
    setSize: (size: Partial<Pick<PageSettings, 'width' | 'height'>>) => update({ ...size, paper: CUSTOM_PAPER }, { recompute: false }),
    async restore(): Promise<PageSettings> {
      Object.assign(page, normalizePage(await getConfig(CONFIG_KEY)));
      return { ...page };
    },
  };
});
