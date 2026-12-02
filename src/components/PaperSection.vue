<!--
  用紙・DPI・向き・キャンバスの px（前身の画面の機能）と、用紙の mm。
  サイズ・用紙の mm・DPI・レイアウトの向きを変えると px を計算し直す。用紙の mm か px を手で変えると「カスタム」になる。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { RectangleHorizontal, RectangleVertical, RotateCw } from '@lucide/vue';
import form from '@/styles/form.module.css';
import AppSelect from './ui/AppSelect.vue';
import SegmentedControl from './ui/SegmentedControl.vue';
import type { SegmentOption, SelectOption } from './ui/types';
import { CUSTOM_PAPER, PAPER_SIZES, paperLabel, paperMm, type Orientation, type PaperChoice, type PaperName } from '@shared/paper';
import { usePageStore } from '@/stores/page';
import { useSketchStore } from '@/stores/sketch';

const pageStore = usePageStore();
const sketch = useSketchStore();

const paperOptions: SelectOption<PaperChoice>[] = [
  { value: CUSTOM_PAPER, label: 'カスタム' },
  ...(Object.keys(PAPER_SIZES) as PaperName[]).map((name) => ({ value: name, label: paperLabel(name) })),
];
const orientations: SegmentOption<Orientation>[] = [
  { value: 'portrait', label: '縦', icon: RectangleVertical },
  { value: 'landscape', label: '横', icon: RectangleHorizontal },
];

/** 用紙の値が、読み込んであるスケッチと違うか（読み込み直すと反映される） */
const pending = computed(() => {
  const loaded = sketch.loaded;
  const p = pageStore.page;
  return !!loaded && (loaded.width !== p.width || loaded.height !== p.height || loaded.layoutOrientation !== p.layoutOrientation);
});

const positiveInt = (text: string): number | null => (/^\d+$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);
const positiveNumber = (text: string): number | null => (/^\d*\.?\d+$/.test(text.trim()) && Number(text) > 0 ? Number(text) : null);

/** 用紙の mm の表示（小数 2 桁まで） */
const showMm = (v: number): string => String(Number(v.toFixed(2)));
const mm = computed(() => paperMm(pageStore.page));

/** 読める値なら apply に渡し、そうでなければ欄を今の値に戻す */
function onNumber(event: Event, apply: (value: number) => unknown, current: number | string, parse = positiveInt): void {
  const input = event.target as HTMLInputElement;
  const value = parse(input.value);
  if (value === null) input.value = String(current);
  else apply(value);
}
</script>

<template>
  <section :class="form.section">
    <h2 :class="form.sectionTitle">Paper</h2>
    <div :class="form.field">
      <span :class="form.fieldLabel">サイズ</span>
      <AppSelect :model-value="pageStore.page.paper" :options="paperOptions" aria-label="用紙サイズ" @update:model-value="pageStore.setPaper" />
    </div>
    <div :class="form.row">
      <label :class="form.field">
        <span :class="form.fieldLabel">用紙の幅 (mm)</span>
        <input :class="form.input" :value="showMm(mm.width)" inputmode="decimal" @change="onNumber($event, (width: number) => pageStore.setPaperMm({ width }), showMm(mm.width), positiveNumber)" />
      </label>
      <label :class="form.field">
        <span :class="form.fieldLabel">用紙の高さ (mm)</span>
        <input :class="form.input" :value="showMm(mm.height)" inputmode="decimal" @change="onNumber($event, (height: number) => pageStore.setPaperMm({ height }), showMm(mm.height), positiveNumber)" />
      </label>
    </div>
    <div :class="form.row">
      <label :class="form.field">
        <span :class="form.fieldLabel">DPI</span>
        <input :class="form.input" :value="pageStore.page.dpi" inputmode="numeric" @change="onNumber($event, pageStore.setDpi, pageStore.page.dpi)" />
      </label>
      <div :class="form.field">
        <span :class="form.fieldLabel">用紙の向き</span>
        <SegmentedControl :model-value="pageStore.page.paperOrientation" :options="orientations" aria-label="用紙の向き" @update:model-value="pageStore.setPaperOrientation" />
      </div>
    </div>
    <div :class="form.field">
      <span :class="form.fieldLabel">レイアウトの向き（キャンバスの縦横）</span>
      <SegmentedControl :model-value="pageStore.page.layoutOrientation" :options="orientations" aria-label="レイアウトの向き" @update:model-value="pageStore.setLayoutOrientation" />
    </div>
    <div :class="form.row">
      <label :class="form.field">
        <span :class="form.fieldLabel">W (px)</span>
        <input :class="form.input" :value="pageStore.page.width" inputmode="numeric" @change="onNumber($event, (width: number) => pageStore.setSize({ width }), pageStore.page.width)" />
      </label>
      <label :class="form.field">
        <span :class="form.fieldLabel">H (px)</span>
        <input :class="form.input" :value="pageStore.page.height" inputmode="numeric" @change="onNumber($event, (height: number) => pageStore.setSize({ height }), pageStore.page.height)" />
      </label>
    </div>
    <button type="button" :class="form.primary" :disabled="!pending" @click="sketch.reload()">
      <RotateCw :size="13" :stroke-width="1.75" />
      {{ pending ? '読み込み直して反映する' : 'スケッチに反映済み' }}
    </button>
  </section>
</template>
