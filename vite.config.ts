import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import prototypeAnnotatorWritePlugin from './src/prototype-annotator/prototypeAnnotatorVitePlugin.js'

export default defineConfig(({ mode }) => {
  const standalone = mode === 'standalone'
  const buildId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  return {
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
    base: standalone ? './' : '/',
    plugins: [react(), prototypeAnnotatorWritePlugin()],
    build: {
      outDir: standalone ? 'dist-standalone' : 'dist',
      emptyOutDir: true,
      cssCodeSplit: !standalone,
      assetsInlineLimit: standalone ? 100_000_000 : 4096,
      rollupOptions: {
        output: standalone
          ? { inlineDynamicImports: true }
          : {
              manualChunks: {
                react: ['react', 'react-dom', 'react-router-dom'],
                charts: ['recharts'],
                table: ['@tanstack/react-table'],
                icons: ['lucide-react'],
              },
            },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 5173,
      watch: {
        ignored: ['**/dist/**', '**/dist-standalone/**'],
      },
    },
  }
})
