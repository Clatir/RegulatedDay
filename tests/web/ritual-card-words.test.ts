/**
 * The words and keys of the ritual's card (D907, D909, D910, D912; T5100–T5104): the note under „Jak minął dzień?”, how many
 * blocks are rated, „N zadania zrobione” (Polish plural), what a click on a chosen rating does (takes it off), the rating of a
 * selection, and which key of the card is which action – pure, without a DOM.
 */
import { describe, expect, it } from 'vitest'
import type { FeltItem } from '@shared/engine/felt'
import type { FeltCost, FeltSource } from '@shared/model/events'
import { FELT_DEFAULT_TEXT as BAR_DEFAULT_TEXT } from '@shared/widget'
import { ALL_DEFAULT_TEXT, allDefaultName, FELT_DEFAULT_TEXT, feltNote, feltReset, feltResetText, feltRestoreEvents, groupFeel, legacyText, liveWrites, pickedFeel, ratedText, ritualKey, takesOff, rowStep, tasksDoneText, type Write } from '@renderer/features/ritual/ritualCard'

const item = (id: string, feel: FeltCost | null = null, src: FeltSource | null = null): FeltItem => ({
  id,
  kind: 'block',
  category: 'analiza',
  person: null,
  from: 0,
  to: 60_000,
  minutes: 1,
  own: feel == null && src == null ? null : { feel, at: 1, src },
  legacy: null
})
/** An item whose category was answered in the ritual before 1.52 (`cost.felt`). */
const old = (id: string, legacy: FeltCost, feel: FeltCost | null = null, src: FeltSource | null = null): FeltItem => ({ ...item(id, feel, src), legacy })

