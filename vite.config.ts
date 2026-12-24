import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  server: { host: '127.0.0.1', port: 5173, fs: { allow: ['..'] }, proxy: { '/socket.io': { target: 'http://127.0.0.1:3001', ws: true }, '/api': 'http://127.0.0.1:3001', '/health': 'http://127.0.0.1:3001' } },
  build: { outDir: '../dist', emptyOutDir: true },
});
