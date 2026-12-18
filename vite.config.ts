/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { pwa } from './build/pwa-plugin';

// Base path: BASE_PATH env (e.g. /play/laser-mirrors/). Defaults to "/".
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [pwa('laser-mirrors')],
  server: { host: '127.0.0.1', port: 5471, strictPort: true },
  test: { testTimeout: 120000 },
  preview: { host: '127.0.0.1', port: 5472, strictPort: true },
});
