import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  // Nisbiy yo'llar GitHub Pages kabi ichki papkada ham ishlaydi.
  base: './',
  plugins: [react()],
  worker: { format: 'es' },
})
