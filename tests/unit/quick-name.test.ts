/**
 * D961 (UX-WSP-1): one name of the quick capture everywhere – „Do Skrzynki”, its button „+ Do Skrzynki” (the phone's sheet, the window of a
 * computer, the bar, the „+” of the phone's menu, the shortcuts, the settings, the logs). No text of the code says „Szybki wpis”, „szybki zapis”,
 * „Do skrzynki” or „+ Skrzynka” any more – the names in the code (`quickAdd`, `QuickApp`, …) stay.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'
import { QUICK_BUTTON_TEXT, QUICK_NAME, QUICK_WORDS_HINT, QUICK_SAVED_MARK } from '@shared/quickName'

const root = join(__dirname, '..', '..')
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx|mjs)$/.test(n) ? [p] : []
  })
/** The code without its comments (a `//` inside a string – an address – cuts the rest of its line: only less is searched). */
const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
/** The old names: „skrzynki” in small letters (the name of the list has its capital – „dodano do Skrzynki” is no name of the capture). */
const OLD = [/szybk\w* (wpis|zapis)/i, /[Dd]o skrzynki/, /\+ Skrzynka/]

describe('D961: jedna nazwa „Do Skrzynki”', () => {
  it('słowa: „Do Skrzynki”, przycisk „+ Do Skrzynki”; linia pod polem i znak zapisu (D985)', () => {
    expect(QUICK_NAME).toBe('Do Skrzynki')
    expect(QUICK_BUTTON_TEXT).toBe('+ Do Skrzynki')
    expect(QUICK_WORDS_HINT).toBe('!jutro – termin · @pt – dzień · 30m – czas')
    expect(QUICK_SAVED_MARK).toBe('✓ W Skrzynce')
  })

  it('żaden tekst kodu (src, opis AltStore) nie mówi „Szybki wpis”, „szybki zapis”, „Do skrzynki” ani „+ Skrzynka”', () => {
    const found: string[] = []
    for (const f of [...files(join(root, 'src')), join(root, 'scripts', 'altstore-source.mjs')]) {
      const lines = code(readFileSync(f, 'utf8')).split('\n')
      lines.forEach((l, i) => {
        // The words of the settings' search (`keys`, small letters – „do skrzynki” finds the shortcut's field, D987) are no name.
        const said = l.replace(/keys: '[^']*'/g, '')
        if (OLD.some((re) => re.test(said))) found.push(`${relative(root, f)}:${i + 1}: ${l.trim().slice(0, 120)}`)
      })
    }
    expect(found).toEqual([])
  })
})
