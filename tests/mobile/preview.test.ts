/**
 * Podgląd załącznika na telefonie (TEL5, T4265): co aplikacja pokazuje sama – obraz, PDF, tekst – po nazwie pliku; reszta
 * (strona, SVG, program, dokument pakietu biurowego) „na komputerze”.
 */
import { describe, expect, it } from 'vitest'
import { NO_PREVIEW_TEXT, previewOf } from '../../src/mobile/host/preview'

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
