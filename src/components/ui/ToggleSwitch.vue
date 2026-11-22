<!-- オン / オフのスイッチ（GcodeTracer の OSC Enable と同じ見た目） -->
<script setup lang="ts">
const on = defineModel<boolean>({ default: false });
defineProps<{ label: string }>();
</script>

<template>
  <button type="button" role="switch" :aria-checked="on" :aria-label="label" :class="[$style.toggle, { [$style.on]: on }]" @click="on = !on">
    <span :class="$style.knob" />
  </button>
</template>

<style module>
.toggle {
  flex: none;
  width: 36px;
  height: 20px;
  border-radius: 10px;
  border: none;
  background-color: var(--border);
  padding: 2px;
  display: flex;
  justify-content: flex-start;
}
.on {
  background-color: var(--accent);
  justify-content: flex-end;
}
.knob {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background-color: var(--surface);
}
</style>
