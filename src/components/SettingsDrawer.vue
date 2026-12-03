<!-- 設定（GcodeTracer の Settings Drawer と同じく右上に重ねる）: プロッタの設定 / 開発者向け -->
<script setup lang="ts">
import { X } from '@lucide/vue';
import form from '@/styles/form.module.css';
import AppSelect from './ui/AppSelect.vue';
import ToggleSwitch from './ui/ToggleSwitch.vue';
import type { SelectOption } from './ui/types';
import ProfileEditor from './ProfileEditor.vue';
import { useDevSettingsStore } from '@/stores/devSettings';
import type { ReadMode } from '@shared/protocol';

defineEmits<{ close: [] }>();
const dev = useDevSettingsStore();
const readModeOptions: SelectOption<ReadMode>[] = [
  { value: 'auto', label: 'auto（direct → relay）' },
  { value: 'direct', label: 'direct のみ' },
  { value: 'relay', label: 'relay のみ' },
];
</script>

<template>
  <div :class="$style.drawer">
    <button type="button" :class="$style.close" aria-label="閉じる" @click="$emit('close')">
      <X :size="16" :stroke-width="1.75" />
    </button>
    <section :class="$style.column">
      <h3 :class="$style.columnTitle">Plotter</h3>
      <ProfileEditor />
    </section>
    <section :class="$style.column">
      <h3 :class="$style.columnTitle">Developer</h3>
      <div :class="form.field">
        <span :class="form.fieldLabel">Service Worker の読み込み方式</span>
        <AppSelect :model-value="dev.readMode" :options="readModeOptions" aria-label="Service Worker の読み込み方式" @update:model-value="dev.setReadMode" />
      </div>
      <div :class="form.toggleRow">
        <span :class="form.fieldLabel">instance mode 用の shim を使用</span>
        <ToggleSwitch v-model="dev.instanceShim" label="instance mode 用の shim を使用" />
      </div>
      <p :class="form.note">ログは、画面下部の Console に表示されます。</p>
    </section>
  </div>
</template>

<style module>
.drawer {
  position: relative;
  width: 300px;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 10px 14px 12px;
  background-color: var(--surface);
  border-bottom: 1px solid var(--border);
  border-left: 1px solid var(--border);
  box-shadow: var(--shadow-float);
}
.close {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  border: none;
  background-color: transparent;
  color: var(--ts);
}
.close:hover {
  color: var(--tp);
}
.column {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.column + .column {
  padding-top: 10px;
  border-top: 1px solid var(--border);
}
.columnTitle {
  margin: 0 0 2px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ts);
}
</style>
