import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // On your computer, /api calls are passed on to the Flask backend.
    proxy: { '/api': 'http://127.0.0.1:5000' },
  },
})
