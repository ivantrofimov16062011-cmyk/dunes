import { defineConfig } from 'vite';

// убираем crossorigin у тегов — для запуска внутри приложения Electron
const noCrossorigin = () => ({
  name: 'no-crossorigin',
  transformIndexHtml: (html) => html.replace(/ crossorigin/g, ''),
});

export default defineConfig({
  base: './',
  plugins: [noCrossorigin()],
  build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 },
  worker: { format: 'es' },
  server: { host: true },
});
