// ページと Service Worker の間のメッセージ（ブリッジは classic script なので自分で同じ文字列を持つ）

/** SW → ページ: ファイルを読んで MessagePort に返してほしい */
export const READ_FILE = 'plototyper:read-file';

/** スケッチの URL に付ける乱数のシードの名前（bridge/sketch-bridge.js も同じ名前を読む） */
export const SEED_PARAM = 'plototyperSeed';

/** 新しいシード（32 bit の符号なし整数） */
export const newSeed = (): number => crypto.getRandomValues(new Uint32Array(1))[0];

/** SW の読み方の設定（IndexedDB の config/readMode） */
export const READ_MODES = ['auto', 'direct', 'relay'] as const;
export type ReadMode = (typeof READ_MODES)[number];
export const DEFAULT_READ_MODE: ReadMode = 'auto';
export const isReadMode = (v: unknown): v is ReadMode => READ_MODES.includes(v as ReadMode);
