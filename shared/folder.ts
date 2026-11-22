// 選んだフォルダ（FileSystemDirectoryHandle）からファイルを読む。ページと Service Worker の両方から使う。

/** 読み取りの許可の状態。queryPermission は Chromium の拡張で、型定義に無いので自分で書く */
export type ReadPermission = PermissionState | 'none';

interface PermissionQueryable {
  queryPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor: { mode: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

export type SketchRoot = FileSystemDirectoryHandle & PermissionQueryable;

export interface FileBody {
  body: ArrayBuffer;
  lastModified: number;
}

/** 読み取りの許可の状態（queryPermission が無い OPFS などは granted 扱い） */
export async function readPermission(root: SketchRoot): Promise<PermissionState> {
  return typeof root.queryPermission === 'function' ? root.queryPermission({ mode: 'read' }) : 'granted';
}

/** 許可を求める（ユーザーの操作の中で呼ぶ）。requestPermission が無ければ今の状態を返す */
export async function requestReadPermission(root: SketchRoot): Promise<PermissionState> {
  return typeof root.requestPermission === 'function' ? root.requestPermission({ mode: 'read' }) : readPermission(root);
}

/** 許可が granted でなければ NotAllowedError を投げる */
export async function assertReadable(root: SketchRoot, where: string): Promise<void> {
  const state = await readPermission(root);
  if (state !== 'granted') {
    throw new DOMException(`permission is "${state}" in the ${where}`, 'NotAllowedError');
  }
}

/** 見つからないことを表す例外か（パスの途中がファイルだった場合も含む） */
export const isNotFound = (e: unknown): boolean => {
  const name = (e as { name?: string } | null)?.name;
  return name === 'NotFoundError' || name === 'TypeMismatchError';
};

/** root からの相対パス（区切り済み）のファイルを読む */
export async function readFile(root: FileSystemDirectoryHandle, segments: string[]): Promise<FileBody> {
  let dir = root;
  for (const name of segments.slice(0, -1)) dir = await dir.getDirectoryHandle(name);
  const file = await (await dir.getFileHandle(segments.at(-1) ?? '')).getFile();
  return { body: await file.arrayBuffer(), lastModified: file.lastModified };
}

/** 直下のフォルダのうち、marker（既定 main.html）を持つものの名前を並べる */
export async function listSketchNames(root: FileSystemDirectoryHandle, marker = 'main.html'): Promise<string[]> {
  const names: string[] = [];
  for await (const [name, handle] of root.entries()) {
    if (handle.kind !== 'directory') continue;
    try {
      await (handle as FileSystemDirectoryHandle).getFileHandle(marker);
      names.push(name);
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  }
  return names.sort((a, b) => a.localeCompare(b));
}
