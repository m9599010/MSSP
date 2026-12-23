import { defineConfig } from 'vite';

export default defineConfig({
  root: 'tests/e2e/fixtures',
  build: {
    target: 'safari17',
    outDir: '../../../dist-e2e',
    emptyOutDir: true,
  },
});
