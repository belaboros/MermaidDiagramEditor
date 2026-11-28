import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Mermaid alone is several MB; its chunks are expected to exceed Vite's 500 kB default.
  build: { chunkSizeWarningLimit: 4000 },
  test: {
    environment: 'jsdom',
    include: ['tests/**/*.test.ts'],
    passWithNoTests: true,
  },
});
