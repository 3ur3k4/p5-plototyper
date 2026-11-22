<!-- ホバー 500ms 後に出るツールチップ（GcodeTracer の AppTooltip と同じ挙動・見た目）。最初の子要素に付く -->
<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue';

const props = withDefaults(defineProps<{ text?: string; sub?: string }>(), { text: '', sub: '' });

const wrapperRef = ref<HTMLElement | null>(null);
const tooltipRef = ref<HTMLElement | null>(null);
const visible = ref(false);
const pos = ref({ top: 0, left: 0 });
let showTimer: ReturnType<typeof setTimeout> | null = null;
let triggerEl: HTMLElement | null = null;

function show(): void {
  if (showTimer) return;
  showTimer = setTimeout(async () => {
    showTimer = null;
    visible.value = true;
    await nextTick();
    place();
  }, 500);
}

function hide(): void {
  if (showTimer) clearTimeout(showTimer);
  showTimer = null;
  visible.value = false;
}

function place(): void {
  if (!triggerEl || !tooltipRef.value) return;
  const rect = triggerEl.getBoundingClientRect();
  const w = tooltipRef.value.offsetWidth;
  const h = tooltipRef.value.offsetHeight;
  const left = Math.max(8, Math.min(rect.left + rect.width / 2 - w / 2, window.innerWidth - w - 8));
  // 下に入らなければ上に出す
  const top = rect.bottom + 6 + h > window.innerHeight ? rect.top - 6 - h : rect.bottom + 6;
  pos.value = { top, left };
}

const EVENTS = { mouseenter: show, mouseleave: hide, focus: show, blur: hide, click: hide };

onMounted(() => {
  triggerEl = (wrapperRef.value?.firstElementChild as HTMLElement | null) ?? null;
  for (const [name, fn] of Object.entries(EVENTS)) triggerEl?.addEventListener(name, fn);
});

onBeforeUnmount(() => {
  hide();
  for (const [name, fn] of Object.entries(EVENTS)) triggerEl?.removeEventListener(name, fn);
});
</script>

<template>
  <div ref="wrapperRef" :class="$style.wrapper">
    <slot />
    <Teleport to="body">
      <div v-if="visible && props.text" ref="tooltipRef" :class="$style.tooltip" :style="{ top: `${pos.top}px`, left: `${pos.left}px` }">
        <span :class="$style.text">{{ props.text }}</span>
        <span v-if="props.sub" :class="$style.sub">{{ props.sub }}</span>
      </div>
    </Teleport>
  </div>
</template>

<style module>
.wrapper {
  display: contents;
}
.tooltip {
  position: fixed;
  z-index: 9999;
  padding: 5px 8px;
  background-color: var(--tp);
  color: var(--surface);
  border-radius: 5px;
  font-family: var(--font-sans);
  font-size: 11px;
  white-space: nowrap;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.text {
  font-weight: 500;
}
.sub {
  font-family: var(--font-mono);
  font-size: 10px;
  opacity: 0.7;
}
</style>
