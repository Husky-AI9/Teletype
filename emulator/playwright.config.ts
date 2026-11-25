// Browser end-to-end checks (Req 16): Chromium against the local Vite dev server.
// Nothing here is deployed; the server runs only for the test run.
import { defineConfig, devices } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const PORT = 5199;

/** The clip the fake microphone plays (Chromium loops it). Its text is in the sibling .txt. */
export const FAKE_MIC_WAV = fileURLToPath(new URL('../fixtures/audio/clean-48k.wav', import.meta.url));

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}/`,
    trace: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /listen\.spec\.ts/ },
    {
      // Listen mode with a fake microphone that plays a fixture clip (fsk-modem-stream Req 7.2).
      name: 'chromium-fake-mic',
      testMatch: /listen\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: [
            '--use-fake-ui-for-media-stream',
            '--use-fake-device-for-media-stream',
            `--use-file-for-fake-audio-capture=${FAKE_MIC_WAV}`,
          ],
        },
      },
    },
  ],
  webServer: {
    command: `npm run emulator:dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
