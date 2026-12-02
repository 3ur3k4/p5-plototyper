<!-- 左のパネル（230px）: フォルダの状態 / スケッチの一覧 / シード / 用紙 / 後処理 -->
<script setup lang="ts">
import FolderBar from './FolderBar.vue';
import SketchList from './SketchList.vue';
import SeedSection from './SeedSection.vue';
import PaperSection from './PaperSection.vue';
import PostprocessSection from './PostprocessSection.vue';
</script>

<template>
  <aside :class="$style.panel">
    <FolderBar />
    <SketchList :class="$style.list" />
    <SeedSection />
    <PaperSection />
    <PostprocessSection />
  </aside>
</template>

<style module>
.panel {
  width: var(--panel-w);
  flex: none;
  display: flex;
  flex-direction: column;
  background-color: var(--surface);
  border-right: 1px solid var(--border);
  overflow-y: auto;
}
.list {
  flex: 1;
  min-height: 160px;
}
</style>
