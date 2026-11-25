// The top nav: orange only for the current page and the link under the pointer.
import { test, expect, type Page } from '@playwright/test';

const bg = (page: Page, name: string) =>
  page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true })
    .evaluate((el) => getComputedStyle(el).backgroundColor);

async function signal(page: Page) {
  return page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--signal)';
    document.querySelector('.tt-root')!.appendChild(probe);
    const c = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return c;
  });
}

test('only the current page is orange in the nav, and hover turns a link orange', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#home');
  await expect(page.locator('#page-h')).toBeVisible();
  const orange = await signal(page);
  await page.mouse.move(0, 800);

  expect(await bg(page, 'Home')).toBe(orange);
  for (const name of ['Try the TTY', 'Text as Sam', 'How it works', 'Settings']) {
    expect(await bg(page, name), name).not.toBe(orange);
  }

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }).hover();
  expect(await bg(page, 'Settings')).toBe(orange);

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Try the TTY' }).click();
  await page.mouse.move(0, 800);
  expect(await bg(page, 'Try the TTY')).toBe(orange);
  expect(await bg(page, 'Home')).not.toBe(orange);
});

test('the Home call-to-action keys turn orange on hover', async ({ page }) => {
  await page.goto('/#home');
  const sam = page.getByRole('main').getByRole('link', { name: /^Text Grandma as Sam/ });
  await expect(sam).toBeVisible();
  const orange = await signal(page);
  await page.mouse.move(0, 800);
  expect(await sam.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(orange);
  await sam.hover();
  expect(await sam.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(orange);
});
