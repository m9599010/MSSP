import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    target: 'safari17',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Keep graph dependencies in a separate, statically loaded local chunk for offline precaching.
            { name: 'mindmap-vendor', test: /node_modules[\\/](?:@xyflow[\\/]|d3-[^\\/]+[\\/]|zustand[\\/]|classcat[\\/]|react-compiler-runtime[\\/])/ },
          ],
        },
      },
    },
  },
});
