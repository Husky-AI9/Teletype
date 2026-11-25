// Listen mode in a real browser with a fake microphone (fsk-modem-stream Req 7.2).
// Chromium is started (playwright.config.ts, project chromium-fake-mic) with the
// fake-media flags and a fixture WAV as the microphone; it loops the file.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { FAKE_MIC_WAV } from '../playwright.config';

const EXPECTED = readFileSync(FAKE_MIC_WAV.replace(/\.wav$/, '.txt'), 'utf8');

test('press Listen: the fixture clip played into the microphone prints on the paper as HEARD BY MIC', async ({ page }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#tty');
  const region = page.getByRole('region', { name: 'Listen with the microphone' });
  await expect(region.getByRole('status')).toHaveText('Not listening');

  await region.getByRole('button', { name: 'Listen' }).click();
  await expect(region.getByRole('status')).toHaveText('Listening');
  await expect(region.getByRole('button', { name: 'Stop' })).toBeVisible();

  // The clip is about 5.6 s. Chromium loops it with no gap, so the carrier stays on
  // and the heard line keeps printing: read the whole paper (the polite log holds
  // finished lines only). Within two passes the line holds the clip's whole text.
  const heard = page.locator('#tape-paper .tt-tape__line', { hasText: 'HEARD BY MIC' });
  await expect.poll(async () => (await heard.allTextContents()).some((t) => t.includes(EXPECTED)), { timeout: 30_000 }).toBe(true);
  // The carrier lamp and CONF come from the microphone decoder.
  const row = page.locator('.tt-device__row');
  await expect(row.getByText('Carrier', { exact: true })).toBeVisible();
  await expect(row.getByRole('meter', { name: 'Decode confidence' })).toBeVisible();

  // Stop ends listening; the heard line is finished and reaches the log.
  await region.getByRole('button', { name: 'Stop' }).click();
  await expect(region.getByRole('status')).toHaveText('Not listening');
  await expect(page.getByRole('log', { name: 'Paper' })).toContainText(`HEARD BY MIC${EXPECTED}`);
});
