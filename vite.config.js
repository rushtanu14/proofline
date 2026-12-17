import { defineConfig } from 'vite'
// `vite build` makes the site. `vite build --mode addon` adds addon.js, the script the Google Docs sidebar loads.
export default defineConfig(({ mode }) => ({
  base: './',
  define: { PACKAGE_VERSION: JSON.stringify('3.2.1') },
  worker: { format: 'es' },
  build: mode === 'addon'
    ? { emptyOutDir: false, copyPublicDir: false, lib: { entry: 'src/addon.js', formats: ['iife'], name: 'Proofline', fileName: () => 'addon.js' } }
    : { target: 'es2022', chunkSizeWarningLimit: 3000, assetsInlineLimit: 0 },
}))
