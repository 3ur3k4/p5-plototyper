// SVG の後処理の設定（枠で切る・点を直す・用紙に置く・余白）。処理そのものは converter/svg/ に任せ、ここは状態と保存だけを受け持つ。

import { defineStore } from 'pinia';
import { reactive } from 'vue';
import { getConfig, setConfig } from '@shared/handle-store';
import { DEFAULT_POSTPROCESS, normalizePostprocess, type PostprocessSettings } from '@converter/svg/postprocess';

const CONFIG_KEY = 'postprocess';

export const usePostprocessStore = defineStore('postprocess', () => {
  const settings = reactive<PostprocessSettings>({ ...DEFAULT_POSTPROCESS });

  return {
    settings,
    update(patch: Partial<PostprocessSettings>): Promise<void> {
      Object.assign(settings, normalizePostprocess({ ...settings, ...patch }));
      return setConfig(CONFIG_KEY, { ...settings });
    },
    async restore(): Promise<PostprocessSettings> {
      Object.assign(settings, normalizePostprocess(await getConfig(CONFIG_KEY)));
      return { ...settings };
    },
  };
});
