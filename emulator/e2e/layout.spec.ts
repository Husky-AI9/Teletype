// Req 16.1–16.4: reflow, stacking, fixed device size and the banner overlay.
import { test, expect, type Page } from '@playwright/test';

const PAGES = ['#home', '#tty', '#sam', '#how', '#settings'];

/** Elements wider than the viewport; empty when the page does not scroll sideways. */
async function overflow(page: Page): Promise<string[]> {
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const root = document.documentElement;
    if (root.scrollWidth <= root.clientWidth) return [];
    const out: string[] = [`scrollWidth ${root.scrollWidth} > ${root.clientWidth}`];
    for (const el of Array.from(document.body.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      if (r.right > root.clientWidth + 0.5 && r.width > 0) {
        out.push(`${el.tagName.toLowerCase()}.${(el.getAttribute('class') ?? '').replace(/\s+/g, '.')} right=${Math.round(r.right)}`);
      }
    }
    return out.slice(0, 12);
  });
}

async function box(page: Page, selector: string) {
  const b = await page.locator(selector).boundingBox();
  if (!b) throw new Error(`no box for ${selector}`);
  return b;
}

/** Type a turn on the physical keyboard (the TTY page listens on the document). */
async function typeTurn(page: Page, text: string) {
  await page.locator('#page-h').focus();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
}

for (const [width, fonts] of [[640, 'web'], [320, 'web'], [640, 'fallback'], [320, 'fallback']] as const) {
  test(`no page scrolls horizontally at ${width} CSS px (200% zoom of a ${width * 2} px window), ${fonts} fonts`, async ({ page }) => {
    // The fallback run blocks the self-hosted fonts, so the system fallbacks must reflow too.
    if (fonts === 'fallback') await page.route(/\.woff2?(\?.*)?$/, (r) => r.abort());
    await page.setViewportSize({ width, height: 800 });
    for (const hash of PAGES) {
      await page.goto(`/${hash}`);
      await expect(page.locator('#page-h')).toBeVisible();
      expect(await overflow(page), `${hash} at ${width}px`).toEqual([]);
    }
  });
}

test('Try these and the hearing-world screen sit beside the device at 1000px; below 980px they stack as Try these, device, screen', async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 900 });
  await page.goto('/#tty');
  let device = await box(page, '.tt-device--fixed');
  let tries = await box(page, '.emu__tries');
  let crt = await box(page, '.emu__crt');
  expect(tries.x).toBeGreaterThanOrEqual(device.x + device.width - 1);
  expect(tries.y).toBeLessThan(device.y + device.height);
  expect(crt.x).toBeGreaterThanOrEqual(device.x + device.width - 1);
  expect(crt.y).toBeGreaterThanOrEqual(tries.y + tries.height - 1);

  await page.setViewportSize({ width: 960, height: 900 });
  device = await box(page, '.tt-device--fixed');
  tries = await box(page, '.emu__tries');
  crt = await box(page, '.emu__crt');
  expect(device.y).toBeGreaterThanOrEqual(tries.y + tries.height - 1);
  expect(crt.y).toBeGreaterThanOrEqual(device.y + device.height - 1);
});

/** Device parts that stick out of the device, or children wider than their box. */
async function deviceOverflow(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const d = document.querySelector('.tt-device--fixed') as HTMLElement;
    const db = d.getBoundingClientRect();
    const out: string[] = [];
    for (const el of Array.from(d.querySelectorAll('*'))) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || getComputedStyle(el).position === 'absolute') continue;
      if (r.left < db.left - 0.5 || r.right > db.right + 0.5) out.push(`${el.className} ${Math.round(r.left)}-${Math.round(r.right)} outside ${Math.round(db.left)}-${Math.round(db.right)}`);
    }
    return out.slice(0, 8);
  });
}

