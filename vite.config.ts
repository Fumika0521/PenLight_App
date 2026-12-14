import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true
  },
  optimizeDeps: {
    exclude: ['@imgly/background-removal']
  },
  build: {
    rollupOptions: {
      external: ['onnxruntime-web/webgpu', 'onnxruntime-web']
    }
  }
})
