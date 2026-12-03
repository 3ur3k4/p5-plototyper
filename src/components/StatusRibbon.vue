<!-- 下端のステータス（GcodeTracer の Status Ribbon と同じ形: 30px・dot + テキスト、右端に出力の情報） -->
<script setup lang="ts">
import { computed } from 'vue';
import { useFolderStore } from '@/stores/folder';
import { useSketchStore } from '@/stores/sketch';
import { useProfilesStore } from '@/stores/profiles';

const folder = useFolderStore();
const sketch = useSketchStore();
const profiles = useProfilesStore();

const folderText = computed(() => {
  if (!folder.root) return 'No folder';
  return folder.permission === 'granted' ? folder.root.name : `${folder.root.name} (${folder.permission})`;
});
</script>

<template>
  <footer :class="$style.ribbon">
    <span :class="$style.indicator">
      <span :class="[$style.dot, { [$style.active]: folder.permission === 'granted' }]" />
      <span :class="$style.text">{{ folderText }}</span>
    </span>
    <span :class="$style.indicator" title="Service Worker がスケッチのファイルを読み込んだ方式">
      <span :class="[$style.dot, { [$style.active]: sketch.ready }]" />
      <span :class="$style.text">{{ sketch.source ?? 'sketch not loaded' }}</span>
    </span>
    <span :class="$style.spacer" />
    <span :class="$style.indicator">
      <span :class="$style.text">profile</span>
      <span :class="[$style.text, $style.strong]">{{ profiles.selected.name }}</span>
    </span>
    <span v-if="sketch.name" :class="[$style.text, $style.strong]">{{ sketch.outputName('svg').replace(/\.svg$/, '') }}</span>
    <span v-else :class="[$style.text, $style.muted]">No sketch loaded</span>
  </footer>
</template>

<style module>
.ribbon {
  height: var(--ribbon-h);
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: 0 10px;
  background-color: var(--surface);
  border-top: 1px solid var(--border);
  min-width: 0;
}
.indicator {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.dot {
  width: 6px;
  height: 6px;
  flex: none;
  border-radius: 50%;
  background-color: var(--ts);
}
.active {
  background-color: var(--accent);
}
.text {
  font-size: 12px;
  color: var(--ts);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.strong {
  font-family: var(--font-mono);
  color: var(--tp);
  max-width: 260px;
}
.muted {
  opacity: 0.5;
  font-family: var(--font-mono);
}
.spacer {
  flex: 1;
}
</style>
