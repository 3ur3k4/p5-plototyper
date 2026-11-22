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
   * @param {{ onReady?: (info: object) => void, onSketchError?: (message: string) => void, onLayout?: () => void }} [handlers]
   */
  constructor(frame, { onReady, onSketchError, onLayout } = {}) {
    this.frame = frame;
    this.pending = new Map();
    this.nextId = 1;
    this.onReady = onReady ?? (() => {});
    this.onSketchError = onSketchError ?? (() => {});
    // キャンバスの大きさが決まった（かもしれない）ときに呼ぶ。表示の倍率を合わせ直すため
    this.onLayout = onLayout ?? (() => {});
    window.addEventListener('message', (event) => this.#receive(event));
    frame.addEventListener('load', () => this.#styleFrame());
  }

  load(url) {
    this.frame.src = url;
  }

  /** スケッチのキャンバス（無ければ null）。p5 が作ったメインのキャンバスを優先する */
  canvas() {
    const doc = this.frame.contentDocument;
    return doc?.querySelector('canvas.p5Canvas') ?? doc?.querySelector('canvas') ?? null;
  }

  /**
   * 今のキャンバスの絵を、width × height px の PNG にする（表示の拡大・回転は含まない）。
   * pixelDensity が 1 でない（高解像度の画面）ときは、width × height に縮小する。
   * @returns {Promise<{ blob: Blob, width: number, height: number, density: number }>}
   */
  async capturePng() {
    const canvas = this.canvas();
    const size = this.canvasSize();
    if (!canvas || !size) throw new Error('png: no sketch canvas');
    const { width, height } = size;
    const density = canvas.width / width;
    let source = canvas;
    if (canvas.width !== width || canvas.height !== height) {
      source = Object.assign(document.createElement('canvas'), { width, height });
      const ctx = source.getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, width, height);
    }
    const blob = await new Promise((resolve, reject) =>
      source.toBlob((b) => (b ? resolve(b) : reject(new Error('png: toBlob failed'))), 'image/png'));
    return { blob, width, height, density };
  }

  /** キャンバスの CSS 上の大きさ（p5 の width / height）。transform の影響は受けない */
  canvasSize() {
    const canvas = this.canvas();
    if (!canvas?.offsetWidth || !canvas.offsetHeight) return null;
    return { width: canvas.offsetWidth, height: canvas.offsetHeight };
  }

  /** 表示する領域の大きさ */
  viewSize() {
    return { width: this.frame.clientWidth, height: this.frame.clientHeight };
  }

  /** 表示だけを拡大縮小・回転する（スケッチには触らない） */
  show({ scale, rotate }) {
    const canvas = this.canvas();
    if (canvas) canvas.style.transform = `scale(${scale})${rotate ? ' rotate(90deg)' : ''}`;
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
    // 前身と同じく、キャンバスを中央に置き、中心を軸に拡大縮小・回転する
    style.textContent =
      'html,body{margin:0;overflow:hidden;background:transparent}' +
      'body{display:flex;align-items:center;justify-content:center;height:100vh}' +
      'canvas{transform-origin:center center;flex:none;background:#fff}';
    doc.head.append(style);
    this.onLayout();
  }

  #receive(event) {
    if (event.origin !== location.origin || event.source !== this.frame.contentWindow) return;
    const msg = event.data;
    switch (msg?.type) {
      case MSG.ready:
        this.onReady(msg.info);
        setTimeout(() => this.onLayout(), 0);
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
