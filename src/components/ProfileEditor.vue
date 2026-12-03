<!--
  プロッタの設定（プロファイル）の編集: 選ぶ・編集して保存・複製・削除・CLI の設定ファイルとして書き出す / 読み込む。
  最初から入っている「p5js-sketch-browser と同じ」は読み取り専用で、複製すると編集できる。
  後処理の「用紙に置く」が入っているあいだは、大きさに効かない dpi の欄を非活性にする（値は保ったまま保存・書き出しする）。
-->
<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { Copy, Download, Save, Trash2, Upload } from '@lucide/vue';
import form from '@/styles/form.module.css';
import AppSelect from './ui/AppSelect.vue';
import type { SelectOption } from './ui/types';
import { usePostprocessStore } from '@/stores/postprocess';
import { useProfilesStore } from '@/stores/profiles';

const DELETE_CONFIRM_MS = 3000;

const profiles = useProfilesStore();
const post = usePostprocessStore();

/** 「用紙に置く」が入っているときは、G-code の大きさが用紙の mm で決まり、dpi は効かない */
const unused = (key: string): boolean => key === 'dpi' && post.settings.place;
const fileRef = ref<HTMLInputElement | null>(null);

const options = computed<SelectOption<string>[]>(() =>
  profiles.profiles.map((p) => ({ value: p.id, label: p.name, badge: p.builtin ? '★' : undefined })),
);

// 削除は、ダイアログを出さずに「2 回続けて押す」で確かめる
const armed = ref(false);
let disarmTimer: ReturnType<typeof setTimeout> | undefined;
function onRemove(): void {
  if (!armed.value) {
    armed.value = true;
    disarmTimer = setTimeout(() => (armed.value = false), DELETE_CONFIRM_MS);
    return;
  }
  clearTimeout(disarmTimer);
  armed.value = false;
  profiles.remove();
}
onBeforeUnmount(() => clearTimeout(disarmTimer));

async function onImport(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (file) await profiles.importJson(file);
}

const valueOf = (event: Event): string => (event.target as HTMLInputElement | HTMLTextAreaElement).value;
</script>

<template>
  <div :class="$style.editor">
    <AppSelect :model-value="profiles.selectedId" :options="options" aria-label="プロファイル" @update:model-value="profiles.select" />

    <label :class="form.field">
      <span :class="form.fieldLabel">名前</span>
      <input :class="form.input" :value="profiles.draft.name" :readonly="profiles.readOnly" spellcheck="false" @input="profiles.edit('name', valueOf($event))" />
    </label>

    <label v-for="f in profiles.fields" :key="f.key" :class="form.field">
      <span :class="form.fieldLabel">{{ f.label }}</span>
      <textarea
        v-if="f.type === 'gcode'"
        :class="form.input"
        rows="2"
        :name="f.key"
        :value="profiles.draft.fields[f.key]"
        :readonly="profiles.readOnly"
        :aria-invalid="!!profiles.draft.errors[f.key]"
        spellcheck="false"
        @input="profiles.edit(f.key, valueOf($event))"
      />
      <input
        v-else
        :class="form.input"
        :name="f.key"
        inputmode="decimal"
        :value="profiles.draft.fields[f.key]"
        :readonly="profiles.readOnly"
        :disabled="unused(f.key)"
        :placeholder="f.optional ? '空欄なら指定なし' : ''"
        :aria-invalid="!!profiles.draft.errors[f.key]"
        spellcheck="false"
        @input="profiles.edit(f.key, valueOf($event))"
      />
      <span v-if="unused(f.key)" :class="form.note">「用紙に配置」がオンのあいだは使いません。G-code の大きさは用紙の寸法で決まります。</span>
      <span v-if="profiles.draft.errors[f.key]" :class="form.error">{{ profiles.draft.errors[f.key] }}</span>
    </label>

    <p v-if="profiles.readOnly" :class="form.note">p5js-sketch-browser と同じ値です。変更や削除はできません。「複製」すると編集できるようになります。</p>

    <div :class="form.buttons">
      <button type="button" :class="form.primary" :disabled="profiles.readOnly" @click="profiles.save()">
        <Save :size="13" :stroke-width="1.75" />保存
      </button>
      <button type="button" :class="form.button" @click="profiles.duplicate()">
        <Copy :size="13" :stroke-width="1.75" />複製
      </button>
      <button type="button" :class="form.danger" :disabled="profiles.readOnly" @click="onRemove">
        <Trash2 :size="13" :stroke-width="1.75" />{{ armed ? 'もう一度押して削除' : '削除' }}
      </button>
    </div>
    <div :class="form.buttons">
      <button type="button" :class="form.button" @click="profiles.exportJson()">
        <Download :size="13" :stroke-width="1.75" />JSON に書き出し
      </button>
      <button type="button" :class="form.button" @click="fileRef?.click()">
        <Upload :size="13" :stroke-width="1.75" />JSON を読み込み
      </button>
      <input ref="fileRef" type="file" accept=".json,application/json" hidden @change="onImport" />
    </div>

    <span v-if="profiles.draft.errors['']" :class="form.error">{{ profiles.draft.errors[''] }}</span>
    <span v-if="profiles.status" :class="[form.note, $style.status]" role="status">{{ profiles.status }}</span>
  </div>
</template>

<style module>
.editor {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}
.status {
  color: var(--tp);
}
</style>
