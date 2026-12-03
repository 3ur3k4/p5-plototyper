<!-- スケッチの一覧。選ぶとすぐに読み込む -->
<script setup lang="ts">
import form from '@/styles/form.module.css';
import { useFolderStore } from '@/stores/folder';
import { useSketchStore } from '@/stores/sketch';

const folder = useFolderStore();
const sketch = useSketchStore();
</script>

<template>
  <section :class="[form.section, $style.section]">
    <h2 :class="[form.sectionTitle, $style.title]">
      Sketches <span :class="$style.count">{{ folder.sketches.length }}</span>
    </h2>
    <ul v-if="folder.sketches.length" :class="$style.list" role="listbox" aria-label="スケッチ">
      <li v-for="name in folder.sketches" :key="name">
        <button
          type="button"
          role="option"
          :aria-selected="name === sketch.name"
          :class="[$style.item, { [$style.selected]: name === sketch.name }]"
          @click="sketch.load(name)"
        >
          {{ name }}
        </button>
      </li>
    </ul>
    <p v-else :class="form.note">
      {{ folder.permission === 'prompt' ? 'ツールバーの鍵のアイコンのボタンを押して、フォルダの読み取りを許可してください。' : 'ツールバーのフォルダのアイコンのボタンを押して、スケッチが入っているフォルダを選んでください。' }}
    </p>
  </section>
</template>

<style module>
.section {
  min-height: 0;
  padding-right: 0;
  padding-left: 0;
}
.title {
  padding: 0 10px;
  display: flex;
  justify-content: space-between;
}
.count {
  font-family: var(--font-mono);
  font-weight: 400;
}
.section > p {
  padding: 0 10px;
  margin: 0;
}
.list {
  flex: 1;
  min-height: 0;
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
}
.item {
  display: block;
  width: 100%;
  padding: 4px 10px;
  border: none;
  background: transparent;
  font-family: var(--font-mono);
  font-size: 12px;
  text-align: left;
  color: var(--tp);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.item:hover {
  background-color: var(--surface2);
}
.selected,
.selected:hover {
  color: var(--accent);
  background-color: var(--surface2);
}
</style>
