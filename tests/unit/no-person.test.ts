/**
 * Prośba bez osoby (UX-TEL-18, D1003): bez przedrostka „osoba: ?:” przed tytułem, a słowo dla braku osoby to jedno
 * stałe „bez osoby” (filtr, licznik, rytuał, nazwy w pasku i blokach).
 */
import { describe, expect, it } from 'vitest'
import { NO_PERSON_WORD, personName } from '@shared/model/rd'
import { caseName } from '@shared/engine/cases'
import type { RequestRecord } from '@shared/model/requests'

const rd = { people: [{ id: 'ania', name: 'Ania' }] } as unknown as Parameters<typeof personName>[0]

const request = (over: Partial<RequestRecord>): RequestRecord => ({ id: 'r1', kind: 'request', person: null, note: '', ...over } as RequestRecord)

describe('prośba bez osoby (D1003)', () => {
  it('jedno stałe słowo dla braku osoby', () => {
    expect(NO_PERSON_WORD).toBe('bez osoby')
    expect(personName(rd, null)).toBe('bez osoby')
    expect(personName(rd, 'ania')).toBe('Ania')
  })

  it('tytuł prośby bez osoby nie ma przedrostka „osoba: ?:”', () => {
    const name = (id: string | null) => personName(rd, id)
    expect(caseName(request({ note: 'Pomóc przy fakturze' }), name)).toBe('Pomóc przy fakturze')
    expect(caseName(request({ person: 'ania', note: 'Pomóc' }), name)).toBe('Ania: Pomóc')
    expect(caseName(request({ note: '' }), name)).toBe('bez osoby')
  })
})
