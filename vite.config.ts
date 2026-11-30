import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

// WebContainers need SharedArrayBuffer, which requires a cross-origin isolated page.
const isolation = {
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: [
      // The Vue language service runs in a Web Worker (no `document`). The browser/bundler builds
      // of compiler-dom decode HTML entities through the DOM; the CommonJS build does not.
      ...['compiler-dom', 'compiler-core'].map((pkg) => ({
        find: new RegExp(`^@vue/${pkg}$`),
        replacement: fileURLToPath(
          new URL(`./node_modules/@vue/${pkg}/dist/${pkg}.cjs.js`, import.meta.url),
        ),
      })),
    ],
  },
  worker: { format: 'es' },
  server: { headers: isolation, port: 5180, strictPort: true },
  preview: { headers: isolation, port: 5180, strictPort: true },
})
