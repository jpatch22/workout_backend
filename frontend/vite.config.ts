import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
  },
  // GitHub Pages supplies its project path at build time. Local builds keep a
  // relative base so they can still be previewed from a subdirectory.
  base: process.env.VITE_BASE_PATH
    ? `${process.env.VITE_BASE_PATH.replace(/\/$/, '')}/`
    : './',
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
