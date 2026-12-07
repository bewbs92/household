import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';

export default defineConfig({
  plugins: [react()],
  envDir: resolve(__dirname, '..'),
  server: {
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
});
