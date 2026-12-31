import {defineConfig} from '@playwright/test';

const port = Number(process.env.PORT ?? 5321);

/**
 * The browser tests drive the real app in the installed Google Chrome, headless but on the
 * GPU, with sound muted. They start the dev server themselves unless one is already running.
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 150_000,
  expect: {timeout: 20_000},
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome',
    viewport: {width: 1280, height: 800},
    launchOptions: {
      args: ['--mute-audio', '--enable-unsafe-webgpu', '--use-angle=metal'],
    },
  },
  webServer: {
    command: 'pnpm dev',
    url: `http://localhost:${port}`,
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
