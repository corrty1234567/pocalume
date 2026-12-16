import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  workers: 1,
  use: {
    channel: 'chrome',
    baseURL: 'http://127.0.0.1:4181',
    screenshot: 'only-on-failure',
    actionTimeout: 6500,
  },
  webServer: [
    {
      command: 'npm run preview -- --host 127.0.0.1 --port 4181 --strictPort',
      url: 'http://127.0.0.1:4181',
      reuseExistingServer: false,
    },
    {
      command:
        'npm run build:cloud-test && npm run preview -- --outDir .work/cloud-test --host 127.0.0.1 --port 4182 --strictPort',
      timeout: 120000,
      url: 'http://127.0.0.1:4182',
      env: {
        VITE_SUPABASE_URL: 'http://127.0.0.1:4183',
        VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_testing',
        VITE_GOOGLE_CLIENT_ID: '123-test.apps.googleusercontent.com',
      },
      reuseExistingServer: false,
    },
  ],
})
