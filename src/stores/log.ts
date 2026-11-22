// 動作の記録（開発者向けの Console に出す）。console にも同じ内容を出す。

import { defineStore } from 'pinia';
import { ref } from 'vue';

const MAX_LINES = 500;

export type LogLevel = 'info' | 'error';

export interface LogLine {
  id: number;
  time: string;
  level: LogLevel;
  text: string;
}

const format = (args: unknown[]): string => args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ');

export const useLogStore = defineStore('log', () => {
  const lines = ref<LogLine[]>([]);
  const hasError = ref(false);
  let nextId = 1;

  function push(level: LogLevel, args: unknown[]): void {
    lines.value.push({ id: nextId++, time: new Date().toLocaleTimeString(), level, text: format(args) });
    if (lines.value.length > MAX_LINES) lines.value.splice(0, lines.value.length - MAX_LINES);
    if (level === 'error') hasError.value = true;
    (level === 'error' ? console.warn : console.log)('[plototyper]', ...args);
  }

  return {
    lines,
    hasError,
    info: (...args: unknown[]) => push('info', args),
    error: (...args: unknown[]) => push('error', args),
    clear(): void {
      lines.value = [];
      hasError.value = false;
    },
  };
});
