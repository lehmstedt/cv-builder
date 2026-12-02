import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { aiApiPlugin } from './server/plugin.ts'

// BASE_PATH is set by the GitHub Pages build (e.g. "/cv-builder/").
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react(), aiApiPlugin()],
})
