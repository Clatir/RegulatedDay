/**
 * „Wczytaj PDF zjazdów” on a real PDF (D357, 1.1.0): pdfjs's build for Node reads the made-up schedule of
 * tests/fixtures/zjazdy.pdf (written by scripts/make-zjazdy-pdf.mjs from tests/fixtures/zjazdy-pdf.ts – no real subject
 * nor name) into its days, and a file that gives no schedule says why: not a PDF, a password, no text, no dates, broken.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { PDF_MAX_BYTES, PdfReadError, pdfTextItems } from '../../src/main/import/pdfText'
import { PDF_MESSAGES, readZjazdyPdf, zjazdyLogLine } from '../../src/main/import/zjazdy'
import { SAMPLE, pdfOf } from '../fixtures/zjazdy-pdf'

const FIXTURE = join(__dirname, '..', 'fixtures', 'zjazdy.pdf')
const dir = mkdtempSync(join(tmpdir(), 'rd-zjazdy-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))
const file = (name: string, data: Uint8Array | string) => {
  const p = join(dir, name)
  writeFileSync(p, data)
  return p
}
const m = (hhmm: string) => {
  const [h, mm] = hhmm.split(':').map(Number)
  return h! * 60 + mm!
}

describe('PDF zjazdów (pdfjs w procesie głównym)', () => {
  // pdfjs is 3 MB of modules loaded with the first PDF: on a busy Windows runner that alone took over 30 s once. The load has
  // its own time here (T6485); the reads below keep the usual limit.
  beforeAll(async () => {
    await pdfTextItems(pdfOf(SAMPLE))
  }, 120_000)

  it('plik w repozytorium to dokładnie zmyślony harmonogram z generatora', () => {
    expect(Buffer.from(readFileSync(FIXTURE)).equals(Buffer.from(pdfOf(SAMPLE)))).toBe(true)
  })

  it('odczyt zmyślonego harmonogramu: dni, rodzaje, godziny, polskie litery, dzień przez dwie strony, wiersz nierozpoznany', async () => {
    const r = await readZjazdyPdf(FIXTURE)
    if (!r.ok) throw new Error(r.error)
    expect(r.file).toBe('zjazdy.pdf')
    expect(r.days.map((d) => [d.date, d.kind, d.classes.length])).toEqual([
      ['2030-10-12', 'zdalny', 1],
      ['2030-10-13', 'stacjonarny', 3],
      ['2030-10-19', 'stacjonarny', 1],
      ['2030-10-20', 'zdalny', 2],
      ['2030-10-26', 'stacjonarny', 2]
    ])
    expect(r.days[0]!.classes[0]).toEqual({ startMin: m('9:00'), endMin: m('12:30'), room: 'TEAMS', form: '', subject: 'Dzień adaptacyjny' })
    expect(r.days[1]!.classes.map((c) => [c.room, c.form, c.subject])).toEqual([
      ['TEAMS', 'wykład', 'Ekonomia'],
      ['19H', 'ćwiczenia', 'Statystyka'],
      ['19H', 'ćwiczenia', 'Statystyka']
    ])
    expect(r.days[2]!.classes[0]).toMatchObject({ room: '210H', form: 'ćw. komp.', subject: 'Technologie informacyjne' })
    expect(r.days[3]!.classes.map((c) => [c.startMin, c.endMin])).toEqual([
      [m('8:00'), m('9:30')],
      [m('9:45'), m('11:15')]
    ])
    expect(r.warnings.map((w) => [w.kind, w.date, w.page])).toEqual([['row', '2030-10-20', 2]])
    // The lecturers are not kept anywhere in what is read.
    expect(JSON.stringify(r.days)).not.toMatch(/Testowy|Zmyślona|Próbna|Fikcyjny/)
  })

  it('nie PDF, z hasłem, bez tekstu, bez dat, uszkodzony, brak pliku – każdy z komunikatem', async () => {
    expect(await readZjazdyPdf(file('notatka.pdf', 'to tylko tekst'))).toEqual({ ok: false, code: 'notPdf', error: PDF_MESSAGES.notPdf })
    expect(await readZjazdyPdf(file('haslo.pdf', pdfOf(SAMPLE, { encrypted: true })))).toEqual({ ok: false, code: 'encrypted', error: PDF_MESSAGES.encrypted })
    expect(await readZjazdyPdf(file('pusty.pdf', pdfOf([[]])))).toEqual({ ok: false, code: 'noText', error: PDF_MESSAGES.noText })
    expect(await readZjazdyPdf(file('faktura.pdf', pdfOf([[{ cx: 300, y: 500, text: 'Faktura nr 12/2030' }]])))).toEqual({ ok: false, code: 'noDates', error: PDF_MESSAGES.noDates })
    expect(await readZjazdyPdf(file('zly.pdf', '%PDF-1.4\n1 0 obj << /Type /Catalog'))).toEqual({ ok: false, code: 'broken', error: PDF_MESSAGES.broken })
    const missing = await readZjazdyPdf(join(dir, 'nie-ma.pdf'))
    expect(missing.ok).toBe(false)
    expect(!missing.ok && missing.error).toMatch(/^Nie udało się odczytać pliku/)
  })

  it('ponad 60 stron: czyta pierwsze 60 i mówi o tym w ostrzeżeniu (nie obcina po cichu)', async () => {
    const pages = [SAMPLE[0]!, ...Array.from({ length: 60 }, () => [])]
    const r = await readZjazdyPdf(file('dlugi.pdf', pdfOf(pages)))
    if (!r.ok) throw new Error(r.error)
    expect(r.warnings.filter((w) => w.kind === 'pages').map((w) => w.message)).toEqual(['Plik ma 61 stron – odczytano pierwsze 60.'])
    // The first page of the sample: 20.10 has its rows on the sample's second page (not here) – three days.
    expect(r.days.map((d) => d.date)).toEqual(['2030-10-12', '2030-10-13', '2030-10-19'])
  })

  it('strona obrócona (/Rotate 90, tekst obrócony z nią): współrzędne z widoku strony – te same dni co bez obrotu', async () => {
    const plain = await readZjazdyPdf(FIXTURE)
    const rotated = await readZjazdyPdf(file('obrocony.pdf', pdfOf(SAMPLE, { rotate: 90 })))
    if (!plain.ok || !rotated.ok) throw new Error('nie odczytano')
    expect(rotated.days).toEqual(plain.days)
    expect(rotated.warnings.map((w) => w.kind)).toEqual(plain.warnings.map((w) => w.kind))
  })

  it('odczyt oddaje pętlę zdarzeń między stronami (proces główny nie stoi) i ma limit czasu', async () => {
    // A pdfjs of two pages whose every call is answered at once (microtasks only).
    let ticked = false
    let seenAtPage2: boolean | null = null
    const page = (p: number) => ({
      getViewport: () => ({ transform: [1, 0, 0, -1, 0, 595], width: 842, height: 595 }),
      getTextContent: async () => ({ items: [{ str: `strona ${p}`, transform: [10, 0, 0, 10, 100, 500], width: 40, height: 10 }] }),
      cleanup: () => undefined
    })
    const doc = { numPages: 2, getPage: async (p: number) => (p === 2 && (seenAtPage2 = ticked), page(p)) }
    const util = { transform: (m: number[], n: number[]) => [m[0]! * n[0]! + m[2]! * n[1]!, m[1]! * n[0]! + m[3]! * n[1]!, m[0]! * n[2]! + m[2]! * n[3]!, m[1]! * n[2]! + m[3]! * n[3]!, m[0]! * n[4]! + m[2]! * n[5]! + m[4]!, m[1]! * n[4]! + m[3]! * n[5]! + m[5]!] }
    const quick = { getDocument: () => ({ promise: Promise.resolve(doc), destroy: async () => undefined }), Util: util }
    setImmediate(() => (ticked = true))
    const read = await pdfTextItems(pdfOf(SAMPLE), { lib: quick as never })
    expect(seenAtPage2).toBe(true)
    // y from the top of the page's view turned back up: 595 − (595 − 500) = 500.
    expect(read.items.map((i) => [i.str, i.x, i.y, i.page])).toEqual([
      ['strona 1', 100, 500, 1],
      ['strona 2', 100, 500, 2]
    ])

    // A file pdfjs never finishes: after the limit a message, and pdfjs stopped.
    let destroyed = 0
    const never = { getDocument: () => ({ promise: new Promise(() => undefined), destroy: async () => void destroyed++ }), Util: util }
    await expect(pdfTextItems(pdfOf(SAMPLE), { lib: never as never, timeoutMs: 30 })).rejects.toMatchObject({ problem: 'slow' })
    expect(destroyed).toBe(1)
    expect(await readZjazdyPdf(FIXTURE, { lib: never as never, timeoutMs: 30 })).toEqual({ ok: false, code: 'slow', error: PDF_MESSAGES.slow })
  })

  it('wpis do logu: tylko liczby i rodzaj błędu – bez ścieżki, nazwy pliku, przedmiotów i prowadzących', async () => {
    const secret = join(dir, 'Studia Tajne', 'plan Kowalskiego.pdf')
    const missing = await readZjazdyPdf(secret)
    expect(missing.ok).toBe(false)
    const lineMissing = zjazdyLogLine(missing)
    expect(lineMissing).toBe('import zjazdów: plik nieodczytany (read: ENOENT)')
    const ok = await readZjazdyPdf(FIXTURE)
    expect(zjazdyLogLine(ok)).toBe('import zjazdów: 5 dni, 9 zajęć, 1 ostrzeżeń')
    for (const line of [lineMissing, zjazdyLogLine(ok)]) expect(line).not.toMatch(/Tajne|Kowalsk|zjazdy\.pdf|Ekonomia|Testowy|[\\/]/)
    expect(zjazdyLogLine(await readZjazdyPdf(file('notatka2.pdf', 'tekst')))).toBe('import zjazdów: plik nieodczytany (notPdf)')
  })

  it('za duży plik – bez czytania przez pdfjs', async () => {
    await expect(pdfTextItems(new Uint8Array(PDF_MAX_BYTES + 1))).rejects.toMatchObject({ problem: 'tooBig' })
    await expect(pdfTextItems(new Uint8Array(PDF_MAX_BYTES + 1))).rejects.toBeInstanceOf(PdfReadError)
  })
})
