import { defineConfig } from '@playwright/test'

const origin = 'http://127.0.0.1:4177'
export default defineConfig({
  testDir: './e2e',
  testIgnore: ['supabase-web-acceptance.spec.ts', 'render-demo.spec.ts'],
  use: { baseURL: origin, channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: {
    command: 'npm run dev -- --host 127.0.0.1 --port 4177 --strictPort',
    url: origin,
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:54321',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'public-test-key',
      VITE_ENABLE_MOCK_CHECKOUT: 'true',
    }
  }
})
