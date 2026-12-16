import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const API_TARGET = process.env.VITE_DEV_API ?? 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    // The dev server proxies /api so the browser sees one origin. The API
    // therefore needs no CORS headers, in development or in production.
    proxy: { '/api': { target: API_TARGET, changeOrigin: false } },
  },
  build: {
    // Every byte is counted against NFR-4, so the report has to be readable.
    reportCompressedSize: true,
  },
});
