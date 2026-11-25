// Browser checks for CHECKLIST.md items that a real browser can measure:
// no requests to other origins, contrast (axe-core with real layout and colours),
// reduced motion, and a visible focus ring on every Tab stop.
import { test, expect, type Page } from '@playwright/test';
import { join } from 'node:path';

const PAGES = ['#home', '#tty', '#sam', '#how', '#settings'];
const AXE = join(process.cwd(), 'node_modules', 'axe-core', 'axe.min.js');

async function open(page: Page, hash: string, storage: Record<string, string> = {}) {
  await page.addInitScript((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, storage);
  // A hash change alone would not reload the page, so load from blank each time.
  await page.goto('about:blank');
  await page.goto(`/${hash}`);
  await expect(page.locator('#page-h')).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test('no page requests anything from another origin (fonts are self-hosted)', async ({ page, baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const foreign: string[] = [];
  page.on('request', (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith('http') && u.origin !== origin) foreign.push(r.url());
  });
  for (const hash of PAGES) await open(page, hash);
  expect(foreign).toEqual([]);
});

// Kit contrast rules (Req 13.6): 4.5:1 text in dark and light (WCAG AA,
// axe "color-contrast"); 7:1 in high contrast (WCAG AAA, "color-contrast-enhanced").
for (const [theme, rule] of [['dark', 'color-contrast'], ['light', 'color-contrast'], ['contrast', 'color-contrast-enhanced']] as const) {
  test(`text contrast passes ${rule} on every page in the ${theme} theme`, async ({ page }) => {
    const found: string[] = [];
    let unsure = 0;
    for (const hash of PAGES) {
      await open(page, hash, { 'tt.theme': theme });
      await page.addScriptTag({ path: AXE });
      const result = await page.evaluate(async (r) => {
        const axe = (window as unknown as { axe: { run: (c: unknown, o: unknown) => Promise<{ violations: { nodes: { target: string[]; failureSummary?: string }[] }[]; incomplete: { nodes: unknown[] }[] }> } }).axe;
        return axe.run(document, { runOnly: [r], resultTypes: ['violations', 'incomplete'] });
      }, rule);
      for (const v of result.violations) for (const n of v.nodes) found.push(`${hash} ${n.target.join(' ')}: ${n.failureSummary?.split('\n').pop()?.trim()}`);
      unsure += result.incomplete.reduce((a, v) => a + v.nodes.length, 0);
    }
    // axe cannot judge text over gradients or images; report how many, honestly.
    test.info().annotations.push({ type: 'not judged by axe', description: `${unsure} text nodes over gradients or images` });
    expect(found).toEqual([]);
  });
}

test('prefers-reduced-motion leaves no running animation on any page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const hash of PAGES) {
    await open(page, hash);
    expect(await running(page), hash).toEqual([]);
  }
});

/** Class names of elements with a running CSS animation. */
async function running(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    Array.from(document.querySelectorAll('.tt-root *')).filter((el) => {
      const s = getComputedStyle(el);
      return s.animationName !== 'none' && s.animationPlayState === 'running';
    }).map((el) => el.className.toString()));
}

test('printing animation off stops decorative motion even without the OS setting', async ({ page }) => {
  await open(page, '#tty', { 'tt.motion': '0' });
  expect(await page.locator('.tt-root').getAttribute('data-motion')).toBe('off');
  expect(await running(page)).toEqual([]);
});

test('every Tab stop on every page shows a visible focus ring', async ({ page }) => {
  const missing: string[] = [];
  for (const hash of PAGES) {
    await open(page, hash);
    const seen = new Set<string>();
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        // Selector radios draw the ring on their label (Kit Selector).
        // The TTY typing field draws the ring on the LCD it covers.
        const ringEl = el instanceof HTMLInputElement && el.type === 'radio' ? el.closest('label')!
          : el.hasAttribute('data-tty-input') ? el.closest('.tt-lcd')! : el;
        const s = getComputedStyle(ringEl);
        const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2) || s.boxShadow !== 'none';
        const id = `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}:${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 30)}`;
        return { id, ring };
      });
      if (!info || seen.has(info.id)) break; // wrapped round
      seen.add(info.id);
      if (!info.ring) missing.push(`${hash} ${info.id}`);
    }
    expect(seen.size, `${hash} has Tab stops`).toBeGreaterThan(3);
  }
  expect(missing).toEqual([]);
});
