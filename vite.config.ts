import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

/* 打成單一傳統腳本，直接雙擊 app/index.html 就能開（file:// 不能載 ES module，本機也不開埠）。 */
export default defineConfig({
  plugins: [vue()],
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    outDir: 'app',
    emptyOutDir: false,
    lib: { entry: 'src/main.ts', name: 'Dash', formats: ['iife'], fileName: () => 'app.js', cssFileName: 'app' },
  },
});
