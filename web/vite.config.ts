import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/rss.xml': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/atom.xml': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      '/llms.txt': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react-vendor';
          if (/\/node_modules\/(react-router|react-router-dom)\//.test(id)) return 'router-vendor';
          if (id.includes('/node_modules/@ant-design/icons')) return 'antd-icons';
          if (id.includes('/node_modules/@tanstack/')) return 'query-vendor';
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    css: true,
  },
});
