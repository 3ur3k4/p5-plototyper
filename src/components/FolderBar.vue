<!-- フォルダの状態（GcodeTracer の MachineState Bar と同じ形: 32px・dot + ラベル） -->
<script setup lang="ts">
import { computed } from 'vue';
import { useFolderStore } from '@/stores/folder';
import type { ReadPermission } from '@shared/folder';

const folder = useFolderStore();

const STATES: Record<ReadPermission, { tone: 'idle' | 'ok' | 'warning' | 'danger'; text: string }> = {
  none: { tone: 'idle', text: 'フォルダ未選択' },
  prompt: { tone: 'warning', text: '読み取りの許可が必要です' },
  denied: { tone: 'danger', text: '読み取りが拒否されています' },
  granted: { tone: 'ok', text: '' },
};
const view = computed(() => STATES[folder.permission]);
</script>

<template>
  <div :class="$style.bar" :title="folder.root?.name">
    <span :class="[$style.dot, $style[view.tone]]" />
    <span :class="$style.name">{{ folder.root?.name ?? 'No folder' }}</span>
    <span v-if="view.text && folder.root" :class="[$style.state, $style[view.tone]]">{{ view.text }}</span>
  </div>
</template>

<style module>
.bar {
  height: 32px;
  flex: none;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border);
  min-width: 0;
}
.dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background-color: currentColor;
}
.name {
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 500;
  color: var(--tp);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.state {
  margin-left: auto;
  font-size: 10px;
  white-space: nowrap;
}
.idle {
  color: var(--ts);
}
.ok {
  color: var(--accent);
}
.warning {
  color: var(--warning);
}
.danger {
  color: var(--danger);
}
</style>
