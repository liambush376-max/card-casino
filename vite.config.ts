import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// GitHub Pages serves under /card-casino/ when using project pages.
const base = process.env.GITHUB_PAGES === 'true' ? '/card-casino/' : '/'

export default defineConfig({
  plugins: [react()],
  base,
})
