import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // Browser acceptance is executed by Playwright in its dedicated workflow.
    include: ['src/test/**/*.{test,spec}.{js,jsx}'],
  },
  build: {
    chunkSizeWarningLimit: 1000,
  },
});