test('the device lays out at a fixed 640px wide and at most 760px tall at every viewport width, and nothing inside overflows it', async ({ page }) => {
  await page.goto('/#tty');
  await expect(page.locator('#page-h')).toBeVisible();
  let first: { w: number; h: number } | null = null;
  for (const width of [1440, 1280, 1150, 1100, 1050, 1000, 990, 981, 979, 960, 800, 640, 375, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.locator('.tt-device--fixed').evaluate((el) => ({ w: (el as HTMLElement).offsetWidth, h: (el as HTMLElement).offsetHeight }));
    first ??= layout;
    expect(layout, `${width}px`).toEqual(first);
    expect(layout.w).toBe(640);
    expect(layout.h).toBeLessThanOrEqual(760);
    expect(await deviceOverflow(page), `${width}px`).toEqual([]);
    expect(await noOverlap(page), `${width}px`).toBe(true);
  }
});

/** The device does not overlap the Try these list or the hearing-world screen. */
async function noOverlap(page: Page) {
  return page.evaluate(() => {
    const d = document.querySelector('.tt-device--fixed')!.getBoundingClientRect();
    return ['.emu__tries', '.emu__crt'].every((s) => {
      const r = document.querySelector(s)!.getBoundingClientRect();
      return r.right <= d.left + 0.5 || r.left >= d.right - 0.5 || r.bottom <= d.top + 0.5 || r.top >= d.bottom - 0.5;
    });
  });
}

test('below 640px the device scales down as one unit: same layout, smaller on screen, no sideways scroll', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto('/#tty');
  await expect(page.locator('#page-h')).toBeVisible();
  const shown = await box(page, '.tt-device--fixed');
  expect(shown.width).toBeCloseTo(375 - 32, 0);
  expect(shown.height / shown.width).toBeCloseTo(760 / 640, 1);
  // The keyboard keeps its 10-key top row on one line: it did not reflow.
  const tops = await page.locator('.kb-row').first().locator('.tt-key').evaluateAll((keys) => new Set(keys.map((k) => Math.round(k.getBoundingClientRect().top))).size);
  expect(tops).toBe(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

for (const width of [1280, 1440]) {
  test(`at ${width}px the header is one row, at most 64px tall`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#tty');
    await expect(page.locator('#page-h')).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    expect((await box(page, 'header.bar')).height).toBeLessThanOrEqual(64);
  });
}

test('on a 1280×800 screen the whole machine fits in the window, with nothing covering it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/#tty');
  await expect(page.locator('#page-h')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    const d = document.querySelector('.tt-device--fixed')!;
    window.scrollTo(0, d.getBoundingClientRect().top + window.scrollY - 8);
  });
  const d = await box(page, '.tt-device--fixed');
  const h = await box(page, 'header.bar');
  expect(d.y).toBeGreaterThanOrEqual(0);
  expect(d.y + d.height).toBeLessThanOrEqual(800);
  // The header has scrolled away: it does not overlap the machine.
  expect(h.y + h.height).toBeLessThanOrEqual(d.y + 0.5);
});

for (const width of [960, 640, 375]) {
  test(`below 980px the header scrolls away, so it covers at most 64px while scrolling (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/#tty');
    await expect(page.locator('#page-h')).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, 600));
    const h = await box(page, 'header.bar');
    const covering = Math.max(0, Math.min(h.y + h.height, 800) - Math.max(h.y, 0));
    expect(covering).toBeLessThanOrEqual(64);
  });
}

test('the device keeps its size while text prints, past the paper window, and with the banner', async ({ page }) => {
  test.setTimeout(90_000);
  // The line runs at the real 45.45 baud, so fill the paper quickly: fastest
  // print speed, large print and a narrow window, so lines wrap.
  await page.addInitScript(() => {
    localStorage.setItem('tt.wpm', '45');
    localStorage.setItem('tt.large', '1');
  });
  await page.setViewportSize({ width: 400, height: 900 });
  await page.goto('/#tty');
  const start = await box(page, '.tt-device--fixed');
  const same = async (why: string) => {
    const now = await box(page, '.tt-device--fixed');
    expect({ why, w: now.width, h: now.height }).toEqual({ why, w: start.width, h: start.height });
  };

  await typeTurn(page, 'MORE');
  await typeTurn(page, 'MORE');
  await expect(page.locator('#tape-paper .tt-tape__line').first()).toBeVisible();
  await same('while text prints');

  await expect.poll(
    async () => page.locator('#tape-paper').evaluate((el) => el.scrollHeight > el.clientHeight),
    { timeout: 60_000 },
  ).toBe(true);
  await same('paper past its window');

  await typeTurn(page, 'HELP');
  await expect(page.getByRole('alert')).toBeVisible();
  await same('with the banner');
});

test('the emergency banner lies inside the device and does not move or resize it', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/#tty');
  const before = await box(page, '.tt-device--fixed');
  await typeTurn(page, 'CALL 911');
  const alert = page.getByRole('alert');
  await expect(alert).toBeVisible({ timeout: 1000 });
  await expect(alert).toContainText('FOR EMERGENCY HANG UP AND DIAL 911 NOW');
  const after = await box(page, '.tt-device--fixed');
  const banner = await box(page, '.banner-slot .tt-emergency');
  expect(after).toEqual(before);
  expect(banner.x).toBeGreaterThanOrEqual(after.x);
  expect(banner.y).toBeGreaterThanOrEqual(after.y);
  expect(banner.x + banner.width).toBeLessThanOrEqual(after.x + after.width);
  expect(banner.y + banner.height).toBeLessThanOrEqual(after.y + after.height);
});
