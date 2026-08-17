import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // host: true binds to 0.0.0.0 instead of just localhost, so the dev server is
  // reachable from other devices on the LAN (e.g. http://192.168.1.162:5173).
  server: { host: true },
})
