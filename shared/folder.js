// 選んだフォルダ（FileSystemDirectoryHandle）からファイルを読む。ページと Service Worker の両方から使う。

/** 読み取りの許可の状態（queryPermission が無い OPFS などは granted 扱い） */
export async function readPermission(root) {
  return typeof root.queryPermission === 'function' ? root.queryPermission({ mode: 'read' }) : 'granted';
}

/** 許可が granted でなければ NotAllowedError を投げる */
export async function assertReadable(root, where) {
  const state = await readPermission(root);
  if (state !== 'granted') {
    throw new DOMException(`permission is "${state}" in the ${where}`, 'NotAllowedError');
  }
}

/** 見つからないことを表す例外か（パスの途中がファイルだった場合も含む） */
export const isNotFound = (e) => e?.name === 'NotFoundError' || e?.name === 'TypeMismatchError';

/**
 * root からの相対パス（区切り済み）のファイルを読む。
 * @param {FileSystemDirectoryHandle} root
 * @param {string[]} segments
 * @returns {Promise<{ body: ArrayBuffer, lastModified: number }>}
 */
export async function readFile(root, segments) {
  let dir = root;
  for (const name of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(name);
  const file = await (await dir.getFileHandle(segments.at(-1))).getFile();
  return { body: await file.arrayBuffer(), lastModified: file.lastModified };
}

/** 直下のフォルダのうち、marker（既定 main.html）を持つものの名前を並べる */
export async function listSketchNames(root, marker = 'main.html') {
  const names = [];
  for await (const [name, handle] of root.entries()) {
    if (handle.kind !== 'directory') continue;
    try {
      await handle.getFileHandle(marker);
      names.push(name);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }
  return names.sort((a, b) => a.localeCompare(b));
}
