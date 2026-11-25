// Req 16.5: the whole demo flow with the keyboard only.
import { test, expect, type Page } from '@playwright/test';

/** Press a key until the focused element matches a CSS selector, up to a limit. */
async function moveTo(page: Page, selector: string, key = 'Tab', limit = 60) {
  for (let i = 0; i < limit; i++) {
    await page.keyboard.press(key);
    if (await page.evaluate((sel) => document.activeElement?.matches(sel) ?? false, selector)) return;
  }
  throw new Error(`focus did not reach ${selector}`);
}

test('skip link, open Try the TTY, type TO SAM HI GA, see SENT TO SAM GA, then change the theme in Settings', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.locator('#page-h')).toBeVisible();

  // The skip link is the first stop.
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText('Skip to content');
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();

  // Open Try the TTY from the hero call to action.
  await moveTo(page, 'a.tt-key--ga[href="#tty"]');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#tty$/);
  await expect(page.locator('#page-h')).toBeFocused();

  // Type the turn straight into the TTY.
  await page.keyboard.type('TO SAM HI');
  await page.keyboard.press('Enter');
  const paper = page.getByRole('log', { name: 'Paper' });
  await expect(paper).toContainText('TO SAM HI GA', { timeout: 15_000 });
  await expect(paper).toContainText('SENT TO SAM GA', { timeout: 30_000 });

  // Reach Settings by keyboard and change the theme.
  // Focus is still on the page heading; walk back to the nav.
  await expect(page.locator('#page-h')).toBeFocused();
  await moveTo(page, '.nav a[href="#settings"]', 'Shift+Tab', 20);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#settings$/);
  await moveTo(page, 'input[name="theme"]');
  // Arrow keys move through a native radio group and select as they go.
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  expect(theme).not.toBeNull();
  expect(await page.locator('input[name=theme]:checked').evaluate((el) => (el as HTMLInputElement).value)).toBe(theme);
});
