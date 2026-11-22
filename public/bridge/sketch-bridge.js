// Plototyper スケッチブリッジ
//
// Service Worker がスケッチの HTML の <head> の先頭に差し込む。スケッチのファイルは変えない。
// 親ページ（Plototyper）からの合図で、p5.plotSvg の記録を 1 回だけ行い、SVG 文字列を返す:
//   begin(対象, …) → redraw() を 1 回 → end
//
// 対応する p5.plotSvg:
//   v0.1.x: beginRecordSVG / endRecordSVG（end は文字列を返さず必ずダウンロードする）
//           → end の間だけ Blob とリンクの click を差し替えて、文字列を同期で受け取る
//   v0.3.x: beginRecordSvg(target, null) / endRecordSvg() が文字列を返す
//
// スケッチ自身が draw() の中で呼ぶ begin / end は、ブリッジが記録を握るために
// 「対象を覚えるだけ」の no-op にする（毎フレームの多重の差し替えと、勝手なダウンロードを防ぐ）。
//
// 乱数の固定: URL に plototyperSeed=<整数> があれば（名前は shared/protocol.js の SEED_PARAM と同じ）、
//   - setup() の前に randomSeed と noiseSeed を入れる（読み込み直しても同じ絵になる）
//   - 最初の draw() と、記録のための redraw() の前に randomSeed を入れ直す（画面と SVG が一致する）
//   スケッチ自身が randomSeed / noiseSeed を呼んだら、そちらを優先して draw() の前には入れ直さない。
//   Math.random() を直接使う部分は固定できない。
//
// 親とのやりとり（同一オリジンの postMessage）:
//   親 → iframe: { type: 'plototyper:capture', id, options? }
//   iframe → 親: { type: 'plototyper:ready', info }
//                { type: 'plototyper:svg', id, svg, info } / { type: 'plototyper:capture-error', id, error, info }
//                { type: 'plototyper:sketch-error', message }
(() => {
  'use strict';
  if (window.__plototyperBridge) return;

  const instances = [];
  let lastTarget = null; // スケッチが begin に渡した対象（instance mode の手がかり）
  let capturing = false;
  let wrapped = false;
  let suppressed = { begin: 0, end: 0, pause: 0 };
  const real = {};

  const post = (msg) => {
    if (window.parent !== window) window.parent.postMessage(msg, location.origin);
  };

  // --- 乱数の固定 ---

  const SEED_PARAM = 'plototyperSeed';

  function readSeed() {
    const raw = new URLSearchParams(location.search).get(SEED_PARAM);
    if (raw === null || !/^\d+$/.test(raw)) return null;
    return Number(raw) >>> 0;
  }

  const seeder = {
    seed: readSeed(),
    sketchCalled: { randomSeed: false, noiseSeed: false },
    original: {},
    reseedBeforeDraw: false,

    /** p5 の randomSeed / noiseSeed を包み、スケッチが自分で呼んだかを覚える（instance を作る前に行う） */
    wrap(p5) {
      for (const name of ['randomSeed', 'noiseSeed']) {
        const original = p5.prototype[name];
        this.original[name] = original;
        const called = this.sketchCalled;
        p5.prototype[name] = function plototyperSeedWrapper(...args) {
          called[name] = true;
          return original.apply(this, args);
        };
      }
    },

    /** setup() の前: 乱数とノイズの両方を固定する */
    onInit(inst) {
      if (this.seed === null) return;
      this.original.randomSeed.call(inst, this.seed);
      this.original.noiseSeed.call(inst, this.seed);
      this.reseedBeforeDraw = true; // 最初の draw() の前にも入れ直す
    },

    /** draw() の直前（p5 の pre フック）: 頼まれていれば randomSeed を入れ直す */
    onPreDraw(inst) {
      if (!this.reseedBeforeDraw) return;
      this.reseedBeforeDraw = false;
      if (!inst || this.seed === null || this.sketchCalled.randomSeed) return;
      this.original.randomSeed.call(inst, this.seed);
    },

    armForNextDraw() {
      this.reseedBeforeDraw = true;
    },

    info() {
      return { seed: this.seed, sketchCalled: { ...this.sketchCalled } };
    },
  };

  // --- p5 の instance を集める（global / instance どちらでも constructor で init フックが走る） ---

  function hookP5(p5) {
    if (!p5 || !p5.prototype || p5.__plototyperHooked) return;
    p5.__plototyperHooked = true;
    seeder.wrap(p5);
    p5.prototype.registerMethod('init', function () {
      instances.push(this);
      seeder.onInit(this);
      wrapPlotSvg();
    });
    // p5 は global mode では pre フックを window を this にして呼ぶので、instance に引き直す
    p5.prototype.registerMethod('pre', function () {
      seeder.onPreDraw(this === window ? liveInstance() : this);
    });
  }

  if (window.p5) {
    hookP5(window.p5);
  } else {
    // p5.js（UMD）は window.p5 = … で自分を公開する。その瞬間にフックを入れる。
    let value;
    Object.defineProperty(window, 'p5', {
      configurable: true,
      enumerable: true,
      get: () => value,
      set: (v) => {
        Object.defineProperty(window, 'p5', { value: v, writable: true, configurable: true, enumerable: true });
        value = v;
        hookP5(v);
      },
    });
  }

  // --- p5.plotSvg の記録関数を握る ---

  // p5.plotSvg の版ごとの関数名。新しい版の形はここに足す（先にあるものを優先）。
  const PLOT_SVG_STYLES = [
    { style: 'v0.3', names: { begin: 'beginRecordSvg', end: 'endRecordSvg', pause: 'pauseRecordSvg', isRecording: 'isRecordingSvg' } },
    { style: 'v0.1', names: { begin: 'beginRecordSVG', end: 'endRecordSVG', pause: 'pauseRecordSVG', isRecording: 'isRecordingSVG' } },
  ];

  function plotApi() {
    const lib = window.p5plotSvg;
    if (!lib) return null;
    const found = PLOT_SVG_STYLES.find(({ names }) => typeof lib[names.begin] === 'function');
    if (!found) return null;
    const { style, names } = found;
    return {
      version: lib.VERSION ?? '?',
      style,
      begin: lib[names.begin],
      end: lib[names.end],
      pause: lib[names.pause],
      isRecording: lib[names.isRecording],
      globals: names,
    };
  }

  function wrapPlotSvg() {
    if (wrapped) return;
    const api = plotApi();
    if (!api) return;
    wrapped = true;
    Object.assign(real, api);
    const g = api.globals;
    window[g.begin] = function plototyperBegin(target) {
      if (target) lastTarget = target;
      if (capturing) return; // ブリッジが既に begin 済み
      suppressed.begin++;
    };
    window[g.end] = function plototyperEnd() {
      if (!capturing) suppressed.end++;
      return null;
    };
    if (typeof api.pause === 'function') {
      window[g.pause] = function plototyperPause(b) {
        if (capturing) return api.pause.call(window.p5plotSvg, b); // 記録中の一時停止は尊重する
        suppressed.pause++;
      };
    }
  }

  // --- 記録 ---

  function liveInstance() {
    if (window.p5?.instance) return window.p5.instance;
    return instances.find((p) => p._setupDone && !p._isRemoved) ?? instances[0] ?? null;
  }

  function info() {
    const inst = liveInstance();
    const api = real.begin ? real : plotApi();
    return {
      mode: inst ? (inst._isGlobal ? 'global' : 'instance') : 'unknown',
      instances: instances.length,
      setupDone: !!inst?._setupDone,
      looping: inst ? inst.isLooping() : null,
      frameCount: inst?.frameCount ?? null,
      width: inst?.width ?? null,
      height: inst?.height ?? null,
      plotSvg: api ? `${api.style} (VERSION ${api.version})` : null,
      sketchCalledBegin: !!lastTarget,
      suppressed: { ...suppressed },
      random: seeder.info(),
    };
  }

  // v0.1 の endRecordSVG を、ダウンロードさせずに呼んで文字列を受け取る
  function endV01() {
    const RealBlob = window.Blob;
    const realClick = HTMLAnchorElement.prototype.click;
    let text = null;
    window.Blob = function PlototyperBlob(parts, opts) {
      if (opts?.type === 'image/svg+xml' && text === null) text = parts.map(String).join('');
      return new RealBlob(parts, opts);
    };
    window.Blob.prototype = RealBlob.prototype;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download && this.href.startsWith('blob:')) return; // SVG のダウンロードだけ止める
      return realClick.call(this);
    };
    try {
      real.end.call(window.p5plotSvg);
    } finally {
      window.Blob = RealBlob;
      HTMLAnchorElement.prototype.click = realClick;
    }
    if (text === null) throw new Error('p5.plotSvg did not produce an SVG');
    return text;
  }

  function endRecording() {
    return real.style === 'v0.1' ? endV01() : real.end.call(window.p5plotSvg);
  }

  function capture(options = {}) {
    wrapPlotSvg();
    if (!real.begin) throw new Error('p5.plotSvg is not loaded in this sketch');
    const inst = liveInstance();
    if (!inst) throw new Error('p5 instance not found');
    if (!inst._setupDone) throw new Error('p5 setup() has not finished yet');

    // 対象: スケッチが begin に渡したもの → global なら window → instance そのもの
    const target = lastTarget ?? (inst._isGlobal ? window : inst);

    // ブリッジより前に誰かが begin していたら、黙って閉じる（差し替えを戻す）
    if (real.isRecording?.call(window.p5plotSvg)) endRecording();

    // p5.plotSvg 0.1.x は global mode を前提にしている箇所がある:
    //   - arc() / bezierDetail() で p5.instance._renderer を読む（instance mode では null）
    //   - arc() の既定引数や shape の種類の判定で OPEN / CLOSE / RGB などの定数を素の名前で読む
    // instance mode のときだけ、記録の間これらを window に置き、終わったら消す。
    const shim = options.instanceShim !== false && !inst._isGlobal;
    const shimmed = [];
    if (shim) {
      if (!window.p5.instance) {
        window.p5.instance = inst;
        shimmed.push('p5.instance');
      }
      for (const key of Object.keys(window.p5.prototype)) {
        if (!/^[A-Z][A-Z0-9_]*$/.test(key) || key in window) continue;
        const value = window.p5.prototype[key];
        if (typeof value === 'function') continue;
        window[key] = value;
        shimmed.push(key);
      }
    }
    const unshim = () => {
      for (const key of shimmed) {
        if (key === 'p5.instance') window.p5.instance = null;
        else delete window[key];
      }
    };

    const t0 = performance.now();
    capturing = true;
    let svg = null;
    try {
      real.begin.call(window.p5plotSvg, target, real.style === 'v0.3' ? null : 'plototyper.svg');
      seeder.armForNextDraw();
      inst.redraw();
    } finally {
      try {
        svg = endRecording();
      } finally {
        capturing = false;
        unshim();
      }
    }
    return {
      svg,
      ms: performance.now() - t0,
      target: target === window ? 'window' : 'instance',
      instanceShim: shim ? shimmed.length : false,
    };
  }

  // --- 親との通信 ---

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || event.origin !== location.origin) return;
    const msg = event.data;
    if (msg?.type !== 'plototyper:capture') return;
    try {
      const result = capture(msg.options);
      post({ type: 'plototyper:svg', id: msg.id, ...result, info: info() });
    } catch (e) {
      post({ type: 'plototyper:capture-error', id: msg.id, error: `${e.name}: ${e.message}`, stack: e.stack, info: info() });
    }
  });

  window.addEventListener('error', (e) => post({ type: 'plototyper:sketch-error', message: `${e.message} (${e.filename}:${e.lineno})` }));
  window.addEventListener('unhandledrejection', (e) => post({ type: 'plototyper:sketch-error', message: String(e.reason) }));

  // setup() が終わったら ready を送る
  let tries = 0;
  const poll = setInterval(() => {
    wrapPlotSvg();
    const inst = liveInstance();
    if (inst?._setupDone) {
      clearInterval(poll);
      post({ type: 'plototyper:ready', info: info() });
    } else if (++tries > 300) {
      clearInterval(poll);
      post({ type: 'plototyper:sketch-error', message: 'p5 setup() did not finish within 30 s', info: info() });
    }
  }, 100);

  window.__plototyperBridge = { capture, info };
})();
