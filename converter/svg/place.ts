// 作品を用紙の上に置く計算。作品を余白の内側に縦横比を保って収め、中央に置く。
// 座標は作品の px のまま残し、用紙は <svg> の width / height と viewBox で表す。

import type { Frame } from './clip';
import type { Matrix } from './geometry';

export interface PaperMm {
  width: number;
  height: number;
}

export interface Placement {
  /** 回したあとの作品の枠（作品の px） */
  art: Frame;
  /** 作品の px → 用紙の座標系（作品の px）への変換。回さないときは単位行列 */
  matrix: Matrix;
  /** 作品 1 px あたりの mm */
  mmPerPx: number;
  /** 用紙全体を表す viewBox（作品の px） */
  viewBox: [x: number, y: number, width: number, height: number];
  paper: PaperMm;
}

/**
 * @param frame 作品の枠（作品の px）
 * @param rotate 作品を 90 度（時計回り、画面の表示と同じ向き）回して置くか
 * @returns 余白が大きすぎて置けないときは null
 */
export function placeOnPaper(frame: Frame, paper: PaperMm, marginMm: number, rotate: boolean): Placement | null {
  const [w, h] = rotate ? [frame.height, frame.width] : [frame.width, frame.height];
  const [aw, ah] = [paper.width - 2 * marginMm, paper.height - 2 * marginMm];
  if (!(w > 0 && h > 0 && aw > 0 && ah > 0)) return null;
  const k = Math.min(aw / w, ah / h);
  const [ox, oy] = [(paper.width - w * k) / 2, (paper.height - h * k) / 2];
  // 時計回りに 90 度: (x, y) → (-y, x)。回したあとの枠の左上を、元の枠の左上にそろえる（元の左上は右上に行く）
  const matrix: Matrix = rotate
    ? { a: 0, b: 1, c: -1, d: 0, e: frame.x + frame.y + frame.height, f: frame.y - frame.x }
    : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  return {
    art: { x: frame.x, y: frame.y, width: w, height: h },
    matrix,
    mmPerPx: k,
    viewBox: [frame.x - ox / k, frame.y - oy / k, paper.width / k, paper.height / k],
    paper,
  };
}
