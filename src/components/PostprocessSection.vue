<!--
  SVG の後処理の設定（作品の枠で切る・点を直す・用紙に置く・余白）。
  変えると、取り出してある SVG に後処理をかけ直す（スケッチを読み込み直す必要はない）。
-->
<script setup lang="ts">
import { computed } from 'vue';
import form from '@/styles/form.module.css';
import ToggleSwitch from './ui/ToggleSwitch.vue';
import { movesOrigin, type PostprocessSettings } from '@converter/svg/postprocess';
import { paperMm } from '@shared/paper';
import { usePageStore } from '@/stores/page';
import { usePostprocessStore } from '@/stores/postprocess';
import { useProfilesStore } from '@/stores/profiles';
import { useSketchStore } from '@/stores/sketch';

const post = usePostprocessStore();
const pageStore = usePageStore();
const profiles = useProfilesStore();
const sketch = useSketchStore();

const steps: { key: 'clip' | 'points' | 'place'; label: string }[] = [
  { key: 'clip', label: 'キャンバス外の線を除去' },
  { key: 'points', label: 'point() を打点で描画' },
  { key: 'place', label: '用紙に配置' },
];

const set = (patch: Partial<PostprocessSettings>) => post.update(patch);

const paperText = computed(() => {
  const { width, height } = paperMm(pageStore.page);
  const fmt = (v: number) => Number(v.toFixed(1)).toString();
  return `${fmt(width)} × ${fmt(height)} mm`;
});

const originWarning = computed(() => post.settings.place && movesOrigin(profiles.options()));
const warnings = computed(() => sketch.processed?.warnings ?? []);

function onMargin(event: Event): void {
  const input = event.target as HTMLInputElement;
  const text = input.value.trim();
  const value = Number(text);
  if (text === '' || !Number.isFinite(value) || value < 0) input.value = String(post.settings.marginMm);
  else void set({ marginMm: value });
}
</script>

<template>
  <section :class="form.section">
    <h2 :class="form.sectionTitle">Post-process</h2>
    <div v-for="step in steps" :key="step.key" :class="form.toggleRow">
      <span :class="form.fieldLabel">{{ step.label }}</span>
      <ToggleSwitch :model-value="post.settings[step.key]" :label="step.label" @update:model-value="set({ [step.key]: $event })" />
    </div>
    <label :class="form.field">
      <span :class="form.fieldLabel">余白 (mm)</span>
      <input :class="form.input" :value="post.settings.marginMm" inputmode="decimal" :disabled="!post.settings.place" @change="onMargin" />
    </label>
    <p :class="form.note">
      <template v-if="post.settings.place">
        用紙（<span :class="$style.mono">{{ paperText }}</span>）の余白の内側に、縦横比を保って中央に配置します。用紙とキャンバスの向きが違うときは、90 度回転して配置します。
      </template>
      <template v-else>用紙には配置せず、キャンバスの px のまま書き出します。</template>
    </p>
    <p v-if="originWarning" :class="form.error">
      プロファイル「{{ profiles.selected.name }}」は origin に 0 以外の値を指定しているので、G-code 全体が用紙の位置からずれます。svg2gcode 0.3.4 は origin を 96 dpi の値として解釈するため、ずれる量は origin の mm そのままではなく、origin × 96 ÷ dpi mm になります。用紙の左下を原点にするには、origin X / Y を 0 にするか空にしてください。
    </p>
    <p v-for="w in warnings" :key="w" :class="form.error">{{ w }}</p>
  </section>
</template>

<style module>
.mono {
  font-family: var(--font-mono);
}
</style>