describe('notka pod „Jak minął dzień?” (D909)', () => {
  it('z odpowiedzią: trafi do bloków bez własnej oceny · N z M ocenione', () => {
    const items = [item('a', 'heavier', 'bar'), item('b'), item('c', 'usual', 'ritual'), item('d'), item('e'), item('f')]
    expect(feltNote('usual', items)).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 2 z 6 ocenione')
    expect(feltNote('lighter', items)).toBe('„lżej” trafi do bloków bez własnej oceny · 2 z 6 ocenione')
  })
  it('bez odpowiedzi: N z M bloków ocenione z biegu · reszta domyślnie (D929); z oceną z rozwinięcia – bez „z biegu”', () => {
    expect(feltNote(null, [item('a', 'heavier', 'bar'), item('b', 'usual', 'panel'), item('c'), item('d'), item('e'), item('f')])).toBe('2 z 6 bloków ocenione z biegu · reszta domyślnie')
    expect(feltNote(null, [item('a', 'heavier', 'bar'), item('b', 'usual', 'ritual'), item('c')])).toBe('2 z 3 bloków ocenione · reszta domyślnie')
    // Every one rated: no „reszta”.
    expect(feltNote(null, [item('a', 'heavier', 'bar')])).toBe('1 z 1 bloku oceniony z biegu')
    expect(feltNote(null, [item('a', 'heavier', 'bar'), item('b', 'usual', 'ritual')])).toBe('2 z 2 bloków ocenione')
  })
  it('bez żadnej oceny – krótko, bez „z biegu”: „N bloków · domyślnie” (D937); ocena zdjęta (null) to brak oceny', () => {
    expect(feltNote(null, [item('a'), item('b'), item('c'), item('d'), item('e')])).toBe('5 bloków · domyślnie')
    expect(feltNote(null, [item('a'), item('b')])).toBe('2 bloki · domyślnie')
    expect(feltNote(null, [item('a', null, 'ritual')])).toBe('1 blok · domyślnie')
  })
  it('podsumowanie rozwiniętych bloków: K z M bloków ocenione', () => {
    expect(ratedText([item('a', 'lighter', 'ritual'), item('b'), item('c', null, 'bar')])).toBe('1 z 3 bloków oceniony')
    expect(ratedText([item('a', 'lighter', 'ritual')])).toBe('1 z 1 bloku oceniony')
  })
  it('odmiana wg N (T5122): 1 – „oceniony”, 2–4 (22–24) – „ocenione”, 0, 5–21, 25… – „ocenionych”; „reszta” tylko, gdy coś zostało', () => {
    const many = (n: number, m: number, src: FeltSource = 'bar') => Array.from({ length: m }, (_, i) => (i < n ? item(`x${i}`, 'usual', src) : item(`y${i}`)))
    expect(feltNote(null, many(1, 6))).toBe('1 z 6 bloków oceniony z biegu · reszta domyślnie')
    expect(feltNote(null, many(2, 6))).toBe('2 z 6 bloków ocenione z biegu · reszta domyślnie')
    expect(feltNote(null, many(5, 6))).toBe('5 z 6 bloków ocenionych z biegu · reszta domyślnie')
    expect(feltNote(null, many(6, 6))).toBe('6 z 6 bloków ocenionych z biegu')
    expect(feltNote(null, many(12, 30, 'ritual'))).toBe('12 z 30 bloków ocenionych · reszta domyślnie')
    expect(feltNote(null, many(22, 30, 'ritual'))).toBe('22 z 30 bloków ocenione · reszta domyślnie')
    expect(feltNote(null, many(21, 30, 'ritual'))).toBe('21 z 30 bloków ocenionych · reszta domyślnie')
    expect(feltNote('usual', many(1, 6))).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 1 z 6 oceniony')
    expect(feltNote('usual', many(5, 6))).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 5 z 6 ocenionych')
    expect(feltNote('usual', many(0, 6))).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 0 z 6 ocenionych')
    expect(ratedText(many(0, 3))).toBe('0 z 3 bloków ocenionych')
    expect(ratedText(many(1, 3))).toBe('1 z 3 bloków oceniony')
    expect(ratedText(many(3, 3))).toBe('3 z 3 bloków ocenione')
    expect(ratedText(many(5, 7))).toBe('5 z 7 bloków ocenionych')
  })
  it('odpowiedź kategorii sprzed 1.52 (cost.felt) liczy się jako ocena – nie „z biegu”; własna ocena ma pierwszeństwo', () => {
    expect(feltNote(null, [old('a', 'heavier'), item('b')])).toBe('1 z 2 bloków oceniony · reszta domyślnie')
    expect(feltNote(null, [old('a', 'heavier'), item('b', 'usual', 'bar'), item('c')])).toBe('2 z 3 bloków ocenione · reszta domyślnie')
    expect(feltNote('usual', [old('a', 'heavier'), item('b')])).toBe('„jak zwykle” trafi do bloków bez własnej oceny · 1 z 2 oceniony')
    // Taken off (null) its own: the category's answer of before 1.52 counts again.
    expect(ratedText([old('a', 'lighter', null, 'ritual'), item('b')])).toBe('1 z 2 bloków oceniony')
    expect(legacyText('lighter')).toBe('kategoria: lżej (przed 1.52)')
    expect(legacyText('usual')).toBe('kategoria: jak zwykle (przed 1.52)')
    expect(legacyText('heavier')).toBe('kategoria: ciężej (przed 1.52)')
  })
})

describe('zapisy w toku (D912): wartość pokazywana do odczytu po zapisie', () => {
  const w = (after: number | null, token = 1): Write<string> => ({ value: 'x', after, token })
  it('w drodze (after null) – zawsze; po zapisie – do odczytu zaczętego po nim (numer > after)', () => {
    const m = new Map([
      ['going', w(null)],
      ['ended', w(3)]
    ])
    expect([...liveWrites(m, 1).keys()]).toEqual(['going', 'ended'])
    // The read 3 began before the write ended (it may not hold it); the read 4 – after.
    expect([...liveWrites(m, 3).keys()]).toEqual(['going', 'ended'])
    expect([...liveWrites(m, 4).keys()]).toEqual(['going'])
  })
})

describe('„Wszystkie zrobione” (D912): odmiana', () => {
  it('2–4 „zadania zrobione”, 5+ „zadań zrobionych”, 12–14 i 22 jak po polsku', () => {
    expect(tasksDoneText(1)).toBe('1 zadanie zrobione')
    expect(tasksDoneText(2)).toBe('2 zadania zrobione')
    expect(tasksDoneText(4)).toBe('4 zadania zrobione')
    expect(tasksDoneText(5)).toBe('5 zadań zrobionych')
    expect(tasksDoneText(12)).toBe('12 zadań zrobionych')
    expect(tasksDoneText(22)).toBe('22 zadania zrobione')
  })
})

