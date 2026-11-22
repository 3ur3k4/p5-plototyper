// 乱数のシード。IndexedDB の config/seed に残す。

import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getConfig, setConfig } from '@shared/handle-store';
import { newSeed } from '@shared/protocol';

export const MAX_SEED = 0xffffffff;

export const useSeedStore = defineStore('seed', () => {
  const seed = ref(0);

  async function set(value: number): Promise<void> {
    seed.value = value >>> 0;
    await setConfig('seed', seed.value);
  }

  return {
    seed,
    set,
    reseed: () => set(newSeed()),
    restore: async () => set((await getConfig<number>('seed')) ?? newSeed()),
  };
});
