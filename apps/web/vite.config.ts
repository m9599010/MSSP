import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

function offlineShell(): Plugin {
  return {
    name: 'dharmanote-offline-shell',
    apply: 'build',
    closeBundle() {
      const dist = resolve('dist');
      const files = readdirSync(dist, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
        .map((entry) => join(entry.parentPath, entry.name).slice(dist.length + 1).replaceAll('\\', '/')).sort();
      const hash = createHash('sha256');
      for (const file of files) hash.update(file).update(readFileSync(join(dist, file)));
      const template = readFileSync(resolve('pwa/sw-template.js'), 'utf8');
      const version = hash.update(template).digest('hex').slice(0, 20);
      writeFileSync(join(dist, 'sw.js'), template.replace('__SHELL_VERSION__', version).replace('const FILES = __SHELL_FILES__;', 'const FILES = ' + JSON.stringify(files) + ';'));
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), offlineShell()],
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
