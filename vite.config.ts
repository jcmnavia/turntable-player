import {resolve} from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig} from 'vite';

// The port is fixed so that a second worktree cannot silently answer on it: set PORT for another.
const port = Number(process.env.PORT ?? 5321);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {port, strictPort: true},
  preview: {port, strictPort: true},
  worker: {format: 'es'},
  build: {
    target: 'es2022',
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        viewer: resolve(import.meta.dirname, 'viewer.html'),
      },
    },
  },
});
