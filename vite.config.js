import { defineConfig } from 'vite';
export default defineConfig({ base: './', server: { port: 5518, strictPort: true }, build: { target: 'esnext', chunkSizeWarningLimit: 2000 } });
