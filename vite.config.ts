import { defineConfig, type Connect, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import { fileURLToPath } from 'node:url'

// WebContainers need SharedArrayBuffer, which requires a cross-origin isolated page.
const isolation = {
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Opener-Policy': 'same-origin',
}

// A preview opened in a new tab asks to "Connect to Project", which opens
// /webcontainer/connect/<id> here. That page must be connect.html (not the lab, which would boot a
// second WebContainer) and must not be isolated: COOP same-origin would cut its link to the
// preview tab that opened it (window.opener).
const CONNECT_PATH = '/webcontainer/connect/'
const connectHandler: Connect.NextHandleFunction = (req, res, next) => {
  if (req.url?.startsWith(CONNECT_PATH)) {
    req.url = '/connect.html'
    const setHeader = res.setHeader.bind(res)
    res.setHeader = (name, value) =>
      Object.keys(isolation).some((h) => h.toLowerCase() === name.toLowerCase())
        ? res
        : setHeader(name, value)
  }
  next()
}
const previewConnect: Plugin = {
  name: 'webcontainer-preview-connect',
  configureServer: (server) => void server.middlewares.use(connectHandler),
  configurePreviewServer: (server) => void server.middlewares.use(connectHandler),
}

export default defineConfig({
  plugins: [vue(), previewConnect],
  build: {
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        connect: fileURLToPath(new URL('./connect.html', import.meta.url)),
      },
    },
  },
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
