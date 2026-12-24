// adapted from FI vite.mobile.config.mts @ adfd8dd
// The phone's build (D800, T4000): the computers' renderer and, later, the data store of `src/main/data/` in one web app
// for Capacitor (`out/mobile` → `ios/`). `--mode e2e`: the tests' fake OneDrive on 127.0.0.1 allowed by the CSP.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// Node's modules (`fs`, `path`, `crypto`) are the phone's (T4060): one list with the Vitest project `mobile`.
import { mobileNodeAliases } from './scripts/mobile-aliases.mjs'
import { versionNotes } from './src/shared/changelogNotes'

const root = fileURLToPath(new URL('.', import.meta.url))
const version = (JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')) as { version: string }).version
// „Co nowego” (D829): the banner's text is only this version's section; the whole changelog is a chunk of its own, read by Ustawienia (D1099).
const notes = versionNotes(readFileSync(resolve(root, 'CHANGELOG.md'), 'utf8'), version)

/**
 * The app's own files only; the network to Microsoft (Graph, the sign-in – D804) and the files' download links of
 * OneDrive (their hosts change – any https).
 */
function csp(mode: string): string {
  const local = mode === 'e2e' ? ' http://127.0.0.1:* http://localhost:*' : ''
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https:${local}`,
    "media-src 'self' data: blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'"
  ].join('; ')
}

function cspPlugin(mode: string): Plugin {
  return {
    name: 'inject-csp',
    apply: 'build',
    transformIndexHtml(html: string) {
      return html.replace('<head>', `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp(mode)}" />`)
    }
  }
}

/**
 * The web app's own version beside its files (D833, T4500): the phone's native part reads it for the built-in web app, checks a downloaded
 * one against its signed version, and CI's `phone-web.mjs pack` against `package.json`. The same version in its index.html (T4524): the
 * page names itself by it in its start's signals (`pageVersion`) – read from its own document, never from a file a reload replaced.
 */
function versionFilePlugin(): Plugin {
  return {
    name: 'rd-web-version',
    apply: 'build',
    transformIndexHtml(html: string) {
      return html.replace('<head>', `<head>\n    <meta name="rd-web-version" content="${version}" />`)
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'rd-web.json', source: `${JSON.stringify({ version })}\n` })
    }
  }
}

export default defineConfig(({ mode }) => ({
  root: resolve(root, 'src/mobile'),
  base: './',
  resolve: {
    alias: [...mobileNodeAliases(root), { find: '@shared', replacement: resolve(root, 'src/shared') }, { find: '@renderer', replacement: resolve(root, 'src/renderer') }]
  },
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_NOTES__: JSON.stringify(notes),
    'process.platform': JSON.stringify('ios')
  },
  plugins: [react(), tailwindcss(), cspPlugin(mode), versionFilePlugin()],
  build: {
    outDir: resolve(root, 'out/mobile'),
    emptyOutDir: true,
    // iOS 16 and newer (Object.hasOwn, Array.prototype.at and structuredClone are in its WebKit).
    target: 'safari16',
    chunkSizeWarningLimit: 4000,
    // Vite 8 minifies with Oxc (esbuild is no longer its dependency, T6335); CSS – Lightning CSS.
    minify: 'oxc'
  },
  server: { port: 5174 }
}))
