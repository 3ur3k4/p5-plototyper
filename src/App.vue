<!--
  画面の骨組み（GcodeTracer と同じ構成）:
  Top Toolbar（46px）/ Left Panel（230px）+ スケッチの表示 + SVG のプレビュー + Console / Status Ribbon（30px）。
  Settings Drawer は右上に重ねて出す。
-->
<script setup lang="ts">
import { onMounted, ref } from 'vue';
import TopToolbar from './components/TopToolbar.vue';
import LeftPanel from './components/LeftPanel.vue';
import SketchViewport from './components/SketchViewport.vue';
import SvgPreviewPanel from './components/SvgPreviewPanel.vue';
import ConsoleDrawer from './components/ConsoleDrawer.vue';
import StatusRibbon from './components/StatusRibbon.vue';
import SettingsDrawer from './components/SettingsDrawer.vue';
import { startServiceWorker, answerRelayRequests } from './lib/service-worker';
import { useFolderStore } from './stores/folder';
import { usePageStore } from './stores/page';
import { usePostprocessStore } from './stores/postprocess';
import { useSeedStore } from './stores/seed';
import { useProfilesStore } from './stores/profiles';
import { useDevSettingsStore } from './stores/devSettings';
import { useSketchStore } from './stores/sketch';
import { useLogStore } from './stores/log';

const settingsOpen = ref(false);
const settingsAnchor = ref<HTMLElement | null>(null);
const previewOpen = ref(true);
const consoleOpen = ref(false);

const folder = useFolderStore();
const sketch = useSketchStore();
const log = useLogStore();

function onBodyClick(event: MouseEvent): void {
  if (settingsOpen.value && !settingsAnchor.value?.contains(event.target as Node)) settingsOpen.value = false;
}

async function capture(): Promise<void> {
  await sketch.capture();
  if (sketch.svg) previewOpen.value = true;
}

answerRelayRequests(folder.currentRoot);

onMounted(async () => {
  try {
    const reg = await startServiceWorker();
    log.info('service worker ready, scope =', reg.scope);
    await useDevSettingsStore().restore();
    await useSeedStore().restore();
    log.info('page =', await usePageStore().restore());
    log.info('postprocess =', await usePostprocessStore().restore());
    await useProfilesStore().load();
    await folder.restore();
  } catch (e) {
    const err = e as Error;
    log.error('startup failed:', `${err.name}: ${err.message}`);
  }
});

// 開発用: コンソールや自動テストから使う
Object.assign(window, {
  plototyper: { folder, sketch, page: usePageStore(), seed: useSeedStore(), profiles: useProfilesStore(), log },
});
</script>

<template>
  <div :class="$style.app">
    <TopToolbar
      :settings-open="settingsOpen"
      :preview-open="previewOpen"
      @capture="capture"
      @toggle-settings="settingsOpen = !settingsOpen"
      @toggle-preview="previewOpen = !previewOpen"
    />
    <div :class="$style.body" @click="onBodyClick">
      <LeftPanel />
      <div :class="$style.content">
        <div :class="$style.row">
          <SketchViewport />
          <SvgPreviewPanel v-if="previewOpen" @close="previewOpen = false" />
        </div>
        <ConsoleDrawer v-model="consoleOpen" />
      </div>
      <div v-if="settingsOpen" ref="settingsAnchor" :class="$style.settingsAnchor">
        <SettingsDrawer @close="settingsOpen = false" />
      </div>
    </div>
    <StatusRibbon />
  </div>
</template>

<style module>
.app {
  display: flex;
  flex-direction: column;
  height: 100%;
}
.body {
  position: relative;
  flex: 1;
  display: flex;
  min-height: 0;
}
.content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.row {
  flex: 1;
  display: flex;
  min-height: 0;
  overflow: hidden;
}
.settingsAnchor {
  position: absolute;
  right: 0;
  top: 0;
  max-height: 100%;
  display: flex;
  z-index: 10;
}
</style>
