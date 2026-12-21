import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const root = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../..')

export default defineConfig({
  root,
  resolve: { alias: { '@shared': resolve(root, 'src/shared'), '@renderer': resolve(root, 'src/renderer') } },
  test: { include: ['tests/audyt/CO/**/*.test.ts'], environment: 'node', setupFiles: ['tests/web/jsdomLayout.ts'], testTimeout: 30000 }
})
