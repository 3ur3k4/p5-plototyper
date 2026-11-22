// ui の部品が受け取る選択肢の形。
import type { Component } from 'vue';

export interface SelectOption<V> {
  value: V;
  label: string;
  badge?: string;
}

export interface SegmentOption<V> {
  value: V;
  label: string;
  /** あればアイコンだけを表示し、label はツールチップに出す */
  icon?: Component;
}
