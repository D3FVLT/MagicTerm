import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';
import pkg from './package.json';

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin({ exclude: ['@magicterm/shared', '@magicterm/crypto'] })],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/main/index.ts'),
        },
      },
    },
  },
  preload: {
    plugins: [
      externalizeDepsPlugin({ exclude: ['@magicterm/shared'] }),
      {
        // A sandboxed preload cannot require another file, so code shared by two
        // preloads must not end up in a chunk of its own.
        name: 'preload-without-chunks',
        generateBundle(_options, bundle) {
          const chunks = Object.values(bundle).filter((file) => file.type === 'chunk' && !file.isEntry);
          if (chunks.length) this.error(`Preload code was split into ${chunks.map((file) => file.fileName).join(', ')}`);
        },
      },
    ],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/preload/index.ts'),
          toast: resolve(__dirname, 'src/preload/toast.ts'),
        },
        // sandbox: true requires the preload script to be CommonJS — Electron
        // does not support ESM preload in sandboxed renderers. Without this,
        // the preload silently fails to load and window.electronAPI is
        // undefined in the renderer.
        output: {
          format: 'cjs',
          entryFileNames: '[name].js',
        },
      },
    },
  },
  renderer: {
    plugins: [react()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, 'src/renderer/index.html'),
        },
      },
    },
  },
});
