import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  // One worker keeps the flows deterministic: they share the local Supabase
  // fixture and a single Expo dev server, and the focus assertions are timing
  // sensitive under parallel load.
  workers: 1,
  fullyParallel: false,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:8081',
    browserName: 'chromium',
    headless: true,
    trace: 'retain-on-failure',
  },
  // The concurrency flow promotes every membership of the shared fixture
  // congregation to write, so it must run after the flows that join it as a
  // reader. A dependent project keeps that order deterministic while the rest
  // of the suite still runs in parallel.
  projects: [
    { name: 'e2e', testIgnore: /concurrency\.spec\.mjs/ },
    { name: 'concurrency', testMatch: /concurrency\.spec\.mjs/, dependencies: ['e2e'] },
  ],
  webServer: {
    command: 'npx expo start --web --port 8081',
    url: 'http://127.0.0.1:8081',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
