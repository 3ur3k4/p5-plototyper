// スケッチを動かす iframe と、その中のブリッジとのやりとり。
// メッセージの形は bridge/sketch-bridge.js の先頭のコメントを参照。

import { SEED_PARAM } from '../shared/protocol.js';

const MSG = {
  capture: 'plototyper:capture',
  ready: 'plototyper:ready',
  svg: 'plototyper:svg',
  captureError: 'plototyper:capture-error',
  sketchError: 'plototyper:sketch-error',
};

const CAPTURE_TIMEOUT_MS = 30000;

/**
 * 前身と同じ形の URL に、乱数のシードを足したもの:
 * ./sketches/<name>/main.html?width=&height=&layoutOrientation=&plototyperSeed=
 */
export function sketchUrl(name, { width, height, layoutOrientation, seed }) {
  const q = new URLSearchParams({ width, height, layoutOrientation });
  if (seed !== undefined && seed !== null) q.set(SEED_PARAM, String(seed));
  return `./sketches/${encodeURIComponent(name)}/main.html?${q}`;
}

export class SketchFrame {
  /**
   * @param {HTMLIFrameElement} frame
   * @param {{ onReady?: (info: object) => void, onSketchError?: (message: string) => void }} [handlers]
   */
  constructor(frame, { onReady, onSketchError } = {}) {
    this.frame = frame;
    this.pending = new Map();
    this.nextId = 1;
    this.onReady = onReady ?? (() => {});
    this.onSketchError = onSketchError ?? (() => {});
    window.addEventListener('message', (event) => this.#receive(event));
    frame.addEventListener('load', () => this.#styleFrame());
    window.addEventListener('resize', () => this.fit());
  }

  load(url) {
    this.frame.src = url;
  }

  /** キャンバスを枠に収める（表示だけ。スケッチには触らない） */
  fit() {
    const canvas = this.frame.contentDocument?.querySelector('canvas');
    if (!canvas?.offsetWidth || !canvas.offsetHeight) return;
    const s = Math.min(this.frame.clientWidth / canvas.offsetWidth, this.frame.clientHeight / canvas.offsetHeight);
    canvas.style.transform = `scale(${s})`;
  }

  /**
   * ブリッジに 1 回記録させ、SVG を受け取る。
   * @returns {Promise<{ svg: string, ms: number, target: string, instanceShim: number | false, info: object }>}
   */
  captureSvg(options = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('capture timed out'));
      }, CAPTURE_TIMEOUT_MS);
      this.pending.set(id, (msg) => {
        clearTimeout(timer);
        if (msg.type === MSG.svg) resolve(msg);
        else reject(Object.assign(new Error(msg.error), { info: msg.info }));
      });
      this.frame.contentWindow.postMessage({ type: MSG.capture, id, options }, location.origin);
    });
  }

  #styleFrame() {
    const doc = this.frame.contentDocument;
    if (!doc?.head) return;
    const style = doc.createElement('style');
    style.textContent = 'html,body{margin:0;overflow:hidden;background:#fff} canvas{transform-origin:0 0}';
    doc.head.append(style);
    this.fit();
  }

  #receive(event) {
    if (event.origin !== location.origin || event.source !== this.frame.contentWindow) return;
    const msg = event.data;
    switch (msg?.type) {
      case MSG.ready:
        this.onReady(msg.info);
        setTimeout(() => this.fit(), 0);
        break;
      case MSG.sketchError:
        this.onSketchError(msg.message);
        break;
      case MSG.svg:
      case MSG.captureError:
        this.pending.get(msg.id)?.(msg);
        this.pending.delete(msg.id);
        break;
    }
  }
}
