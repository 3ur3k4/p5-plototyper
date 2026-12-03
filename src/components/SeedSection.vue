<!-- 乱数のシード。変えるとスケッチを読み込み直す -->
<script setup lang="ts">
import { Dices } from '@lucide/vue';
import form from '@/styles/form.module.css';
import IconButton from './ui/IconButton.vue';
import { MAX_SEED, useSeedStore } from '@/stores/seed';
import { useSketchStore } from '@/stores/sketch';

const seedStore = useSeedStore();
const sketch = useSketchStore();

async function onChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const text = input.value.trim();
  if (!/^\d+$/.test(text) || Number(text) > MAX_SEED) {
    input.value = String(seedStore.seed);
    return;
  }
  await seedStore.set(Number(text));
  await sketch.reload();
}

async function onReseed(): Promise<void> {
  await seedStore.reseed();
  await sketch.reload();
}
</script>

<template>
  <section :class="form.section">
    <h2 :class="form.sectionTitle">Seed</h2>
    <div :class="$style.row">
      <input :class="form.input" :value="seedStore.seed" inputmode="numeric" aria-label="乱数のシード" spellcheck="false" @change="onChange" />
      <IconButton :icon="Dices" label="シードをランダムに変更" small @click="onReseed" />
    </div>
  </section>
</template>

<style module>
.row {
  display: flex;
  gap: var(--space-1);
  align-items: center;
}
</style>
