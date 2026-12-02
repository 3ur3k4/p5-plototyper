// 用紙・DPI・向きからキャンバスの px を決める計算と、表示の回転の判定（前身 renderer.js の計算を移したもの）。
// DOM に依存しない純関数だけを置く。

/** 用紙サイズ [短辺, 長辺]（mm）。並びは画面の選択肢の順 */
export const PAPER_SIZES = Object.freeze({
  A0: [841, 1189], A1: [594, 841], A2: [420, 594], A3: [297, 420], A4: [210, 297], A5: [148, 210], A6: [105, 148],
  B0: [1030, 1456], B1: [728, 1030], B2: [515, 728], B3: [364, 515], B4: [257, 364], B5: [182, 257], B6: [128, 182],
  postcard: [100, 148],
} as const satisfies Record<string, readonly [number, number]>);

export type PaperName = keyof typeof PAPER_SIZES;

/** 用紙サイズの「カスタム」（用紙の mm、またはキャンバスの px を手で決めている状態） */
export const CUSTOM_PAPER = '';
export type PaperChoice = PaperName | typeof CUSTOM_PAPER;

export const ORIENTATIONS = ['portrait', 'landscape'] as const;
export type Orientation = (typeof ORIENTATIONS)[number];

export interface PageSettings {
  paper: PaperChoice;
  dpi: number;
  /** 用紙の向き（表示の回転だけに使う） */
  paperOrientation: Orientation;
  /** レイアウトの向き（キャンバスの縦横を決める。スケッチにも渡す） */
  layoutOrientation: Orientation;
  width: number;
  height: number;
  /** カスタムの用紙の大きさ [短辺, 長辺]（mm）。用紙サイズを選んでいるときは使わない */
  customMm: readonly [number, number];
}

export interface CanvasSize {
  width: number;
  height: number;
}

export const isPaperName = (v: unknown): v is PaperName => typeof v === 'string' && Object.hasOwn(PAPER_SIZES, v);
const isOrientation = (v: unknown): v is Orientation => ORIENTATIONS.includes(v as Orientation);

/** 前身と同じ丸め: Math.round(mm / 25.4 * dpi) */
export const mmToPx = (mm: number, dpi: number): number => Math.round((mm / 25.4) * dpi);

/** 画面の選択肢の表示: 「A4 (210x297mm)」 */
export const paperLabel = (name: PaperName): string => `${name} (${PAPER_SIZES[name][0]}x${PAPER_SIZES[name][1]}mm)`;

/** 短辺と長辺の順に並べる */
const sorted = (a: number, b: number): [number, number] => (a <= b ? [a, b] : [b, a]);

/** 用紙の [短辺, 長辺]（mm）。カスタムなら customMm、不明な用紙なら null */
function paperSides(paper: string, customMm?: readonly [number, number]): readonly [number, number] | null {
  if (isPaperName(paper)) return PAPER_SIZES[paper];
  return paper === CUSTOM_PAPER && customMm ? customMm : null;
}

/**
 * キャンバスの width / height（px）。p5.js の width / height になる。
 * 向きは「レイアウトの向き」で決まり、用紙の向きは関係しない。
 * カスタムは customMm から計算する（渡さなければ null）。不明な用紙、DPI が正でないときも null。
 */
export function canvasSize({ paper, dpi, layoutOrientation, customMm }: { paper: string; dpi: number; layoutOrientation: string; customMm?: readonly [number, number] }): CanvasSize | null {
  const sides = paperSides(paper, customMm);
  if (!sides || !(dpi > 0)) return null;
  const [short, long] = sides;
  const portrait = layoutOrientation !== 'landscape';
  return { width: mmToPx(portrait ? short : long, dpi), height: mmToPx(portrait ? long : short, dpi) };
}

/** 用紙の向きとキャンバスの縦横が食い違うとき、表示だけを 90 度回す（前身と同じ判定）。正方形は回さない */
export function needsRotation(paperOrientation: Orientation, width: number, height: number): boolean {
  return paperOrientation === 'landscape' ? height > width : width > height;
}

/** 表示領域に収まる倍率。回すときは縦横を入れ替えて測る */
export function fitScale({ width, height, viewWidth, viewHeight, rotate }: CanvasSize & { viewWidth: number; viewHeight: number; rotate: boolean }): number | null {
  if (!(width > 0 && height > 0 && viewWidth > 0 && viewHeight > 0)) return null;
  const [w, h] = rotate ? [height, width] : [width, height];
  return Math.min(viewWidth / w, viewHeight / h);
}

