import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin, type UserConfig } from 'vite'

const projectRoot = fileURLToPath(new URL('.', import.meta.url))

/** 移除 Vite 注入的 crossorigin，避免擴充功能頁面阻擋本地資源。 */
function stripCrossorigin(): Plugin {
  return {
    name: 'strip-crossorigin',
    transformIndexHtml(html) {
      return html.replaceAll(' crossorigin', '')
    },
  }
}

/** Content Script：自包含 IIFE，輸出 dist/content.js。 */
const contentConfig = {
  publicDir: resolve(projectRoot, 'public'),
  build: {
    outDir: resolve(projectRoot, 'dist'),
    emptyOutDir: true,
    minify: false,
    target: 'es2022',
    lib: {
      entry: resolve(projectRoot, 'src/content/index.ts'),
      formats: ['iife'],
      name: 'C2CPriceFilterContent',
      fileName: () => 'content.js',
    },
    rollupOptions: {
      treeshake: false,
      output: {
        extend: true,
        inlineDynamicImports: true,
      },
    },
  },
} satisfies UserConfig

/** Popup：輸出 dist/popup/index.html、popup.js、popup.css。 */
const popupConfig = {
  root: resolve(projectRoot, 'src/popup'),
  base: './',
  publicDir: false,
  plugins: [stripCrossorigin()],
  build: {
    outDir: resolve(projectRoot, 'dist/popup'),
    emptyOutDir: true,
    minify: false,
    target: 'es2022',
    cssCodeSplit: false,
    modulePreload: false,
    rollupOptions: {
      treeshake: false,
      input: resolve(projectRoot, 'src/popup/index.html'),
      output: {
        entryFileNames: 'popup.js',
        chunkFileNames: 'chunks/[name].js',
        assetFileNames(assetInfo) {
          const assetName = assetInfo.names.at(0) ?? assetInfo.name ?? ''
          if (assetName.endsWith('.css')) {
            return 'popup.css'
          }
          return '[name][extname]'
        },
      },
    },
  },
} satisfies UserConfig

export default defineConfig(({ mode }) => {
  if (mode === 'popup') {
    return popupConfig
  }
  return contentConfig
})
