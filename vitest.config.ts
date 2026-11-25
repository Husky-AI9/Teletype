// Two Vitest projects:
//   node     – the existing server/ and tests/ suites, unchanged
//   emulator – the website in emulator/src, in jsdom with the React plugin
// Playwright specs (emulator/e2e) are not Vitest tests and are excluded.

import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  test: {
    projects: [
      {
        extends: false,
        test: {
          name: 'node',
          environment: 'node',
          include: ['server/**/*.test.ts', 'tests/**/*.test.ts', 'mcp/**/*.test.ts'],
          exclude: [...configDefaults.exclude, 'emulator/**'],
        },
      },
      {
        extends: false,
        plugins: [react()],
        test: {
          name: 'emulator',
          environment: 'jsdom',
          include: ['emulator/src/**/*.test.{ts,tsx}'],
          setupFiles: ['emulator/src/test/setup.ts'],
        },
      },
    ],
  },
});