describe('klik w wybraną ocenę ją zdejmuje (D910)', () => {
  it('jedna ocena: inna – ta; ta sama – null', () => {
    expect(pickedFeel(null, 'usual')).toBe('usual')
    expect(pickedFeel('lighter', 'usual')).toBe('usual')
    expect(pickedFeel('usual', 'usual')).toBeNull()
  })
  it('zaznaczone: gdy wszystkie mają już tę ocenę – zdejmuje; inaczej daje ją wszystkim', () => {
    const items = [item('a', 'heavier', 'bar'), item('b', 'heavier', 'ritual'), item('c'), item('d', null, 'ritual')]
    expect(groupFeel(items, ['a', 'b'], 'heavier')).toBeNull()
    expect(groupFeel(items, ['a', 'b', 'c'], 'heavier')).toBe('heavier')
    expect(groupFeel(items, ['c', 'd'], 'usual')).toBe('usual')
    expect(groupFeel(items, ['a', 'b'], 'lighter')).toBe('lighter')
  })
})

describe('klawisze karty rytuału (D912)', () => {
  const key = (k: string, code: string, mods: Partial<Record<'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'repeat', boolean>> = {}) => ritualKey({ key: k, code, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false, repeat: false, ...mods })
  it('↑ ↓ – wiersz, Enter – „Zgadza się”, Ctrl+Enter – zamknij, Spacja – zaznacz', () => {
    expect(key('ArrowDown', 'ArrowDown')).toEqual({ kind: 'move', step: 1 })
    expect(key('ArrowUp', 'ArrowUp')).toEqual({ kind: 'move', step: -1 })
    expect(key('Enter', 'Enter')).toEqual({ kind: 'ok' })
    expect(key('Enter', 'NumpadEnter')).toEqual({ kind: 'ok' })
    expect(key('Enter', 'Enter', { ctrlKey: true })).toEqual({ kind: 'close' })
    expect(key(' ', 'Space')).toEqual({ kind: 'select' })
  })
  it('1 / 2 / 3 – lżej / jak zwykle / ciężej (klawisz fizyczny i klawiatura numeryczna)', () => {
    expect(key('1', 'Digit1')).toEqual({ kind: 'rate', feel: 'lighter' })
    expect(key('2', 'Digit2')).toEqual({ kind: 'rate', feel: 'usual' })
    expect(key('3', 'Digit3')).toEqual({ kind: 'rate', feel: 'heavier' })
    expect(key('3', 'Numpad3')).toEqual({ kind: 'rate', feel: 'heavier' })
    // AZERTY: the physical key, not the character.
    expect(key('&', 'Digit1')).toEqual({ kind: 'rate', feel: 'lighter' })
    // The numeric pad without NumLock is a key of moving, never a rating.
    expect(key('End', 'Numpad1')).toBeNull()
  })
  it('z innymi modyfikatorami – nic (Ctrl+1…9 – ekrany, Shift+↓ – zaznaczanie, Alt, AltGr)', () => {
    expect(key('1', 'Digit1', { ctrlKey: true })).toBeNull()
    expect(key('!', 'Digit1', { shiftKey: true })).toBeNull()
    expect(key('ArrowDown', 'ArrowDown', { shiftKey: true })).toBeNull()
    expect(key('ArrowDown', 'ArrowDown', { altKey: true })).toBeNull()
    expect(key('Enter', 'Enter', { ctrlKey: true, shiftKey: true })).toBeNull()
    expect(key('Enter', 'Enter', { ctrlKey: true, altKey: true })).toBeNull()
    expect(key(' ', 'Space', { ctrlKey: true })).toBeNull()
    expect(key('4', 'Digit4')).toBeNull()
    expect(key('Escape', 'Escape')).toBeNull()
  })
  it('przytrzymany klawisz (repeat): ocena, Enter, Spacja i Ctrl+Enter – „held” (połknięty, nic nie robi); strzałki idą dalej', () => {
    expect(key('1', 'Digit1', { repeat: true })).toEqual({ kind: 'held' })
    expect(key('Enter', 'Enter', { repeat: true })).toEqual({ kind: 'held' })
    expect(key('Enter', 'Enter', { ctrlKey: true, repeat: true })).toEqual({ kind: 'held' })
    expect(key(' ', 'Space', { repeat: true })).toEqual({ kind: 'held' })
    expect(key('ArrowDown', 'ArrowDown', { repeat: true })).toEqual({ kind: 'move', step: 1 })
    // Not the card's when pressed once – not when held either.
    expect(key('1', 'Digit1', { ctrlKey: true, repeat: true })).toBeNull()
    expect(key('4', 'Digit4', { repeat: true })).toBeNull()
  })
  it('następny wiersz: z wiersza – sąsiedni; spoza wierszy – pierwszy za fokusem w dół, ostatni przed nim w górę; na końcu – nic', () => {
    const rows = ['r1', 'r2', 'r3']
    // Positions in the document: the focus at 1.5 lies between r1 and r2.
    const at: Record<string, number> = { r1: 1, r2: 2, r3: 3, gap: 1.5, top: 0, bottom: 4 }
    const before = (a: string, b: string) => at[a]! < at[b]!
    expect(rowStep(rows, 'r1', 1, before)).toBe('r2')
    expect(rowStep(rows, 'r2', -1, before)).toBe('r1')
    expect(rowStep(rows, 'r3', 1, before)).toBeNull()
    expect(rowStep(rows, 'r1', -1, before)).toBeNull()
    expect(rowStep(rows, 'gap', 1, before)).toBe('r2')
    expect(rowStep(rows, 'gap', -1, before)).toBe('r1')
    expect(rowStep(rows, 'top', 1, before)).toBe('r1')
    expect(rowStep(rows, 'bottom', -1, before)).toBe('r3')
    expect(rowStep([], 'top', 1, before)).toBeNull()
    // Nothing before the focus going up (the card itself, above every row): none – no wrap to the last row.
    expect(rowStep(rows, 'top', -1, before)).toBeNull()
  })
})

describe('domyślne „jak zwykle” (D928, D931, D933)', () => {
  it('dopisek „domyślnie”; klik w domyślny (bez własnej) – zapis tej wartości, klik we własną wybraną – zdjęcie', () => {
    expect(FELT_DEFAULT_TEXT).toBe('domyślnie')
    // One word on every screen: the bar's (T5152).
    expect(FELT_DEFAULT_TEXT).toBe(BAR_DEFAULT_TEXT)
    // The default shown has no rating of its own behind it: a click gives it one (D933).
    expect(pickedFeel(null, 'usual')).toBe('usual')
    expect(pickedFeel('usual', 'usual')).toBeNull()
  })

  it('„Wszystkie domyślnie” (D937): dymek wg N („1 blok wrócił”, „3 bloki wróciły”, „5 bloków wróciło” do domyślnej oceny)', () => {
    expect(ALL_DEFAULT_TEXT).toBe('Wszystkie domyślnie')
    expect(feltResetText(1)).toBe('1 blok wrócił do domyślnej oceny')
    expect(feltResetText(3)).toBe('3 bloki wróciły do domyślnej oceny')
    expect(feltResetText(5)).toBe('5 bloków wróciło do domyślnej oceny')
    expect(feltResetText(22)).toBe('22 bloki wróciły do domyślnej oceny')
  })

  it('D950: takesOff – tylko dzień bez znacznika, bez odpowiedzi dnia i bez oceny sprzed 1.52 za zdejmowanymi wierszami', () => {
    const none = [{ legacy: null }]
    expect(takesOff(true, null, none)).toBe(true)
    expect(takesOff(true, null, [])).toBe(true)
    expect(takesOff(true, 'heavier', none)).toBe(false)
    expect(takesOff(true, null, [{ legacy: null }, { legacy: 'lighter' }])).toBe(false)
    expect(takesOff(false, null, none)).toBe(false)
  })

  it('D950: dzień bez domyślnej – „Zdejmij oceny” i dymek „1 ocena zdjęta”, „2 oceny zdjęte”, „5 ocen zdjętych”; z domyślną – bez zmian', () => {
    expect(allDefaultName(true)).toBe('Zdejmij oceny')
    expect(allDefaultName(false)).toBe('Wszystkie domyślnie')
    expect(feltResetText(1, true)).toBe('1 ocena zdjęta')
    expect(feltResetText(2, true)).toBe('2 oceny zdjęte')
    expect(feltResetText(5, true)).toBe('5 ocen zdjętych')
    expect(feltResetText(22, true)).toBe('22 oceny zdjęte')
    expect(feltResetText(3, false)).toBe('3 bloki wróciły do domyślnej oceny')
    expect(feltResetText(3)).toBe('3 bloki wróciły do domyślnej oceny')
  })

  it('„Cofnij” przywraca poprzednie oceny: jedno block.felt na wartość, źródło i chwilę (z paska zostaje „z paska HH:MM”); zmienione od tej pory – zostają', () => {
    const before = [
      { id: 'a', own: { feel: 'heavier' as const, at: 100, src: 'bar' as const } },
      { id: 'b', own: { feel: 'lighter' as const, at: 200, src: 'ritual' as const } },
      { id: 'c', own: { feel: 'lighter' as const, at: 200, src: 'ritual' as const } },
      { id: 'd', own: { feel: 'usual' as const, at: 300, src: null } }
    ]
    // „c” rated again since: it stays as it is now. The reset's own instant is 1 (`item`).
    const now = [item('a', null, 'ritual'), item('b', null, 'ritual'), item('c', 'heavier', 'ritual'), item('d', null, 'ritual')]
    expect(feltRestoreEvents('2026-11-13', before, now, 1)).toEqual([
      { k: 'block.felt', day: '2026-11-13', at: 100, ids: ['a'], feel: 'heavier', src: 'bar' },
      { k: 'block.felt', day: '2026-11-13', at: 200, ids: ['b'], feel: 'lighter', src: 'ritual' },
      { k: 'block.felt', day: '2026-11-13', at: 300, ids: ['d'], feel: 'usual' }
    ])
    expect(feltRestoreEvents('2026-11-13', before, [item('a', 'lighter', 'ritual')], 1)).toEqual([])
  })

  it('„Cofnij” (T5149): blok zdjęty od tej pory jeszcze raz (inna chwila niż zdjęcie hurtem) albo bez żadnej oceny – zostaje, jak jest', () => {
    const before = [
      { id: 'a', own: { feel: 'heavier' as const, at: 100, src: 'bar' as const } },
      { id: 'b', own: { feel: 'lighter' as const, at: 200, src: 'ritual' as const } }
    ]
    const now = [{ ...item('a'), own: { feel: null, at: 999, src: 'panel' as const } }, item('b')]
    expect(feltRestoreEvents('2026-11-13', before, now, 1)).toEqual([])
  })

  it('T5166: notka dnia zamkniętego bez znacznika – bez „domyślnie”', () => {
    const items = [item('a', 'heavier', 'bar'), item('b'), item('c')]
    expect(feltNote(null, items, true)).toBe('1 z 3 bloków oceniony z biegu')
    expect(feltNote(null, [item('b'), item('c')], true)).toBe('0 z 2 bloków ocenionych')
    expect(feltNote('heavier', items, true)).toBe('„ciężej” trafi do bloków bez własnej oceny · 1 z 3 oceniony')
  })

  it('„Wszystkie domyślnie” (T5149, T5155): zdejmuje każdą własną ocenę poza tą z zapisem karty w toku (właśnie klikniętą – zostaje i nie wraca z „Cofnij”)', () => {
    const items = [item('a', 'heavier', 'bar'), item('b'), item('c', 'lighter', 'ritual'), old('d', 'usual')]
    expect(feltReset(items, items, (id) => id === 'c')).toEqual({ ids: ['a'], before: [{ id: 'a', own: { feel: 'heavier', at: 1, src: 'bar' } }] })
    expect(feltReset(items, items, () => false)).toEqual({ ids: ['a', 'c'], before: [{ id: 'a', own: { feel: 'heavier', at: 1, src: 'bar' } }, { id: 'c', own: { feel: 'lighter', at: 1, src: 'ritual' } }] })
  })

  it('„Wszystkie domyślnie” (T5162): tylko bloki pokazane w karcie, oceny ze świeżego odczytu', () => {
    const fresh = [item('a', 'lighter', 'bar'), item('b'), item('x', 'heavier', 'bar')]
    // The card showed „a” unrated (rated on the bar since) and not „x” at all.
    expect(feltReset(fresh, [item('a'), item('b')], () => false)).toEqual({ ids: ['a'], before: [{ id: 'a', own: { feel: 'lighter', at: 1, src: 'bar' } }] })
  })

  it('wiele bloków o tej samej ocenie – w porcjach po MAX_FELT_IDS', () => {
    const before = Array.from({ length: 450 }, (_, i) => ({ id: `x${i}`, own: { feel: 'heavier' as const, at: 5, src: 'ritual' as const } }))
    const out = feltRestoreEvents('2026-11-13', before, before.map((x) => item(x.id, null, 'ritual')), 1)
    expect(out.map((e) => (e.ids as string[]).length)).toEqual([200, 200, 50])
  })
})
