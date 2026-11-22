<!--
  スケッチを動かす iframe と、その表示の操作（GcodeTracer の Visualizer と同じく、左上に情報、右上に操作を浮かべる）。
  拡大縮小・回転は表示だけで、スケッチには触らない。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { Minus, Plus, Scan } from '@lucide/vue';
import IconButton from './ui/IconButton.vue';
import { useSketchStore } from '@/stores/sketch';
import { useViewStore, ZOOM_MAX, ZOOM_MIN } from '@/stores/view';
import { usePageStore } from '@/stores/page';
import { useFolderStore } from '@/stores/folder';

const frameRef = ref<HTMLIFrameElement | null>(null);
const sketch = useSketchStore();
const view = useViewStore();
const pageStore = usePageStore();
const folder = useFolderStore();

const percent = computed(() => Math.round(view.scale * 100));
const ZOOM_STEP = 1.25;
const RESIZE_DEBOUNCE_MS = 150;

let resizeTimer: ReturnType<typeof setTimeout> | undefined;
let observer: ResizeObserver | null = null;

onMounted(() => {
  if (!frameRef.value) return;
  sketch.attach(frameRef.value);
  // ウィンドウやパネルの大きさが変わったら、枠に収め直す
  observer = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(view.fit, RESIZE_DEBOUNCE_MS);
  });
  observer.observe(frameRef.value);
});
onBeforeUnmount(() => observer?.disconnect());

const onSlider = (event: Event) => view.zoom(Number((event.target as HTMLInputElement).value) / 100);
</script>

<template>
  <div :class="$style.viewport">
    <iframe ref="frameRef" :class="[$style.frame, { [$style.hidden]: !sketch.name }]" title="スケッチ" />

    <div v-if="!sketch.name" :class="$style.empty">
      {{ folder.sketches.length ? '左の一覧からスケッチを選んでください' : 'スケッチのフォルダを選んでください' }}
    </div>

    <div v-if="sketch.canvas" :class="$style.overlay">
      <span>{{ sketch.canvas.width }} × {{ sketch.canvas.height }} px</span>
      <span :class="$style.muted">{{ pageStore.page.dpi }} dpi{{ view.rotate ? ' · 90° 回転して表示' : '' }}</span>
    </div>

    <div :class="$style.controls">
      <IconButton :icon="Scan" label="枠に合わせる (FIT)" small :disabled="!sketch.canvas" @click="view.fit()" />
      <IconButton :icon="Minus" label="縮小" small :disabled="!sketch.canvas" @click="view.zoom(view.scale / ZOOM_STEP)" />
      <input
        :class="$style.slider"
        type="range"
        :min="ZOOM_MIN * 100"
        :max="ZOOM_MAX * 100"
        :value="percent"
        aria-label="ズーム"
        :disabled="!sketch.canvas"
        @input="onSlider"
      />
      <IconButton :icon="Plus" label="拡大" small :disabled="!sketch.canvas" @click="view.zoom(view.scale * ZOOM_STEP)" />
      <span :class="$style.percent">{{ percent }}%</span>
    </div>
  </div>
</template>

<style module>
.viewport {
  position: relative;
  flex: 1;
  min-width: 0;
  background-color: var(--bg);
  background-image:
    linear-gradient(var(--grid-line) 1px, transparent 1px),
    linear-gradient(90deg, var(--grid-line) 1px, transparent 1px);
  background-size: 40px 40px;
  overflow: hidden;
}
.frame {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
}
.hidden {
  visibility: hidden;
}
.empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--ts);
}
.overlay {
  position: absolute;
  top: 10px;
  left: 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 8px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--tp);
  pointer-events: none;
}
.muted {
  color: var(--ts);
}
.controls {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: 4px;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}
.slider {
  width: 110px;
  accent-color: var(--accent);
}
.percent {
  width: 4ch;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ts);
  text-align: right;
  padding-right: 4px;
}
</style>
