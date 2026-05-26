import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const coreTarget = process.env.SIDELOOM_CORE_URL ?? 'http://127.0.0.1:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api': {
        target: coreTarget,
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
  },
});
