<!-- 取り出した SVG のプレビュー（GcodeTracer の G-code テキストパネルと同じく、表示の右に開く） -->
<script setup lang="ts">
import { computed } from 'vue';
import { X } from '@lucide/vue';
import { useSketchStore } from '@/stores/sketch';

defineEmits<{ close: [] }>();
const sketch = useSketchStore();

const stats = computed(() =>
  Object.entries(sketch.svgStats ?? {})
    .map(([tag, n]) => `${tag} ${n.toLocaleString()}`)
    .join(' · '),
);
</script>

<template>
  <section :class="$style.panel" aria-label="SVG のプレビュー">
    <header :class="$style.header">
      <span :class="$style.title">SVG</span>
      <span :class="$style.stats">{{ stats }}</span>
      <button type="button" :class="$style.close" aria-label="閉じる" @click="$emit('close')">
        <X :size="14" :stroke-width="1.75" />
      </button>
    </header>
    <div :class="$style.body">
      <img v-if="sketch.svgUrl" :class="$style.image" :src="sketch.svgUrl" alt="取り出した SVG" />
      <p v-else :class="$style.empty">ツールバーの「SVG を取り出す」を押すと、ここに表示されます。</p>
    </div>
  </section>
</template>

<style module>
.panel {
  width: 40%;
  min-width: 240px;
  flex: none;
  display: flex;
  flex-direction: column;
  background-color: var(--surface);
  border-left: 1px solid var(--border);
}
.header {
  height: 32px;
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 6px 0 10px;
  border-bottom: 1px solid var(--border);
}
.title {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--ts);
}
.stats {
  flex: 1;
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ts);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--ts);
}
.close:hover {
  color: var(--tp);
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-3);
  background-color: var(--bg);
}
.image {
  max-width: 100%;
  max-height: 100%;
  background-color: var(--paper);
  outline: 1px solid var(--border);
}
.empty {
  margin: 0;
  padding: 0 var(--space-4);
  font-size: 12px;
  color: var(--ts);
  text-align: center;
}
</style>
