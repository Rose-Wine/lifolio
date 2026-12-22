import { defineConfig } from 'vite'

const proxy = { '/api': process.env.API_TARGET || 'http://127.0.0.1:5000' }
export default defineConfig({
  server: { port: 5174, strictPort: true, proxy, cors: false },
  preview: { proxy, cors: false }
})
