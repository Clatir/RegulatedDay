// Docelowo: tests/unit/ (np. tests/unit/iphone-doc.test.ts)
// Uruchomienie: npx vitest run tests/unit/iphone-doc.test.ts --reporter=dot
// Na fa5417cc padają wszystkie trzy:
//   AssertionError: expected 581 to be less than 427   („Sideload .ipa” przed „My Apps → +” w części 3)
//   AssertionError: expected '2. Zainstaluj plik: ikona AltServer w…' to match /7 dni/
//   AssertionError: expected '## 4. Odnawianie podpisu co 7 dni\n\n…' to match /Sideload|AltServer[^.\n]*(zainstalowa…/
// Źródło zachowania: notatki AltServer 1.5 (faq.altstore.io/release-notes/altserver) – „Apps sideloaded with AltServer
// must be manually re-installed every 7 days”; „Install AltStore to automatically refresh your sideloaded apps”.
// R-2: docs/iphone.md – próbna .ipa z CI. AltServer „Sideload .ipa” daje aplikację spoza AltStore (brak w My Apps,
// brak odnawiania w tle, brak „Update”; notatki AltServer 1.5: „must be manually re-installed every 7 days”).
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const doc = readFileSync(join(process.cwd(), 'docs', 'iphone.md'), 'utf8')

function between(text: string, start: string, end: string): string {
  const a = text.indexOf(start)
  expect(a, `brak „${start}”`).toBeGreaterThanOrEqual(0)
  const b = text.indexOf(end, a)
  expect(b, `brak „${end}”`).toBeGreaterThan(a)
  return text.slice(a, b)
}

describe('docs/iphone.md – instalacja próbnej .ipa (R-2)', () => {
  const trial = between(doc, '**Przed pierwszym wydaniem', '## 4.')

  it('poleca najpierw AltStore → My Apps → +, a AltServer „Sideload .ipa” dopiero jako zapasową drogę', () => {
    const myApps = trial.search(/\*\*My Apps\*\*\s*→\s*\*\*\+\*\*/)
    const sideload = trial.indexOf('Sideload .ipa')
    expect(myApps, 'brak „My Apps → +” w części 3').toBeGreaterThanOrEqual(0)
    if (sideload >= 0) expect(myApps).toBeLessThan(sideload)
  })

  it('przy „Sideload .ipa” ostrzega, że AltStore tej aplikacji nie odnawia (ponowna instalacja co 7 dni)', () => {
    // Akapit (punkt listy) z „Sideload .ipa” – nie punkt 1, gdzie „7 dni” dotyczy życia artefaktu.
    const paragraphs = trial.split(/\n(?=\d+\. )|\n\n/)
    const withSideload = paragraphs.filter((p) => p.includes('Sideload .ipa'))
    for (const p of withSideload) {
      expect(withSideload.length).toBeGreaterThan(0)
      expect(p).toMatch(/7 dni/)
      expect(p).toMatch(/nie odnawia|ponownie/i)
    }
  })

  it('część 4 nie obiecuje odnawiania bez zastrzeżenia dla aplikacji z AltServera', () => {
    const renew = between(doc, '## 4.', '## 5.')
    expect(renew).toMatch(/Sideload|AltServer[^.\n]*(zainstalowan|wgran)/)
  })
})
