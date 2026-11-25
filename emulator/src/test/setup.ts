// Vitest setup for the emulator project. Most files run in jsdom; the pure core
// tests opt into the Node environment, where there is no DOM to clean up.
import { afterEach } from 'vitest';

afterEach(async () => {
  if (typeof document === 'undefined') return;
  const { cleanup } = await import('@testing-library/react');
  cleanup();
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  location.hash = '';
});
