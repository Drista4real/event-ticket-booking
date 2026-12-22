import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    license: { fileName: 'assets/licenses.md' },
    rollupOptions: { output: { manualChunks: { supabase: ['@supabase/supabase-js'] } } },
  },
  server: { proxy: { '/api': process.env.BACKEND_URL || 'http://127.0.0.1:8080' } },
  test: { environment: 'jsdom', include: ['src/**/*.test.tsx'] }
})
