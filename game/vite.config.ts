import { defineConfig } from 'vite';
export default defineConfig({ base: './', build: { target: 'esnext', chunkSizeWarningLimit: 6000 }, server: { host: '127.0.0.1', port: 5199, strictPort: true, hmr: false, watch: { ignored: ['**/assets-src/**', '**/public/assets/**'] } }, optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] } });
