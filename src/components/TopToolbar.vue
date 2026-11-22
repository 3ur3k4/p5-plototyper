<!--
  上端のツールバー（GcodeTracer の Top Toolbar と同じ仕様）。左から: アプリ名 | フォルダ操作 | 書き出し | 余白 | 表示の切り替え。
  ボタンは出し入れせず、使えないときは disabled にして位置を固定する。
-->
<script setup lang="ts">
import { computed } from 'vue';
import { FileCode2, FileDown, FolderOpen, ImageDown, KeyRound, PanelRight, RotateCw, ScanLine, Settings } from '@lucide/vue';
import IconButton from './ui/IconButton.vue';
import { useFolderStore } from '@/stores/folder';
import { useSketchStore, type SketchTask } from '@/stores/sketch';
import { useProfilesStore } from '@/stores/profiles';

defineProps<{ settingsOpen: boolean; previewOpen: boolean }>();
defineEmits<{ capture: []; 'toggle-settings': []; 'toggle-preview': [] }>();

const folder = useFolderStore();
const sketch = useSketchStore();
const profiles = useProfilesStore();

const canExport = computed(() => sketch.ready && !sketch.busy);
const BUSY_LABELS: Record<SketchTask, string> = {
  capture: 'SVG を取り出しています…',
  svg: 'SVG を保存しています…',
  gcode: 'G-code に変換しています…',
  png: 'PNG を書き出しています…',
};
</script>

<template>
  <header :class="$style.toolbar">
    <span :class="$style.appName">Plototyper</span>
    <div :class="$style.separator" />

    <IconButton :icon="FolderOpen" label="スケッチのフォルダを選ぶ" @click="folder.pick()" />
    <IconButton
      :icon="KeyRound"
      :variant="folder.permission === 'prompt' ? 'warning' : 'default'"
      label="フォルダの読み取りを許可する"
      :disabled="folder.permission !== 'prompt'"
      @click="folder.grant()"
    />
    <IconButton :icon="RotateCw" label="スケッチを読み込み直す" :disabled="!sketch.name" @click="sketch.reload()" />

    <div :class="$style.separator" />

    <IconButton :icon="ScanLine" variant="accent" label="SVG を取り出す" sub="p5.plotSvg で 1 フレーム記録" :disabled="!canExport" @click="$emit('capture')" />
    <IconButton :icon="FileDown" label="SVG を保存" :sub="sketch.outputName('svg')" :disabled="!canExport" @click="sketch.saveSvg()" />
    <IconButton :icon="FileCode2" label="G-code を保存" :sub="profiles.selected.name" :disabled="!canExport" @click="sketch.saveGcode()" />
    <IconButton :icon="ImageDown" label="PNG を保存" :sub="sketch.outputName('png')" :disabled="!canExport" @click="sketch.savePng()" />

    <div :class="$style.spacer" />

    <span v-if="sketch.busy" :class="$style.busy">{{ BUSY_LABELS[sketch.busy] }}</span>

    <IconButton :icon="PanelRight" variant="ghost" label="SVG のプレビュー" :active="previewOpen" @click="$emit('toggle-preview')" />
    <IconButton :icon="Settings" variant="ghost" label="設定" :active="settingsOpen" @click="$emit('toggle-settings')" />
  </header>
</template>

<style module>
.toolbar {
  height: var(--toolbar-h);
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: 0 var(--space-2) 0 0;
  background-color: var(--surface);
  border-bottom: 1px solid var(--border);
}
/* セパレーターが左パネルの右端にそろう幅 */
.appName {
  width: calc(var(--panel-w) - var(--space-2) - 1px);
  padding-left: 14px;
  font-family: var(--font-mono);
  font-style: italic;
  font-size: 16px;
  font-weight: 400;
  letter-spacing: 0.01em;
  color: var(--tp);
  white-space: nowrap;
}
.separator {
  width: 1px;
  height: 24px;
  flex: none;
  background-color: var(--border);
}
.spacer {
  flex: 1;
}
.busy {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--ts);
  white-space: nowrap;
}
</style>
