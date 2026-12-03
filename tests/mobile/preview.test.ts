/**
 * Podgląd załącznika na telefonie (TEL5, T4265): co aplikacja pokazuje sama – obraz, PDF, tekst – po nazwie pliku; reszta
 * (strona, SVG, program, dokument pakietu biurowego) „na komputerze”.
 */
import { describe, expect, it } from 'vitest'
import { NO_PREVIEW_TEXT, PREVIEW_MAX_BYTES, TEXT_CUT_LINE, previewOf, previewText, tooBigText } from '../../src/mobile/host/preview'

describe('T4265: podgląd załącznika po nazwie pliku', () => {
  it('obraz, PDF i tekst – tak; strona, SVG, program i dokument pakietu biurowego – „na komputerze”', () => {
    expect(previewOf('zdjęcie.JPG')).toEqual({ kind: 'image', type: 'image/jpeg' })
    expect(previewOf('skan.heic').kind).toBe('image')
    expect(previewOf('umowa.pdf')).toEqual({ kind: 'pdf', type: 'application/pdf' })
    expect(previewOf('notatka.txt')).toEqual({ kind: 'text', type: 'text/plain' })
    for (const name of ['strona.html', 'rysunek.svg', 'setup.exe', 'raport.docx', 'bez-rozszerzenia']) expect(previewOf(name).kind, name).toBe('none')
    expect(NO_PREVIEW_TEXT).toContain('na komputerze')
  })
})

describe('T4267: tekst w podglądzie', () => {
  it('ucięty w środku znaku UTF-8 – bez znaku zastępczego, z informacją o cięciu', () => {
    const bytes = new TextEncoder().encode('aż'.repeat(10))
    // „ż” has two bytes: a cut after the first of them leaves it out whole.
    const cutInside = previewText(bytes, 2)
    expect(cutInside).toEqual({ text: 'a', cut: true })
    expect(cutInside.text).not.toContain('�')
    expect(previewText(bytes, 3)).toEqual({ text: 'aż', cut: true })
    expect(previewText(bytes)).toEqual({ text: 'aż'.repeat(10), cut: false })
    expect(TEXT_CUT_LINE).toContain('całość na komputerze')
  })
})

describe('T4267: plik za duży do podglądu', () => {
  it('rozmiar tuż ponad limitem nie wygląda jak limit: jedno miejsce po przecinku, w górę (przegląd TEL3, runda 3)', () => {
    const MB = 1024 * 1024
    expect(tooBigText(PREVIEW_MAX_BYTES + 1)).toContain('(25,1 MB, najwięcej 25 MB)')
    expect(tooBigText(26 * MB)).toContain('(26 MB, najwięcej 25 MB)')
    expect(tooBigText(Math.round(40.33 * MB))).toContain('(40,4 MB,')
  })
})
