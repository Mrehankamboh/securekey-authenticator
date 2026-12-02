import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
