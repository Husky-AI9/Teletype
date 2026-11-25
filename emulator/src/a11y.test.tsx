// axe-core on every page in every fixed theme (Req 13). jsdom has no layout or
// computed colours, so color-contrast is checked by the Kit's own contrast rules
// and the browser suite, not here.
import { describe, it, expect } from 'vitest';
import axe from 'axe-core';
import { renderApp, goTo } from './test/helpers';

const PAGES = ['#home', '#tty', '#sam', '#how', '#settings'];
const THEMES = ['dark', 'light', 'contrast'];

async function violations(): Promise<string[]> {
  const result = await axe.run(document.body, {
    rules: { 'color-contrast': { enabled: false } },
    resultTypes: ['violations'],
  });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}

describe('accessibility (axe-core)', () => {
  for (const theme of THEMES) {
    it(`has no violations on any page in the ${theme} theme`, async () => {
      renderApp({ storage: { 'tt.theme': theme } });
      for (const page of PAGES) {
        await goTo(page);
        expect({ page, found: await violations() }).toEqual({ page, found: [] });
      }
    }, 30000);
  }

  it('has no violations with the emergency banner showing', async () => {
    const app = renderApp({ hash: '#tty' });
    app.session.tryThis('HELP GA');
    await app.run(1);
    expect(await violations()).toEqual([]);
  }, 30000);
});
