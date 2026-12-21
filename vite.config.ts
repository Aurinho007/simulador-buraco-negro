import { defineConfig } from 'vite'

export default defineConfig({
  build: { rollupOptions: { input: { corpo3d: 'index.html', gravidade2d: '2d.html' } } },
})
