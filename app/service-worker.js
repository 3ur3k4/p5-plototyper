// Service Worker の登録と、SW からの relay 要求（ページがフォルダを読んで返す）への応答。

import { READ_FILE } from '../shared/protocol.js';
import { assertReadable, readFile } from '../shared/folder.js';

/**
 * SW を登録し、このページが制御されるまで待つ。
 * @returns {Promise<ServiceWorkerRegistration>}
 */
export async function startServiceWorker() {
  if (!('serviceWorker' in navigator)) throw new Error('Service Worker is not available');
  const reg = await navigator.serviceWorker.register('./sw.js', { scope: './', type: 'module' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }
  return reg;
}

/**
 * SW からの読み取り要求に答える。
 * @param {() => Promise<FileSystemDirectoryHandle | null>} getRoot いま使っているフォルダを返す
 */
export function answerRelayRequests(getRoot) {
  navigator.serviceWorker.addEventListener('message', async (event) => {
    if (event.data?.type !== READ_FILE) return;
    const [port] = event.ports;
    try {
      const root = await getRoot();
      if (!root) throw new DOMException('no folder selected', 'InvalidStateError');
      await assertReadable(root, 'page');
      const { body, lastModified } = await readFile(root, event.data.segments);
      port.postMessage({ ok: true, body, lastModified }, [body]);
    } catch (e) {
      port.postMessage({ ok: false, name: e.name, error: e.message });
    }
  });
}
