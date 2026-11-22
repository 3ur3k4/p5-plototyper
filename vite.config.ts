// Vite の設定。GitHub Pages のサブパスでも動くように、base は相対にする。
// Service Worker（sw.ts）は scope を ./ にするため、ページと同じ階層に sw.js の名前で出力する。

import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';
import vue from '@vitejs/plugin-vue';

const path = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  base: './',
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path('./src'),
      '@shared': path('./shared'),
      '@converter': path('./converter'),
    },
  },
  css: { modules: { localsConvention: 'camelCaseOnly' } },
  build: {
    rolldownOptions: {
      input: { main: path('./index.html'), sw: path('./sw.ts') },
      output: { entryFileNames: (chunk) => (chunk.name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js') },
    },
  },
  server: { host: '127.0.0.1', port: 8765, strictPort: true },
  preview: { host: '127.0.0.1', port: 8766, strictPort: true },
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
  },
});
