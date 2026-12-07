import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: '.',
  testMatch: 'seat-contention.spec.ts',
  use: {
    baseURL: process.env.BOOKING_WEB_BASE_URL,
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    timezoneId: 'Asia/Ho_Chi_Minh',
  },
})
