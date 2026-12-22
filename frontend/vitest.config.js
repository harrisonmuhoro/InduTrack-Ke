import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.js'],
    // Playwright browser specs run only in the dedicated Playwright workflow.
    include: ['src/test/**/*.{test,spec}.{js,jsx}'],
  },
});
