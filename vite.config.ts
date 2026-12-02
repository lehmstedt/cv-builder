import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { aiApiPlugin } from './server/plugin.ts'

export default defineConfig({
  plugins: [react(), aiApiPlugin()],
})
