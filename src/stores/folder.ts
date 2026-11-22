// スケッチのフォルダ: 選ぶ・読み取りの許可を取り直す・スケッチの一覧。ハンドルは IndexedDB に残す。

import { defineStore } from 'pinia';
import { ref, shallowRef } from 'vue';
import { getHandle, setHandle } from '@shared/handle-store';
import { listSketchNames, readPermission, requestReadPermission, type ReadPermission, type SketchRoot } from '@shared/folder';
import { useLogStore } from './log';

declare global {
  interface Window {
    showDirectoryPicker(options?: { id?: string; mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
  }
}

export const useFolderStore = defineStore('folder', () => {
  // ハンドルは Proxy に包むと使えなくなるので shallowRef に入れる
  const root = shallowRef<SketchRoot | null>(null);
  /** none は未選択 */
  const permission = ref<ReadPermission>('none');
  const sketches = ref<string[]>([]);

  async function refresh(): Promise<ReadPermission> {
    permission.value = root.value ? await readPermission(root.value) : 'none';
    sketches.value = permission.value === 'granted' && root.value ? await listSketchNames(root.value) : [];
    return permission.value;
  }

  async function use(handle: SketchRoot): Promise<void> {
    root.value = handle;
    await setHandle(handle);
    await refresh();
    useLogStore().info(`folder "${handle.name}": ${sketches.value.length} sketches`);
  }

  async function pick(): Promise<void> {
    try {
      await use(await window.showDirectoryPicker({ id: 'plototyper-sketches', mode: 'read' }));
    } catch (e) {
      const err = e as Error;
      if (err.name !== 'AbortError') useLogStore().error('pick failed:', `${err.name}: ${err.message}`);
    }
  }

  /** 読み取りの許可を求める（ボタンを押したときなど、ユーザーの操作の中で呼ぶ） */
  async function grant(): Promise<void> {
    if (!root.value) return;
    useLogStore().info('requestPermission →', await requestReadPermission(root.value));
    await refresh();
  }

  async function restore(): Promise<void> {
    root.value = (await getHandle()) ?? null;
    const state = await refresh();
    if (root.value) useLogStore().info(`restored folder "${root.value.name}", permission = ${state}`);
  }

  /** Service Worker が relay を頼んできたときに渡すフォルダ */
  const currentRoot = async (): Promise<SketchRoot | null> => root.value ?? (await getHandle()) ?? null;

  return { root, permission, sketches, refresh, use, pick, grant, restore, currentRoot };
});
