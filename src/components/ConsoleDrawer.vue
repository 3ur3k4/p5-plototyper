<!-- 開発者向けの記録（GcodeTracer の Console Drawer と同じ見た目）。ヘッダーを押すと開閉する -->
<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue';
import { ChevronDown, CircleAlert, Trash2 } from '@lucide/vue';
import { useLogStore } from '@/stores/log';

const open = defineModel<boolean>({ default: false });
const log = useLogStore();
const logRef = ref<HTMLElement | null>(null);
let observer: MutationObserver | null = null;

const scrollToBottom = (): void => {
  if (logRef.value) logRef.value.scrollTop = logRef.value.scrollHeight;
};

// 行が増えたら、DOM に入った後で最下部へ送る
watch(logRef, (el) => {
  observer?.disconnect();
  if (!el) return;
  observer = new MutationObserver(scrollToBottom);
  observer.observe(el, { childList: true });
  nextTick(scrollToBottom);
});
onBeforeUnmount(() => observer?.disconnect());
</script>

<template>
  <section :class="[$style.drawer, { [$style.open]: open }]">
    <button type="button" :class="$style.header" :aria-expanded="open" @click="open = !open">
      <!-- 危険の色はアクセント色と近いので、エラーは色だけでなく形（アイコン）でも示す -->
      <CircleAlert v-if="log.hasError" :class="$style.alert" :size="12" :stroke-width="1.75" aria-label="エラーがあります" />
      <span v-else :class="$style.dot" />
      <span :class="$style.title">Console</span>
      <span :class="$style.count">{{ log.lines.length }}</span>
      <span :class="$style.spacer" />
      <span v-if="open" :class="$style.clear" role="button" aria-label="記録を消す" @click.stop="log.clear()">
        <Trash2 :size="13" :stroke-width="1.75" />
      </span>
      <ChevronDown :class="$style.chevron" :size="14" :stroke-width="1.75" />
    </button>
    <ol v-if="open" ref="logRef" :class="$style.log">
      <li v-for="line in log.lines" :key="line.id" :class="$style[line.level]">
        <span :class="$style.time">{{ line.time }}</span><CircleAlert v-if="line.level === 'error'" :class="$style.lineIcon" :size="12" :stroke-width="1.75" aria-label="エラー" />{{ line.text }}
      </li>
    </ol>
  </section>
</template>

<style module>
.drawer {
  flex: none;
  display: flex;
  flex-direction: column;
  background-color: var(--surface);
  border-top: 1px solid var(--border);
}
.open {
  height: 200px;
}
.header {
  height: 30px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border: none;
  background: transparent;
  color: var(--ts);
  text-align: left;
}
.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background-color: var(--accent);
}
.alert {
  flex: none;
  color: var(--danger);
}
.title {
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.count {
  font-family: var(--font-mono);
  font-size: 11px;
}
.spacer {
  flex: 1;
}
.clear {
  display: flex;
  padding: 2px;
}
.clear:hover {
  color: var(--tp);
}
.chevron {
  transition: transform 0.15s ease;
}
.open .chevron {
  transform: rotate(180deg);
}
.log {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 4px 10px;
  list-style: none;
  overflow-y: auto;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.65;
  user-select: text;
  white-space: pre-wrap;
  word-break: break-all;
}
.time {
  margin-right: 1em;
  color: var(--ts);
}
.lineIcon {
  margin-right: 0.4em;
  vertical-align: -2px;
}
.info {
  color: var(--tp);
}
.error {
  color: var(--danger);
}
</style>
