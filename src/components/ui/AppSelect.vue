<!-- ドロップダウン（GcodeTracer の AppSelect と同じ挙動・見た目）。v-model で値を受け渡す -->
<script setup lang="ts" generic="T extends string | number">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { ChevronDown } from '@lucide/vue';
import type { SelectOption } from './types';

const props = withDefaults(
  defineProps<{ modelValue: T; options: SelectOption<T>[]; disabled?: boolean; ariaLabel?: string }>(),
  { disabled: false, ariaLabel: '' },
);
const emit = defineEmits<{ 'update:modelValue': [value: T] }>();

const open = ref(false);
const rootRef = ref<HTMLElement | null>(null);
const dropdownRef = ref<HTMLElement | null>(null);
const dropdownStyle = ref<Record<string, string>>({});

const selectedLabel = computed(() => props.options.find((o) => o.value === props.modelValue)?.label ?? String(props.modelValue));

function toggle(): void {
  if (props.disabled) return;
  const rect = rootRef.value?.getBoundingClientRect();
  if (rect) {
    const availableWidth = window.innerWidth - rect.left - 8;
    const availableHeight = window.innerHeight - rect.bottom - 8;
    dropdownStyle.value = {
      top: `${rect.bottom + 2}px`,
      left: `${rect.left}px`,
      minWidth: `${rect.width}px`,
      maxWidth: `${Math.max(rect.width, availableWidth)}px`,
      maxHeight: `${Math.max(120, availableHeight)}px`,
    };
  }
  open.value = !open.value;
}

function select(value: T): void {
  emit('update:modelValue', value);
  open.value = false;
}

function onDocDown(event: MouseEvent): void {
  const target = event.target as Node;
  if (!rootRef.value?.contains(target) && !dropdownRef.value?.contains(target)) open.value = false;
}

onMounted(() => document.addEventListener('mousedown', onDocDown));
onBeforeUnmount(() => document.removeEventListener('mousedown', onDocDown));
</script>

<template>
  <div ref="rootRef" :class="[$style.root, { [$style.open]: open }]">
    <button type="button" :class="$style.trigger" :disabled="disabled" :aria-label="ariaLabel || undefined" aria-haspopup="listbox" :aria-expanded="open" @click="toggle">
      <span :class="$style.triggerText">{{ selectedLabel }}</span>
      <ChevronDown :class="$style.chevron" :size="13" :stroke-width="1.75" />
    </button>
    <Teleport to="body">
      <div v-if="open" ref="dropdownRef" :class="$style.dropdown" :style="dropdownStyle" role="listbox">
        <button
          v-for="opt in options"
          :key="String(opt.value)"
          type="button"
          role="option"
          :aria-selected="opt.value === modelValue"
          :class="[$style.option, { [$style.selected]: opt.value === modelValue }]"
          @click="select(opt.value)"
        >
          <span v-if="opt.badge" :class="$style.badge">{{ opt.badge }}</span>
          <span :class="$style.optionText">{{ opt.label }}</span>
        </button>
      </div>
    </Teleport>
  </div>
</template>

<style module>
.root {
  position: relative;
  min-width: 0;
}
.trigger {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  padding: 7px 8px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--tp);
  background-color: var(--surface2);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  text-align: left;
}
.open .trigger {
  border-color: var(--ts);
}
.trigger:disabled {
  opacity: 0.5;
}
.triggerText {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chevron {
  flex: none;
  color: var(--ts);
  transition: transform 0.15s ease;
}
.open .chevron {
  transform: rotate(180deg);
}
.dropdown {
  position: fixed;
  z-index: 9999;
  background-color: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-float);
  overflow-x: hidden;
  overflow-y: auto;
  min-width: 120px;
}
.option {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  min-width: 0;
  padding: 7px 10px;
  font-family: var(--font-mono);
  font-size: 12px;
  color: var(--tp);
  background: transparent;
  border: none;
  text-align: left;
}
.optionText {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.option:hover {
  background-color: var(--surface2);
}
.selected {
  color: var(--accent);
}
.badge {
  font-size: 10px;
  color: var(--warning);
  font-weight: 600;
}
</style>
