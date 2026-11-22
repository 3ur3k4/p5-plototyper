// ページと Service Worker の間のメッセージ（ブリッジは classic script なので自分で同じ文字列を持つ）

/** SW → ページ: ファイルを読んで MessagePort に返してほしい */
export const READ_FILE = 'plototyper:read-file';

/** SW の読み方の設定（IndexedDB の config/readMode） */
export const READ_MODES = ['auto', 'direct', 'relay'];
export const DEFAULT_READ_MODE = 'auto';