/**
 * 用紙の大きさ（mm）。向きは「用紙の向き」に合わせる（横なら長辺が幅）。
 * 用紙の欄の表示と、SVG の後処理で作品を置く先に使う。
 */
export function paperMm({ paper, paperOrientation, customMm }: Pick<PageSettings, 'paper' | 'paperOrientation' | 'customMm'>): { width: number; height: number } {
  const [short, long] = paperSides(paper, customMm) ?? customMm;
  return paperOrientation === 'landscape' ? { width: long, height: short } : { width: short, height: long };
}

/**
 * 用紙の幅・高さ（mm、用紙の向きのまま）を手で決めたときの値。カスタムにして、用紙の向きを縦横に合わせる。
 * 渡さなかった辺は、いまの用紙の大きさのまま。
 */
export function customPaperFromMm(page: PageSettings, size: Partial<CanvasSize>): Pick<PageSettings, 'paper' | 'customMm' | 'paperOrientation'> {
  const now = paperMm(page);
  const [w, h] = [size.width ?? now.width, size.height ?? now.height];
  const paperOrientation: Orientation = w === h ? page.paperOrientation : w > h ? 'landscape' : 'portrait';
  return { paper: CUSTOM_PAPER, customMm: sorted(w, h), paperOrientation };
}

/**
 * キャンバスの px を手で決めたときの値（前身と同じく「カスタム」に戻す）。
 * 用紙は、その px を DPI で mm に直した大きさにし、レイアウトの向きを px の縦横に合わせる。
 * こうしておくと、DPI を変えても用紙の mm が保たれ、px を計算し直しても同じ px に戻る。
 */
export function customPaperFromPx(page: PageSettings, size: Partial<CanvasSize>): Pick<PageSettings, 'paper' | 'customMm' | 'layoutOrientation' | 'width' | 'height'> {
  const [w, h] = [size.width ?? page.width, size.height ?? page.height];
  const layoutOrientation: Orientation = w === h ? page.layoutOrientation : w > h ? 'landscape' : 'portrait';
  return { paper: CUSTOM_PAPER, customMm: sorted((w / page.dpi) * 25.4, (h / page.dpi) * 25.4), layoutOrientation, width: w, height: h };
}

/** 前身と同じ既定値（px は A4・200 dpi・縦の値） */
export const DEFAULT_PAGE: Readonly<PageSettings> = Object.freeze({
  paper: 'A4',
  dpi: 200,
  paperOrientation: 'portrait',
  layoutOrientation: 'portrait',
  width: 1654,
  height: 2339,
  customMm: PAPER_SIZES.A4,
});

/**
 * 保存されていた値を、使える値に直す（壊れた値や古い値は既定値に戻す）。
 * 用紙サイズが選ばれていれば、px はその用紙から計算し直す。
 */
export function normalizePage(saved: unknown = {}): PageSettings {
  const s = (saved ?? {}) as Partial<Record<keyof PageSettings, unknown>>;
  const positiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
  const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const mm = s.customMm;
  const page: PageSettings = {
    paper: s.paper === CUSTOM_PAPER || isPaperName(s.paper) ? s.paper : DEFAULT_PAGE.paper,
    dpi: typeof s.dpi === 'number' && Number.isFinite(s.dpi) && s.dpi > 0 ? s.dpi : DEFAULT_PAGE.dpi,
    paperOrientation: isOrientation(s.paperOrientation) ? s.paperOrientation : DEFAULT_PAGE.paperOrientation,
    layoutOrientation: isOrientation(s.layoutOrientation) ? s.layoutOrientation : DEFAULT_PAGE.layoutOrientation,
    width: positiveInt(s.width) ? s.width : DEFAULT_PAGE.width,
    height: positiveInt(s.height) ? s.height : DEFAULT_PAGE.height,
    customMm: DEFAULT_PAGE.customMm,
  };
  if (Array.isArray(mm) && mm.length === 2 && mm.every(positive)) page.customMm = sorted(mm[0], mm[1]);
  // 用紙の mm を持たない古い保存値のカスタムは、px を DPI で直した大きさを用紙とする（px はそのまま）
  else if (page.paper === CUSTOM_PAPER) {
    const { customMm, layoutOrientation } = customPaperFromPx(page, {});
    Object.assign(page, { customMm, layoutOrientation });
  }
  return { ...page, ...(canvasSize(page) ?? {}) };
}
