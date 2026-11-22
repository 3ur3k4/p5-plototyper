<!-- 2〜4 個の選択肢から 1 つを選ぶボタンの組（用紙の向きなど）。v-model で値を受け渡す -->
<script setup lang="ts" generic="T extends string">
import AppTooltip from './AppTooltip.vue';
import type { SegmentOption } from './types';

withDefaults(defineProps<{ modelValue: T; options: SegmentOption<T>[]; ariaLabel?: string }>(), { ariaLabel: '' });
defineEmits<{ 'update:modelValue': [value: T] }>();
</script>

<template>
  <div :class="$style.group" role="radiogroup" :aria-label="ariaLabel || undefined">
    <AppTooltip v-for="opt in options" :key="opt.value" :text="opt.icon ? opt.label : ''">
      <button
        type="button"
        role="radio"
        :aria-checked="opt.value === modelValue"
        :aria-label="opt.label"
        :class="[$style.segment, { [$style.selected]: opt.value === modelValue }]"
        @click="$emit('update:modelValue', opt.value)"
      >
        <component :is="opt.icon" v-if="opt.icon" :size="15" :stroke-width="1.75" />
        <span v-else>{{ opt.label }}</span>
      </button>
    </AppTooltip>
  </div>
</template>

<style module>
.group {
  display: flex;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background-color: var(--surface2);
}
.segment {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 30px;
  padding: 0 var(--space-2);
  border: none;
  background: transparent;
  color: var(--ts);
  font-size: 12px;
}
.segment {
  border-left: 1px solid var(--border);
}
/* ボタンはそれぞれ AppTooltip の要素に包まれているので、隣接セレクタではなく先頭の包みで判定する */
.group > :first-child > .segment {
  border-left: none;
}
.segment:hover {
  color: var(--tp);
}
.selected,
.selected:hover {
  background-color: var(--surface);
  color: var(--accent);
}
</style>
