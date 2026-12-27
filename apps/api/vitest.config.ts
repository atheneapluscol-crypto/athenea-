import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { WORKERS } from './test/integration/env.js';

const plugins = [swc.vite()];
export default defineConfig({
  test: {
    projects: [
      { plugins, test: { name: 'unit', maxWorkers: WORKERS, include: ['test/unit/**/*.test.ts'] } },
      {
        plugins,
        test: {
          name: 'integration', include: ['test/integration/**/*.test.ts'],
          globalSetup: 'test/integration/global-setup.ts', setupFiles: 'test/integration/env.ts',
          maxWorkers: WORKERS, testTimeout: 15_000, hookTimeout: 30_000,
        },
      },
    ],
  },
});
