import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // rev-playwright/ is a separate package with its own dependencies and browser-driven tests.
    exclude: [...configDefaults.exclude, 'rev-playwright/**'],
  },
});
