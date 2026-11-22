// 開発者向けの設定: Service Worker の読み方と、instance shim を使うかどうか。

import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getConfig, setConfig } from '@shared/handle-store';
import { DEFAULT_READ_MODE, isReadMode, type ReadMode } from '@shared/protocol';

export const useDevSettingsStore = defineStore('devSettings', () => {
  const readMode = ref<ReadMode>(DEFAULT_READ_MODE);
  const instanceShim = ref(true);

  return {
    readMode,
    instanceShim,
    async setReadMode(mode: ReadMode): Promise<void> {
      readMode.value = mode;
      await setConfig('readMode', mode);
    },
    async restore(): Promise<void> {
      const mode = await getConfig('readMode');
      readMode.value = isReadMode(mode) ? mode : DEFAULT_READ_MODE;
    },
  };
});
