<!--
  正方形のアイコンボタン（GcodeTracer の Toolbar のボタンと同じ仕様: 36px・角丸 5px・hover で surface2・押すと 0.94 倍・
  disabled は opacity 0.3）。ボタンの位置を動かさないため、出し入れせず disabled で非活性にする。
-->
<script setup lang="ts">
import type { Component } from 'vue';
import AppTooltip from './AppTooltip.vue';

withDefaults(
  defineProps<{
    icon: Component;
    label: string;
    sub?: string;
    /** default | accent（主な操作）| danger | warning（注意を促す）| ghost（枠なし） */
    variant?: 'default' | 'accent' | 'danger' | 'warning' | 'ghost';
    /** パネルが開いているなど、オンの状態（アイコンを accent 色にする） */
    active?: boolean;
    disabled?: boolean;
    small?: boolean;
  }>(),
  { sub: '', variant: 'default', active: false, disabled: false, small: false },
);
defineEmits<{ click: [event: MouseEvent] }>();
</script>

<template>
  <AppTooltip :text="label" :sub="sub">
    <button
      type="button"
      :class="[$style.button, $style[variant], { [$style.active]: active, [$style.small]: small }]"
      :aria-label="label"
      :aria-pressed="active || undefined"
      :disabled="disabled"
      @click="$emit('click', $event)"
    >
      <component :is="icon" :size="small ? 15 : 17" :stroke-width="1.75" />
    </button>
  </AppTooltip>
</template>

<style module>
.button {
  flex: none;
  width: var(--icon-button);
  height: var(--icon-button);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border-radius: 5px;
  border: 1px solid var(--border);
  background-color: transparent;
  color: var(--tp);
}
.button:hover:not(:disabled) {
  background-color: var(--surface2);
}
.button:active:not(:disabled) {
  transform: scale(0.94);
}
.button:disabled {
  opacity: 0.3;
  pointer-events: none;
}
.small {
  width: 28px;
  height: 28px;
}
.default {
}
.accent {
  background-color: var(--accent);
  border-color: var(--accent);
  color: var(--surface);
}
.accent:hover:not(:disabled) {
  background-color: var(--accent);
  filter: brightness(1.12);
}
.danger {
  background-color: var(--danger);
  border-color: var(--danger);
  color: var(--surface);
}
.danger:hover:not(:disabled) {
  background-color: var(--danger);
  filter: brightness(1.15);
}
.warning {
  border-color: var(--warning);
  color: var(--warning);
}
.ghost {
  border-color: transparent;
  color: var(--ts);
}
.ghost:hover:not(:disabled) {
  color: var(--tp);
}
.active,
.ghost.active {
  color: var(--accent);
}
</style>
