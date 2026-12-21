import { defineConfig } from 'vite'

export default defineConfig({
  // Caminhos relativos: no GitHub Pages o site fica dentro de /simulador-buraco-negro/.
  base: './',
  build: { rollupOptions: { input: { corpo3d: 'index.html', gravidade2d: '2d.html' } } },
})
