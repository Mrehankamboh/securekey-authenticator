import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { packExtensionZip } from './scripts/pack-extension.mjs'

const root = dirname(fileURLToPath(import.meta.url))

function extensionZipPlugin() {
  return {
    name: 'securekey-extension-zip',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0]
        if (path !== '/securekey-extension.zip') {
          next()
          return
        }
        try {
          const zip = packExtensionZip(resolve(root, 'dist'))
          res.statusCode = 200
          res.setHeader('Content-Type', 'application/zip')
          res.setHeader('Content-Disposition', 'attachment; filename="securekey-extension.zip"')
          res.end(zip)
        } catch {
          res.statusCode = 500
          res.end('The extension package is unavailable.')
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), extensionZipPlugin()],
  resolve: {
    alias: {
      '@': resolve(root, 'src'),
    },
  },
  server: {
    watch: {
      ignored: ['**/.tmp-chrome/**'],
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    modulePreload: false,
    sourcemap: false,
    target: 'chrome120',
    rollupOptions: {
      input: {
        popup: resolve(root, 'popup.html'),
        dashboard: resolve(root, 'dashboard.html'),
        offscreen: resolve(root, 'offscreen.html'),
        'service-worker': resolve(root, 'src/background/service-worker.ts'),
        'login-assistant': resolve(root, 'src/content/login-assistant.ts'),
      },
      output: {
        entryFileNames(chunk) {
          if (chunk.name === 'service-worker') return 'background/service-worker.js'
          if (chunk.name === 'login-assistant') return 'content/login-assistant.js'
          return 'assets/[name].js'
        },
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
})
