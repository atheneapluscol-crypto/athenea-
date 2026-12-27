import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const plugins = [swc.vite()];
export default defineConfig({
  test: {
    projects: [
      { plugins, test: { name: 'unit', include: ['test/unit/**/*.test.ts'] } },
      {
        plugins,
        test: {
          name: 'integration', include: ['test/integration/**/*.test.ts'],
          globalSetup: 'test/integration/global-setup.ts', setupFiles: 'test/integration/env.ts',
          // Comparten una base real: van de a uno
          fileParallelism: false, testTimeout: 15_000, hookTimeout: 30_000,
        },
      },
    ],
  },
});
