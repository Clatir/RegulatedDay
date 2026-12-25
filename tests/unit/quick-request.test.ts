/**
 * A request straight from a field „Do Skrzynki” (D1122): „Imię: treść” of a known person, the line under the field before Enter, an unknown
 * name, and the words said after the save and before a pasted list.
 */
import { describe, expect, it } from 'vitest'
import { pastedLines, pasteQuestion } from '@shared/quickList'
import { pickPerson, quickEntry, quickEntryPreview, splitPerson, type QuickPeople } from '@shared/quickRequest'
import { quickSavedText } from '@shared/quickSaid'

const people: QuickPeople = { on: true, people: [{ id: 'ola', name: 'Ola' }, { id: 'lucja', name: 'Łucja' }, { id: 'ca', name: 'Ciocia Ania' }] }
const TODAY = '2026-11-12'
const read = (text: string, o: { people?: QuickPeople; asRequest?: boolean } = {}) => quickEntry(text, { today: TODAY, categories: [{ id: 'analiza', name: 'Analiza' }], people: o.people ?? people, asRequest: o.asRequest })
const line = (text: string, o: { people?: QuickPeople; asRequest?: boolean } = {}) => {
  const p = quickEntryPreview(read(text, o))
  return p && [p.head, p.rest].filter(Boolean).join(' · ')
}

describe('„Imię: treść” – prośba znanej osoby', () => {
  it('„Ola: sprawdzić umowę 10m @jutro” – prośba Oli, treść bez słów, 10 min i wykonać jutro; pod polem to przed zapisem', () => {
    const e = read('Ola: sprawdzić umowę 10m @jutro')
    expect(e.request?.person?.id).toBe('ola')
    expect(e.words).toMatchObject({ title: 'sprawdzić umowę', estimateMin: 10, doDate: '2026-11-13' })
    expect(line('Ola: sprawdzić umowę 10m @jutro')).toBe('Prośba: Ola · Wykonać: jutro · 10 min')
  })

  it('imię bez względu na wielkość liter i polskie znaki, także dwuwyrazowe; prośba nie ma podkategorii – „#anal” zostaje w treści', () => {
    expect(read('ola:  klucze').request?.person?.id).toBe('ola')
    expect(read('lucja: klucze').request?.person?.id).toBe('lucja')
    expect(read('Ciocia Ania: klucze').request?.person?.id).toBe('ca')
    expect(read('Ola: raport #anal').words).toMatchObject({ title: 'raport #anal', categoryId: null })
  })

  it('dwukropek bez znanej osoby na początku – zadanie: „Uwaga: …”, „10:30 …”, adres https:, imię w środku', () => {
    for (const text of ['Uwaga: gaz', '10:30 dentysta', 'https://example.com/a', 'Zadzwonić do Ola: pilne', 'Olaf: rower']) expect([text, read(text).request]).toEqual([text, null])
    expect(splitPerson('https://example.com', people.people)).toBeNull()
  })

  it('nieznane imię: pod polem, że powstanie zadanie; „10:30” i adres nie są imieniem', () => {
    expect(line('Kasia: oddać książkę !jutro')).toBe('Zadanie · „Kasia” nie ma na liście osób · Termin: jutro')
    expect(line('10:30 dentysta')).toBeNull()
    expect(line('https://example.com/a')).toBeNull()
    expect(line('Kupić mleko: dwa litry')).toBeNull()
  })

  it('pole otwarte jako prośba („+ Prośba do kolejki”, „bez osoby”): bez imienia – prośba bez osoby; imię na początku wygrywa', () => {
    expect(line('paczka 20m', { asRequest: true })).toBe('Prośba: bez osoby · 20 min')
    expect(line('', { asRequest: true })).toBe('Prośba: bez osoby')
    expect(read('Ola: paczka', { asRequest: true }).request?.person?.id).toBe('ola')
  })

  it('dwie osoby o tym samym imieniu bez polskich znaków: ta napisana dokładnie tak; nazwa z dwukropkiem – w całości, najdłuższa', () => {
    const list = [{ id: 'l1', name: 'Łukasz' }, { id: 'l2', name: 'Lukasz' }, { id: 'firma', name: 'Firma' }, { id: 'fm', name: 'Firma: Marek' }]
    const of = (text: string) => {
      const s = splitPerson(text, list)
      return s && [s.person.id, s.rest]
    }
    expect(of('Lukasz: rower')).toEqual(['l2', 'rower'])
    expect(of('Łukasz: rower')).toEqual(['l1', 'rower'])
    expect(of('łukasz: rower')).toEqual(['l1', 'rower'])
    expect(of('firma: marek: paczka 10:30')).toEqual(['fm', 'paczka 10:30'])
    expect(of('Firma: paczka 10:30')).toEqual(['firma', 'paczka 10:30'])
  })

  it('przycisk osoby: imię na początku zamiast innego, „bez osoby” je zdejmuje, wybrany naciśnięty ponownie – znowu zadanie', () => {
    const list = [{ id: 'ola', name: 'Ola' }, { id: 'fm', name: 'Firma: Marek' }]
    const [ola, firma] = list as [(typeof list)[0], (typeof list)[0]]
    const press = (text: string, picked: (typeof list)[0] | null, asRequest = true) => pickPerson(text, list, { picked, selected: splitPerson(text, list)?.person.id ?? null, asRequest })
    expect(press('paczka', firma)).toEqual({ text: 'Firma: Marek: paczka', asRequest: true })
    expect(press('Firma: Marek: paczka', ola)).toEqual({ text: 'Ola: paczka', asRequest: true })
    expect(press('Ola: paczka', null, false)).toEqual({ text: 'paczka', asRequest: true })
    expect(press('Ola: paczka', ola)).toEqual({ text: 'paczka', asRequest: false })
    expect(press('paczka', null)).toEqual({ text: 'paczka', asRequest: false })
    expect(press('x'.repeat(200), ola).text).toHaveLength(200)
  })

  it('moduł „Prośby” wyłączony: imię nic nie robi; pole otwarte jako prośba – robi', () => {
    const off: QuickPeople = { on: false, people: people.people }
    expect(read('Ola: paczka', { people: off }).request).toBeNull()
    expect(line('Kasia: paczka', { people: off })).toBeNull()
    expect(read('Ola: paczka', { people: off, asRequest: true }).request?.person?.id).toBe('ola')
  })

  it('po zapisie i przed wklejoną listą mówi, że to prośby', () => {
    expect(quickSavedText('Ola – sprawdzić umowę', { request: true })).toBe('Dodano prośbę: Ola – sprawdzić umowę')
    expect(quickSavedText('Ola – klucze', { request: true, placed: 'jutro 15:00' })).toBe('Dodano na oś: Prośba: Ola – klucze – jutro 15:00')
    const list = pastedLines('Ola: a\nb\nc')!
    expect(pasteQuestion(list, false, 1)).toBe('Dodać 3 sprawy, w tym 1 prośbę? · Enter · Esc – jeden tytuł')
    expect(pasteQuestion(list, false)).toBe('Dodać 3 sprawy? · Enter · Esc – jeden tytuł')
  })
})
