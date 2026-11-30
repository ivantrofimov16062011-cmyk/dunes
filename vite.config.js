import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

// убираем crossorigin у тегов — для запуска внутри приложения Electron
const noCrossorigin = () => ({
  name: 'no-crossorigin',
  transformIndexHtml: (html) => html.replace(/ crossorigin/g, ''),
});

export default defineConfig({
  base: './',
  plugins: [noCrossorigin()],
  resolve: { alias: { postprocessing: fileURLToPath(new URL('./src/fx/ppShim.js', import.meta.url)) } },
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  server: { host: true },
});
