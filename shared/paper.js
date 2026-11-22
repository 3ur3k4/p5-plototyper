// 用紙・DPI・向きからキャンバスの px を決める計算と、表示の回転の判定（前身 renderer.js の計算を移したもの）。
// DOM に依存しない純関数だけを置く。

/** 用紙サイズ [短辺, 長辺]（mm）。並びは画面の選択肢の順 */
export const PAPER_SIZES = Object.freeze({
  A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  B0: [1030, 1456], B1: [728, 1030], B2: [515, 728], B3: [364, 515], B4: [257, 364], B5: [182, 257], B6: [128, 182],
  postcard: [100, 148],
});

/** 用紙サイズの「カスタム」（width / height を手で決めている状態） */
export const CUSTOM_PAPER = '';

export const ORIENTATIONS = ['portrait', 'landscape'];

/** 前身と同じ既定値 */
export const DEFAULT_PAGE = Object.freeze({
  paper: 'A4',
  dpi: 200,
  paperOrientation: 'portrait',
  layoutOrientation: 'portrait',
});

/** 前身と同じ丸め: Math.round(mm / 25.4 * dpi) */
export const mmToPx = (mm, dpi) => Math.round((mm / 25.4) * dpi);

/** 画面の選択肢の表示: 「A4 (210x297mm)」 */
export const paperLabel = (name) => `${name} (${PAPER_SIZES[name][0]}x${PAPER_SIZES[name][1]}mm)`;

/**
 * キャンバスの width / height（px）。p5.js の width / height になる。
 * 向きは「レイアウトの向き」で決まり、用紙の向きは関係しない。
 * @returns {{width: number, height: number} | null} カスタムや不明な用紙、DPI が正でないときは null
 */
export function canvasSize({ paper, dpi, layoutOrientation }) {
  const size = PAPER_SIZES[paper];
  if (!size || !(dpi > 0)) return null;
  const [short, long] = size;
  const portrait = layoutOrientation !== 'landscape';
  return { width: mmToPx(portrait ? short : long, dpi), height: mmToPx(portrait ? long : short, dpi) };
}

/**
 * 用紙の向きとキャンバスの縦横が食い違うとき、表示だけを 90 度回す（前身と同じ判定）。
 * 正方形は回さない。
 */
export function needsRotation(paperOrientation, width, height) {
  return paperOrientation === 'landscape' ? height > width : width > height;
}

/**
 * 表示領域に収まる倍率。回すときは縦横を入れ替えて測る。
 * @returns {number | null}
 */
export function fitScale({ width, height, viewWidth, viewHeight, rotate }) {
  if (!(width > 0 && height > 0 && viewWidth > 0 && viewHeight > 0)) return null;
  const [w, h] = rotate ? [height, width] : [width, height];
  return Math.min(viewWidth / w, viewHeight / h);
}

/** 保存されていた値を、使える値に直す（壊れた値や古い値は既定値に戻す） */
export function normalizePage(saved = {}) {
  const pick = (value, ok, fallback) => (ok(value) ? value : fallback);
  return {
    paper: pick(saved.paper, (v) => v === CUSTOM_PAPER || v in PAPER_SIZES, DEFAULT_PAGE.paper),
    dpi: pick(saved.dpi, (v) => Number.isFinite(v) && v > 0, DEFAULT_PAGE.dpi),
    paperOrientation: pick(saved.paperOrientation, (v) => ORIENTATIONS.includes(v), DEFAULT_PAGE.paperOrientation),
    layoutOrientation: pick(saved.layoutOrientation, (v) => ORIENTATIONS.includes(v), DEFAULT_PAGE.layoutOrientation),
    width: pick(saved.width, (v) => Number.isInteger(v) && v > 0, undefined),
    height: pick(saved.height, (v) => Number.isInteger(v) && v > 0, undefined),
  };
}
