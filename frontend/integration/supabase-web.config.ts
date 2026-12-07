import { defineConfig } from '@playwright/test'

const web = new URL(process.env.BOOKING_WEB_BASE_URL ?? 'http://127.0.0.1:4179')
if (web.protocol !== 'http:' || web.hostname !== '127.0.0.1' || !web.port) {
  throw new Error('The acceptance web server must bind to a loopback port')
}

export default defineConfig({
  testDir: '../e2e',
  testMatch: 'supabase-web-acceptance.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: web.origin,
    actionTimeout: 20_000,
    navigationTimeout: 25_000,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    timezoneId: 'Asia/Ho_Chi_Minh',
  },
  webServer: {
    command: 'node node_modules/vite/bin/vite.js --host 127.0.0.1 --port ' + web.port + ' --strictPort',
    cwd: '..',
    url: web.origin,
    timeout: 45_000,
    env: {
      VITE_ENABLE_MOCK_CHECKOUT: 'true',
      BOOKING_WEB_LAN_PASSWORD: '',
      BOOKING_WEB_MINH_PASSWORD: '',
      BOOKING_WEB_GATEWAY_SECRET: '',
    },
  },
})
