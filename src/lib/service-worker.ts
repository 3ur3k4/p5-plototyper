// Service Worker の登録と、SW からの relay 要求（ページがフォルダを読んで返す）への応答。

import { READ_FILE } from '@shared/protocol';
import { assertReadable, readFile, type SketchRoot } from '@shared/folder';

/** SW を登録し、このページが制御されるまで待つ */
export async function startServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!('serviceWorker' in navigator)) throw new Error('Service Worker is not available');
  // 開発サーバでは sw.ts を、ビルドしたものでは sw.js を読む（どちらも module として登録する）
  const url = import.meta.env.DEV ? './sw.ts' : './sw.js';
  const reg = await navigator.serviceWorker.register(url, { scope: './', type: 'module' });
  await navigator.serviceWorker.ready;
  if (!navigator.serviceWorker.controller) {
    await new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
  }
  return reg;
}

/** SW からの読み取り要求に答える。getRoot は、いま使っているフォルダを返す */
export function answerRelayRequests(getRoot: () => Promise<SketchRoot | null>): void {
  navigator.serviceWorker.addEventListener('message', async (event: MessageEvent) => {
    if (event.data?.type !== READ_FILE) return;
    const [port] = event.ports;
    try {
      const root = await getRoot();
      if (!root) throw new DOMException('no folder selected', 'InvalidStateError');
      await assertReadable(root, 'page');
      const { body, lastModified } = await readFile(root, event.data.segments);
      port.postMessage({ ok: true, body, lastModified }, [body]);
    } catch (e) {
      const err = e as Error;
      port.postMessage({ ok: false, name: err.name, error: err.message });
    }
  });
}
