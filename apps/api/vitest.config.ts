import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['src/**/*.{test,spec}.?(c|m)[jt]s?(x)'],
    fileParallelism: false,
    poolOptions: {
      threads: { singleThread: true },
    },
  },
});
