// adapted from FI vitest.config.mts @ de81f2b
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { mobileNodeAliases } from './scripts/mobile-aliases.mjs'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@shared': resolve(root, 'src/shared'),
      '@renderer': resolve(root, 'src/renderer')
    }
  },
  test: {
    testTimeout: 30000,
    // T538: dots locally (less output to read), the default reporter in CI.
    reporters: process.env.CI ? ['default'] : ['dot'],
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: ['tests/unit/**/*.test.ts', 'tests/fs/**/*.test.ts', 'tests/sim/**/*.test.ts', 'tests/scale/**/*.test.ts', 'tests/web/**/*.test.ts'],
          environment: 'node',
          // Files with `@vitest-environment jsdom`: the layout jsdom lacks for a Range (ProseMirror measures the selection).
          setupFiles: ['tests/web/jsdomLayout.ts']
        }
      },
      {
        // The phone (T4000, adapted from FI @ adfd8dd): the data folder of the computers over the mirror of OneDrive – `node:fs`,
        // `node:fs/promises`, `node:path` and `node:crypto` are the phone's, as in its build (`scripts/mobile-aliases.mjs`).
        extends: true,
        resolve: { alias: mobileNodeAliases(root) },
        // The phone's screens (`src/mobile/app`, outside the root's project references) in JSX as their build has it (React's automatic runtime).
        oxc: { jsx: { runtime: 'automatic' } },
        test: {
          name: 'mobile',
          include: ['tests/mobile/**/*.test.ts'],
          environment: 'node'
        }
      }
    ]
  }
})
