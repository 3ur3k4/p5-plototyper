// 変換器（WebAssembly）は、初めて使うときに読み込む。

import type { Converter } from '@converter/index';

let ready: Promise<Converter> | null = null;

export const loadConverter = (): Promise<Converter> => (ready ??= import('@converter/index').then((m) => m.loadConverter()));
