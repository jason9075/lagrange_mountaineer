import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.NODE_ENV === 'production' ? '/lagrange_mountaineer/' : '/',
  server: {
    port: 8080,
  },
  build: {
    outDir: 'dist',
  },
});
