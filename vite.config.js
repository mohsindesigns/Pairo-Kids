import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const api = 'http://127.0.0.1:' + (process.env.API_PORT || 3001);

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': api, '/uploads': api },
    // original product photos live here; Vite crashes if it watches a file that is mid-write (e.g. a zip)
    watch: { ignored: ['**/assets-source/**', '**/server/data/**'] }
  },
  build: { chunkSizeWarningLimit: 1200 }
});
