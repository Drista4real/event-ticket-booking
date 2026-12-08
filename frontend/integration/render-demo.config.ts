
import { defineConfig } from '@playwright/test'

const web = new URL(process.env.BOOKING_WEB_BASE_URL ?? 'about:blank')
if (web.protocol !== 'https:' || !web.hostname.endsWith('.onrender.com') ||
    web.href !== web.origin + '/' || web.port) {
  throw new Error('BOOKING_WEB_BASE_URL must be the HTTPS origin of the Render demo')
}

export default defineConfig({
  testDir: '../e2e',
  testMatch: 'render-demo.spec.ts',
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 15_000 },
  reporter: process.env.PLAYWRIGHT_JSON_OUTPUT_FILE ? [['line'], ['json']] : 'line',
  use: {
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    actionTimeout: 20_000,
    navigationTimeout: 120_000,
    trace: 'off',
    screenshot: 'off',
    video: 'off',
  },
})
