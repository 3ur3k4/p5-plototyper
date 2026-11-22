// 表示のズーム（スライダー）と FIT。用紙の向きとキャンバスの縦横が食い違うときは表示だけを 90 度回す。

import { fitScale, needsRotation } from '../shared/paper.js';

const RESIZE_DEBOUNCE_MS = 200;

export class ViewControl {
  /**
   * @param {{ show: (view: {scale: number, rotate: boolean}) => void,
   *           canvasSize: () => ({width: number, height: number} | null),
   *           viewSize: () => ({width: number, height: number}) }} target 表示する相手（SketchFrame）
   * @param {{ slider: HTMLInputElement, value: HTMLElement, fit: HTMLButtonElement }} elements
   * @param {() => string} paperOrientation 今の用紙の向き
   */
  constructor(target, { slider, value, fit }, paperOrientation) {
    this.target = target;
    this.slider = slider;
    this.value = value;
    this.paperOrientation = paperOrientation;
    this.scale = Number(slider.value) / 100;
    slider.addEventListener('input', () => this.zoom(Number(slider.value) / 100));
    fit.addEventListener('click', () => this.fit());
    let timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.fit(), RESIZE_DEBOUNCE_MS);
    });
  }

  #rotate() {
    const size = this.target.canvasSize();
    return !!size && needsRotation(this.paperOrientation(), size.width, size.height);
  }

  /** 倍率を決めて表示する */
  zoom(scale) {
    this.scale = scale;
    this.target.show({ scale, rotate: this.#rotate() });
    this.value.textContent = `${Math.round(scale * 100)}%`;
    this.slider.value = String(Math.round(scale * 100));
  }

  /** 表示する領域に収まる倍率にする */
  fit() {
    const size = this.target.canvasSize();
    if (!size) return;
    const view = this.target.viewSize();
    const scale = fitScale({ ...size, viewWidth: view.width, viewHeight: view.height, rotate: this.#rotate() });
    if (scale !== null) this.zoom(scale);
  }
}
