// 表示のズームと FIT。用紙の向きとキャンバスの縦横が食い違うときは、表示だけを 90 度回す。

import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import { fitScale, needsRotation } from '@shared/paper';
import { usePageStore } from './page';
import { useSketchStore } from './sketch';

export const ZOOM_MIN = 0.02;
export const ZOOM_MAX = 2;

export const useViewStore = defineStore('view', () => {
  const scale = ref(1);
  const rotate = ref(false);
  const sketch = useSketchStore();
  const pageStore = usePageStore();

  function rotateNow(): boolean {
    const size = sketch.frame?.canvasSize();
    return !!size && needsRotation(pageStore.page.paperOrientation, size.width, size.height);
  }

  function zoom(value: number): void {
    scale.value = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, value));
    rotate.value = rotateNow();
    sketch.frame?.show({ scale: scale.value, rotate: rotate.value });
  }

  function fit(): void {
    const f = sketch.frame;
    const size = f?.canvasSize();
    if (!f || !size) return;
    const view = f.viewSize();
    const s = fitScale({ ...size, viewWidth: view.width, viewHeight: view.height, rotate: rotateNow() });
    if (s !== null) zoom(s);
  }

  sketch.onLayout(fit);
  watch(() => pageStore.page.paperOrientation, fit);

  return { scale, rotate, zoom, fit };
});
