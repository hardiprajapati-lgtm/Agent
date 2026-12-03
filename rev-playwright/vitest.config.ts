import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // The login tests drive a real Chromium against a local mock page.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
