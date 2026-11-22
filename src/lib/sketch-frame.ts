// スケッチを動かす iframe と、その中のブリッジとのやりとり。
// メッセージの形は public/bridge/sketch-bridge.js の先頭のコメントを参照。

import { SEED_PARAM } from '@shared/protocol';
import type { CanvasSize, Orientation } from '@shared/paper';

const MSG = {
  capture: 'plototyper:capture',
  ready: 'plototyper:ready',
  svg: 'plototyper:svg',
  captureError: 'plototyper:capture-error',
  sketchError: 'plototyper:sketch-error',
} as const;

const CAPTURE_TIMEOUT_MS = 30000;

/** ブリッジが返す、スケッチの状態（p5 の mode など）。中身は記録に出すだけなので形を決めない */
export type BridgeInfo = Record<string, unknown>;

export interface CaptureOptions {
  /** instance mode のスケッチで、記録の間だけ global の名前を用意する（既定 true） */
  instanceShim?: boolean;
}

export interface CapturedSvg {
  svg: string;
  ms: number;
  target: string;
  instanceShim: number | false;
  info: BridgeInfo;
}

export interface CapturedPng {
  blob: Blob;
  width: number;
  height: number;
  /** キャンバスの実際の画素数 / width（pixelDensity） */
  density: number;
}

interface SvgMessage extends CapturedSvg {
  type: typeof MSG.svg;
  id: number;
}

interface CaptureErrorMessage {
  type: typeof MSG.captureError;
  id: number;
  error: string;
  info?: BridgeInfo;
}

type BridgeMessage =
  | { type: typeof MSG.ready; info: BridgeInfo }
  | { type: typeof MSG.sketchError; message: string }
  | SvgMessage
  | CaptureErrorMessage;

export interface SketchFrameHandlers {
  onReady?: (info: BridgeInfo) => void;
  onSketchError?: (message: string) => void;
  /** キャンバスの大きさが決まった（かもしれない）ときに呼ぶ。表示の倍率を合わせ直すため */
  onLayout?: () => void;
}

/**
 * 前身と同じ形の URL に、乱数のシードを足したもの:
 * ./sketches/<name>/main.html?width=&height=&layoutOrientation=&plototyperSeed=
 */
export function sketchUrl(
  name: string,
  { width, height, layoutOrientation, seed }: { width: number | string; height: number | string; layoutOrientation: Orientation | string; seed?: number | null },
): string {
  const q = new URLSearchParams({ width: String(width), height: String(height), layoutOrientation });
  if (seed !== undefined && seed !== null) q.set(SEED_PARAM, String(seed));
  return `./sketches/${encodeURIComponent(name)}/main.html?${q}`;
}

export class SketchFrame {
  private readonly pending = new Map<number, (msg: SvgMessage | CaptureErrorMessage) => void>();
  private nextId = 1;
  private readonly onReady: (info: BridgeInfo) => void;
  private readonly onSketchError: (message: string) => void;
  private readonly onLayout: () => void;

  constructor(private readonly frame: HTMLIFrameElement, { onReady, onSketchError, onLayout }: SketchFrameHandlers = {}) {
    this.onReady = onReady ?? (() => {});
    this.onSketchError = onSketchError ?? (() => {});
    this.onLayout = onLayout ?? (() => {});
    window.addEventListener('message', (event) => this.receive(event));
    frame.addEventListener('load', () => this.styleFrame());
  }

  load(url: string): void {
    this.frame.src = url;
  }

  /** スケッチのキャンバス（無ければ null）。p5 が作ったメインのキャンバスを優先する */
  canvas(): HTMLCanvasElement | null {
    const doc = this.frame.contentDocument;
    return doc?.querySelector<HTMLCanvasElement>('canvas.p5Canvas') ?? doc?.querySelector<HTMLCanvasElement>('canvas') ?? null;
  }

  /** キャンバスの CSS 上の大きさ（p5 の width / height）。transform の影響は受けない */
  canvasSize(): CanvasSize | null {
    const canvas = this.canvas();
    if (!canvas?.offsetWidth || !canvas.offsetHeight) return null;
    return { width: canvas.offsetWidth, height: canvas.offsetHeight };
  }

  /** 表示する領域の大きさ */
  viewSize(): CanvasSize {
    return { width: this.frame.clientWidth, height: this.frame.clientHeight };
  }

  /** 表示だけを拡大縮小・回転する（スケッチには触らない） */
  show({ scale, rotate }: { scale: number; rotate: boolean }): void {
    const canvas = this.canvas();
    if (canvas) canvas.style.transform = `scale(${scale})${rotate ? ' rotate(90deg)' : ''}`;
  }

  /**
   * 今のキャンバスの絵を、width × height px の PNG にする（表示の拡大・回転は含まない）。
   * pixelDensity が 1 でない（高解像度の画面）ときは、width × height に縮小する。
   */
  async capturePng(): Promise<CapturedPng> {
    const canvas = this.canvas();
    const size = this.canvasSize();
    if (!canvas || !size) throw new Error('png: no sketch canvas');
    const { width, height } = size;
    const density = canvas.width / width;
    let source = canvas;
    if (canvas.width !== width || canvas.height !== height) {
      source = Object.assign(document.createElement('canvas'), { width, height });
      const ctx = source.getContext('2d');
      if (!ctx) throw new Error('png: no 2d context');
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, width, height);
    }
    const blob = await new Promise<Blob>((resolve, reject) =>
      source.toBlob((b) => (b ? resolve(b) : reject(new Error('png: toBlob failed'))), 'image/png'));
    return { blob, width, height, density };
  }

  /** ブリッジに 1 回記録させ、SVG を受け取る */
  captureSvg(options: CaptureOptions = {}): Promise<CapturedSvg> {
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
      this.frame.contentWindow?.postMessage({ type: MSG.capture, id, options }, location.origin);
    });
  }

  private styleFrame(): void {
    const doc = this.frame.contentDocument;
    if (!doc?.head) return;
    const style = doc.createElement('style');
    // 前身と同じく、キャンバスを中央に置き、中心を軸に拡大縮小・回転する。
    // iframe の中にはページのトークンが届かないので、ここだけは値を直接書く。
    style.textContent =
      'html,body{margin:0;overflow:hidden;background:transparent}' +
      'body{display:flex;align-items:center;justify-content:center;height:100vh}' +
      // 用紙の境目が地の色に紛れないよう、細い枠と影を付ける（表示だけ。PNG には入らない）
      'canvas{transform-origin:center center;flex:none;background:#fff;' +
      'box-shadow:0 0 0 1px rgba(0,0,0,.14),0 4px 16px rgba(0,0,0,.18)}';
    doc.head.append(style);
    this.onLayout();
  }

  private receive(event: MessageEvent): void {
    if (event.origin !== location.origin || event.source !== this.frame.contentWindow) return;
    const msg = event.data as BridgeMessage | null;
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
