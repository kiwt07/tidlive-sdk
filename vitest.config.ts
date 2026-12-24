import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const src = (file: string) => fileURLToPath(new URL(`./src/${file}`, import.meta.url));

export default defineConfig({
  resolve: {
    // The examples import the package by its name; the tests run them against the source.
    alias: [
      { find: '@tidlive/sdk/testing', replacement: src('testing.ts') },
      { find: '@tidlive/sdk', replacement: src('index.ts') },
    ],
  },
  test: { include: ['{src,test,examples}/**/*.test.ts'] },
});
