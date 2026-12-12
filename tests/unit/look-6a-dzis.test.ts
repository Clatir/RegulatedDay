/**
 * „Dziś” i jego oś w stylu 6a (T5751, T5861): zasłona arkusza bloku telefonu to `.scrim` (tło zależne od trybu), w kodzie ekranu dnia i osi bez czerni
 * i bieli z klas – jak w kodzie wspólnym A2a (`look-6a-wspolne.test.ts`).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const DIRS = ['src/renderer/features/today', 'src/renderer/features/plan']
const files = DIRS.flatMap((d) => readdirSync(d).filter((n) => n.endsWith('.tsx')).map((n) => ({ file: `${d}/${n}`, text: readFileSync(join(d, n), 'utf8') })))
const code = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('„Dziś” i oś w stylu 6a', () => {
  it('bez czerni i bieli z klas (zasłony – `.scrim`)', () => {
    expect(files.filter((f) => /\bbg-black|\bbg-white|\btext-white|\btext-black/.test(code(f.text))).map((f) => f.file)).toEqual([])
  })

  it('zasłona arkusza bloku telefonu (`phone-sheet-backdrop`) – `.scrim`', () => {
    const today = files.find((f) => f.file.endsWith('/TodayPage.tsx'))!.text
    const line = today.split('\n').find((l) => l.includes('data-testid="phone-sheet-backdrop"'))!
    expect(line).toMatch(/className="[^"]*\bscrim\b/)
  })
})
