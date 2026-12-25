/**
 * D1108, D1110: the morning plan's list „do decyzji” counted without React – the rows with their answers „bez zmian” chosen, what „Zatwierdź” writes for them
 * (each the very write of the old card's own button) and its words beforehand. Nothing that changes the plan goes in without a click; a day whose end of work is
 * not clear has no answer chosen and waits.
 */
import { describe, expect, it } from 'vitest'
import { dayRaw, setAsked, setSessionAnswer } from '@shared/data/dayEdits'
import { deadlineAskKey, deadlineSkippedRaw } from '@shared/engine/caseDates'
import { checkinPools, USUAL_ANSWERS } from '@shared/engine/checkin'
import { behindAskKey } from '@shared/engine/morning'
import { answerOf, ENERGY_ORDER_ASKED, fixesLeave, fixesLeft, GOALS_ASKED, morningBarDetail, morningClosing, morningHeadText, morningRows, morningSavedText, morningWrite, NO_ANSWER, ownRows, picksBack, picksWithout, SIDE_B_ASKED, writesSideB, type MorningDay, type MorningListInput, type MorningPicks } from '@shared/engine/morningList'
import { seriesAnswerRaw } from '@shared/engine/series'
import type { WeekFix } from '@shared/engine/weekFixes'
import { WORSE_DAY_ASKED } from '@shared/engine/worseDay'
import { placeLogical } from '@shared/time/day'
import type { Answer } from '@shared/model/events'

const DATE = '2026-10-21'
const YESTERDAY = '2026-10-20'
const NONE: MorningListInput = {
  date: DATE,
  checkin: null,
  days: [],
  worse: null,
  behind: [],
  sessions: [],
  holidays: [],
  series: [],
  dayType: 'zwykly',
  lighter: false,
  deadlines: [],
  order: null,
  sideB: null,
  goals: null,
  boundary: null
}
/** Minutes of a day's grid from 04:00: 17:40 = 820. */
const closed: MorningDay = { date: YESTERDAY, presence: true, end: { clear: true, at: 820, noWork: false } }
const ALL: MorningListInput = {
  ...NONE,
  checkin: { shortNight: null },
  days: [{ date: '2026-10-19', presence: true, end: { clear: false, at: 765, noWork: false }, explain: { from: placeLogical('2026-10-19', 16 * 60 + 45), asProject: true } }, closed],
  worse: ['head'],
  behind: [{ day: YESTERDAY, block: 'b', name: 'Pisanie', from: 1000, behind: true, end: 1080, task: null }],
  sessions: [{ id: 'ny', name: 'NY' }],
  holidays: [{ date: '2026-10-26', text: '26.10 święto – zostawić sesję NY?', sessions: ['ny'], lectures: ['l1'] }],
  series: [{ blockId: 's1', name: 'Angielski' }],
  lighter: true,
  deadlines: [
    { id: 't1', title: 'Umowa', due: 'dziś' },
    { id: 't2', title: 'Faktura', due: 'po terminie' }
  ],
  order: 'Ułóż pod energię: Analiza przed Nauką',
  sideB: '12.10–18.10',
  goals: { month: '2026-10', name: 'październik' },
  boundary: '17:45'
}
const row = (i: MorningListInput, id: string) => morningRows(i).find((r) => r.id === id)!
const labels = (i: MorningListInput, id: string) => row(i, id).choices.map((c) => c.label)

describe('lista „do decyzji” – wiersz na każdą sprawę (D1108)', () => {
  it('nic do decyzji: bez wierszy; „Zatwierdź” zostaje przy samej granicy', () => {
    expect(morningRows(NONE)).toEqual([])
    const w = morningWrite({ ...NONE, boundary: '17:45' })
    expect(w).toMatchObject({ checkin: null, finish: [], closes: [], files: [], today: [], goals: null, regenDay: false, worseDay: false, order: false, rows: [], waits: [] })
    expect(w.words).toEqual(['granica 17:45'])
    expect(morningWrite(NONE).words).toEqual([])
  })

  it('zwykły poranek z makiety: pięć spraw, wszystkie „bez zmian”, opis jednym zdaniem', () => {
    const i: MorningListInput = { ...NONE, checkin: { shortNight: null }, days: [closed], sessions: [{ id: 'ny', name: 'NY' }], deadlines: [{ id: 't1', title: 'Umowa', due: 'dziś' }], boundary: '17:45' }
    expect(morningRows(i).map((r) => [r.label, r.note, r.choices.find((c) => c.id === r.preset)?.label ?? null])).toEqual([
      ['Jak się czujesz?', null, 'jak zwykle'],
      ['Wczoraj: koniec pracy 17:40', null, 'jak zapisano'],
      ['Sesja NY dziś?', null, 'tak'],
      ['Termin: Umowa', 'dziś', 'pomiń']
    ])
    expect(labels(i, 'checkin')).toEqual(['jak zwykle', 'krótko spałem', 'pytania ▸'])
    expect(labels(i, 'deadline:t1')).toEqual(['pomiń', 'na dziś'])
    const w = morningWrite(i)
    expect(w.words.join(', ')).toBe('check-in jak zwykle, wczoraj jak zapisano, granica 17:45, sesja NY jak w planie, termin pominięty')
    expect(w.checkin).toEqual({ answers: USUAL_ANSWERS, fewer: false })
    expect(w.rows).toEqual(['checkin', `day:${YESTERDAY}`, 'session:ny', 'deadline:t1'])
  })

  it('kolejność: Ty i dni wcześniejsze, plan dnia, tydzień i miesiąc', () => {
    expect(morningRows(ALL).map((r) => r.id)).toEqual(['checkin', 'day:2026-10-19', `day:${YESTERDAY}`, 'worse', `behind:${YESTERDAY}:b`, 'session:ny', 'holiday:2026-10-26', 'series:s1', 'lighter', 'deadline:t1', 'deadline:t2', 'order', 'sideB', 'goals'])
  })

  it('nic, co zmienia plan, nie wchodzi bez zaznaczenia – także przy wszystkich wierszach naraz', () => {
    const w = morningWrite(ALL)
    expect(w).toMatchObject({ regenDay: false, worseDay: false, order: false, today: [], finish: [], goals: null })
    const today = w.files.find((f) => f.date === DATE)!.edit({ schema: 1, date: DATE, blocks: [{ id: 's1' }] }).raw
    expect(today.sessions).toEqual({ ny: 'yes' })
    expect(today.blocks).toEqual([{ id: 's1' }])
    expect(today).not.toHaveProperty('worseDay')
  })
})

describe('niezamknięte dni (D1110)', () => {
  it('potwierdzony koniec pracy: „jak zapisano” zaznaczone, godzina na wierszu i w zapisie zamknięcia', () => {
    const w = morningWrite({ ...NONE, days: [closed] })
    expect(w.closes).toEqual([{ row: `day:${YESTERDAY}`, date: YESTERDAY, how: 'asWritten', options: { end: 820 } }])
    expect(labels({ ...NONE, days: [closed] }, `day:${YESTERDAY}`)).toEqual(['jak zapisano', 'wolne', 'nie pamiętam'])
  })

  it('niejasny koniec: pytanie bez zaznaczonej odpowiedzi – „Zatwierdź” go nie zamyka i mówi to', () => {
    const w = morningWrite(ALL)
    expect(row(ALL, 'day:2026-10-19')).toMatchObject({ label: 'pn 19.10: koniec pracy 16:45?', preset: null })
    expect(w.closes.map((c) => c.date)).toEqual([YESTERDAY])
    expect(w.waits).toEqual([{ row: 'day:2026-10-19', label: 'pn 19.10: koniec pracy 16:45?', why: null }])
    expect(w.rows).not.toContain('day:2026-10-19')
  })

  it('dzień bez pracy z Twoją obecnością jest jasny; bez obecności pyta (zamrozi się jako wolny)', () => {
    const noWork = { clear: true, at: null, noWork: true }
    expect(row({ ...NONE, days: [{ date: YESTERDAY, presence: true, end: noWork }] }, `day:${YESTERDAY}`)).toMatchObject({ label: 'Wczoraj: bez pracy', preset: 'asWritten' })
    expect(row({ ...NONE, days: [{ date: YESTERDAY, presence: false, end: noWork }] }, `day:${YESTERDAY}`)).toMatchObject({ preset: null, note: 'bez Twojej obecności – bez odpowiedzi zamrozi się jako wolny' })
    // No word of the day's end (an older view): asked.
    expect(row({ ...NONE, days: [{ date: YESTERDAY, presence: true }] }, `day:${YESTERDAY}`)).toMatchObject({ label: 'Wczoraj: koniec pracy niezapisany', preset: null })
  })

  it('Twoja odpowiedź: „wolne” i „nie pamiętam” bez godziny końca, „pracowałem do …” z godziną, zły tekst czeka z powodem', () => {
    const id = 'day:2026-10-19'
    expect(morningWrite(ALL, { choice: { [id]: 'free' } }).closes[0]).toEqual({ row: id, date: '2026-10-19', how: 'free', options: {} })
    const from = placeLogical('2026-10-19', 16 * 60 + 45)
    const worked = morningWrite(ALL, { choice: { [id]: 'workedUntil' } })
    expect(worked.closes[0]).toEqual({ row: id, date: '2026-10-19', how: 'asWritten', options: { until: { choice: 'workedUntil', at: from } } })
    expect(worked.words[1]).toBe('pn 19.10: praca do 16:45')
    const at = placeLogical('2026-10-19', 18 * 60)
    expect(morningWrite(ALL, { choice: { [id]: 'projectUntil' }, until: { '2026-10-19': at } }).words[1]).toBe('pn 19.10: projekt do 18:00')
    const bad = morningWrite(ALL, { choice: { [id]: 'workedUntil' }, until: { '2026-10-19': { refused: 'Zła godzina' } } })
    expect(bad.closes.map((c) => c.date)).toEqual([YESTERDAY])
    expect(bad.waits).toEqual([{ row: id, label: 'pn 19.10: koniec pracy 16:45?', why: 'Zła godzina' }])
  })

  it('odznaczone „jak zapisano” zostawia wczoraj otwarte (D72); inne wiersze zawsze mają odpowiedź', () => {
    const w = morningWrite(ALL, { choice: { [`day:${YESTERDAY}`]: NO_ANSWER, 'session:ny': NO_ANSWER } })
    expect(w.closes).toEqual([])
    expect(w.waits.map((x) => x.row)).toEqual(['day:2026-10-19', `day:${YESTERDAY}`])
    expect(answerOf(row(ALL, 'session:ny'), { choice: { 'session:ny': NO_ANSWER } })).toBe('yes')
  })
})

describe('odpowiedzi w plikach dni', () => {
  /** Today's file after every row left „bez zmian” – the old cards' own buttons one after another. */
  const byCards = (file: Record<string, unknown>) => {
    let r = setAsked(dayRaw(file, DATE), WORSE_DAY_ASKED, 'no')
    r = setAsked(r, behindAskKey(YESTERDAY, 'b'), 'keep')
    r = setSessionAnswer(r, 'ny', 'yes')
    r = seriesAnswerRaw(r, DATE, 's1', true)
    r = setAsked(r, 'lighterDay', 'seen')
    r = deadlineSkippedRaw(deadlineSkippedRaw(r, DATE, 't1'), DATE, 't2')
    r = setAsked(r, ENERGY_ORDER_ASKED, 'leave')
    r = setAsked(r, SIDE_B_ASKED, 'seen')
    return setAsked(r, GOALS_ASKED, 'later')
  }

  it('jeden plik dnia ze wszystkimi odpowiedziami – każda to zapis przycisku dawnej karty; święto w pliku swojego dnia', () => {
    const w = morningWrite(ALL)
    const file = { schema: 1, date: DATE, blocks: [], asked: { inne: 'x' } }
    expect(w.files.map((f) => f.date)).toEqual([DATE, '2026-10-26'])
    const out = w.files[0]!.edit(file)
    expect(out.raw).toEqual(byCards(file))
    expect(out.rows).toEqual(['worse', `behind:${YESTERDAY}:b`, 'session:ny', 'series:s1', 'lighter', 'deadline:t1', 'deadline:t2', 'order', 'sideB', 'goals'])
    expect(out.raw.asked).toMatchObject({ inne: 'x' })
    expect(w.files[0]!.edit(null).raw).toMatchObject({ date: DATE })
    expect(w.files[1]!.edit(null)).toEqual({ raw: { schema: 1, date: '2026-10-26', asked: { holiday: 'yes' } }, rows: ['holiday:2026-10-26'] })
  })

  it('„nie” przy święcie odwołuje jego sesje i wykłady; „nie” przy sesji i „odwołaj” serii – zapis ich przycisków', () => {
    const w = morningWrite(ALL, { choice: { 'holiday:2026-10-26': 'no', 'session:ny': 'no', 'series:s1': 'cancel' } })
    expect(w.files[1]!.edit(null).raw).toMatchObject({ asked: { holiday: 'no' }, sessions: { ny: 'no' }, cancelled: { l1: true } })
    expect(w.files[0]!.edit(null).raw).toMatchObject({ sessions: { ny: 'no' }, asked: { 'series:s1': 'no' } })
    expect(w.words).toEqual(expect.arrayContaining(['sesja NY odwołana', 'święto 26.10 – odwołane', 'Angielski – odwołany']))
  })

  it('sprawa odpowiedziana w międzyczasie (inny komputer – karta jeszcze stara) zostaje przy swojej odpowiedzi: niezapisana, niepoliczona', () => {
    const w = morningWrite(ALL)
    let file = setSessionAnswer(dayRaw(null, DATE), 'ny', 'no')
    file = seriesAnswerRaw(file, DATE, 's1', false)
    file = setAsked(file, behindAskKey(YESTERDAY, 'b'), 'done')
    file = setAsked(file, 'lighterDay', 'later')
    file = deadlineSkippedRaw(file, DATE, 't1')
    file = setAsked(file, deadlineAskKey('t2'), 'other')
    file = setAsked(file, ENERGY_ORDER_ASKED, 'arranged')
    file = setAsked(setAsked(file, SIDE_B_ASKED, 'seen'), GOALS_ASKED, 'later')
    file = { ...file, worseDay: { at: 1, earlierMin: 60 } }
    expect(w.files[0]!.edit(file)).toEqual({ raw: file, rows: [] })
    const one = w.files[0]!.edit(setSessionAnswer(dayRaw(null, DATE), 'ny', 'no'))
    expect(one.rows).not.toContain('session:ny')
    expect(one.raw.sessions).toEqual({ ny: 'no' })
  })
})

describe('zaznaczone zmiany', () => {
  it('„na dziś”, „ułóż”, „przyjmij”, „zmień na regeneracyjny” i „skończyłem” idą osobno, nie do pliku „bez zmian”', () => {
    const w = morningWrite(ALL, { choice: { 'deadline:t1': 'today', order: 'apply', worse: 'yes', lighter: 'change', [`behind:${YESTERDAY}:b`]: 'finish' } })
    expect(w).toMatchObject({ order: true, worseDay: true, regenDay: true, today: [{ row: 'deadline:t1', id: 't1' }], finish: [{ row: `behind:${YESTERDAY}:b`, day: YESTERDAY, block: 'b', end: 1080, task: null }] })
    const asked = w.files[0]!.edit(null).raw.asked as Record<string, string>
    expect(Object.keys(asked).sort()).toEqual([deadlineAskKey('t2'), GOALS_ASKED, 'series:s1', SIDE_B_ASKED].sort())
    expect(w.words).toEqual(expect.arrayContaining(['Umowa – na dziś', 'termin pominięty', 'gorszy dzień', 'bloki ułożone pod energię', 'dzień regeneracyjny', '„Pisanie” skończony o 18:00']))
  })

  it('check-in: „krótko spałem” zaznaczone po krótkiej nocy (D571); „pytania” – Twoje odpowiedzi nad domyślnymi, „mniej pytań” tylko z nich', () => {
    const short: MorningListInput = { ...NONE, checkin: { shortNight: 'Od ostatniej do pierwszej aktywności 5 h 10 min' } }
    expect(row(short, 'checkin')).toMatchObject({ preset: 'short', note: 'Od ostatniej do pierwszej aktywności 5 h 10 min' })
    const preset: Answer[] = [0, 2, 0, 0, 0, 0, 0, 0]
    expect(morningWrite(short).checkin!.answers).toEqual(checkinPools(preset))
    expect(morningWrite(short, { choice: { checkin: 'usual' } }).checkin!.answers).toEqual(USUAL_ANSWERS)
    const own = [2, null, 2, null, null, null, null, null] as Array<Answer | null>
    const asked = morningWrite(short, { choice: { checkin: 'ask' }, answers: own, fewer: true })
    expect(asked.checkin).toEqual({ answers: checkinPools([2, 2, 2, 0, 0, 0, 0, 0]), fewer: true })
    expect(asked.words).toEqual(['check-in z pytań i „mniej pytań”'])
    // „mniej pytań” ticked, then the row back on „jak zwykle”: not switched.
    expect(morningWrite(short, { choice: { checkin: 'usual' }, answers: own, fewer: true }).checkin!.fewer).toBe(false)
  })

  it('cele: „nie teraz” pyta następnym razem, „pomiń w tym miesiącu” – pominięte, „ustaw” – liczby; bez liczby czeka', () => {
    const i: MorningListInput = { ...NONE, goals: { month: '2026-10', name: 'październik' } }
    expect(morningWrite(i).files[0]!.edit(null).raw.asked).toEqual({ [GOALS_ASKED]: 'later' })
    expect(morningWrite(i, { choice: { goals: 'skip' } }).goals).toEqual({ row: 'goals', month: '2026-10', patch: { skipped: true } })
    expect(morningWrite(i, { choice: { goals: 'set' }, goals: { study: 12 } }).goals).toEqual({ row: 'goals', month: '2026-10', patch: { study: 12 } })
    expect(morningWrite(i, { choice: { goals: 'set' } })).toMatchObject({ goals: null, rows: [], waits: [{ row: 'goals', why: 'wpisz choć jedną liczbę' }] })
  })
})

describe('Twoje odpowiedzi po „Zatwierdź” i po „Cofnij”', () => {
  const GIVEN: MorningPicks = { choice: { order: 'apply', 'deadline:t1': 'today', goals: 'set', checkin: 'ask', [`day:${YESTERDAY}`]: 'until' }, until: { [YESTERDAY]: 870 }, goals: { study: 12 }, fewer: true }

  it('zapisane znikają – pytanie, które wróci, ma znowu „bez zmian”; niezapisane czekają z odpowiedzią', () => {
    const left = picksWithout(GIVEN, ['order', 'goals', 'checkin', `day:${YESTERDAY}`])
    expect(left).toEqual({ choice: { 'deadline:t1': 'today' }, until: {} })
    expect(morningWrite(ALL, left).order).toBe(false)
    expect(picksWithout(GIVEN, ['order'])).toEqual({ ...GIVEN, choice: { 'deadline:t1': 'today', goals: 'set', checkin: 'ask', [`day:${YESTERDAY}`]: 'until' } })
    expect(picksWithout({}, ['order'])).toEqual({ choice: {}, until: {} })
  })

  it('„Cofnij” oddaje odpowiedzi cofniętych wierszy; ta, którą dałeś od tego czasu, zostaje', () => {
    const rows = ['order', 'deadline:t1', 'goals', 'checkin', `day:${YESTERDAY}`]
    const spent = picksWithout(GIVEN, rows)
    expect(picksBack(spent, GIVEN, rows)).toEqual(GIVEN)
    expect(picksBack(spent, GIVEN, ['deadline:t1'])).toEqual({ choice: { 'deadline:t1': 'today' }, until: {} })
    expect(picksBack({ choice: { order: 'leave', goals: 'skip' }, until: { [YESTERDAY]: 900 } }, GIVEN, rows)).toEqual({
      choice: { ...GIVEN.choice, order: 'leave', goals: 'skip' },
      until: { [YESTERDAY]: 900 },
      fewer: true
    })
  })
})

describe('słowa karty', () => {
  it('nagłówek: ile spraw do decyzji, zatwierdzony przez Ciebie albo sam', () => {
    expect(morningHeadText({ rows: 5, approved: null, toApprove: true })).toBe('do decyzji 5')
    expect(morningHeadText({ rows: 0, approved: null, toApprove: true })).toBe('do zatwierdzenia')
    expect(morningHeadText({ rows: 0, approved: null, toApprove: false })).toBe('nic do decyzji')
    expect(morningHeadText({ rows: 1, approved: 'you', toApprove: false })).toBe('zatwierdzony · do decyzji 1')
    expect(morningHeadText({ rows: 0, approved: 'auto', toApprove: false })).toBe('zatwierdzony sam')
  })

  it('dymek po kliknięciu: ile odpowiedzi, część nieudana, samo zatwierdzenie', () => {
    expect(morningSavedText({ written: 5, of: 5, approved: true, boundary: '17:45' })).toBe('Zapisano 5 odpowiedzi')
    expect(morningSavedText({ written: 1, of: 1, approved: true, boundary: '17:45' })).toBe('Zapisano 1 odpowiedź')
    expect(morningSavedText({ written: 2, of: 5, approved: false, boundary: null })).toBe('Zapisano 2 z 5 odpowiedzi – reszta czeka')
    expect(morningSavedText({ written: 0, of: 0, approved: true, boundary: '17:45' })).toBe('Plan zatwierdzony · granica 17:45')
  })
})

describe('„Co poprawić” pod „Stroną B” (D1129): „Zatwierdź” go nie przyjmuje i nie zamyka', () => {
  it('dni, które zamyka to samo kliknięcie, z odpowiedzią każdego (T6889); dzień bez odpowiedzi – poza nimi', () => {
    const asked: MorningDay = { date: '2026-10-19', presence: true, end: { clear: false, at: 765, noWork: false } }
    const days = [asked, closed]
    expect(morningClosing(DATE, days)).toEqual({ [YESTERDAY]: 'asWritten' })
    expect(morningClosing(DATE, days, { choice: { [`day:${asked.date}`]: 'free', [`day:${YESTERDAY}`]: NO_ANSWER } })).toEqual({ [asked.date]: 'free' })
    expect(morningClosing(DATE, [{ ...asked, explain: { from: placeLogical(asked.date, 1000), asProject: false } }], { choice: { [`day:${asked.date}`]: 'workedUntil' } })).toEqual({ [asked.date]: 'asWritten' })
    expect(morningClosing(DATE, [])).toEqual({})
  })

  it('tydzień policzony przy kliknięciu ma coś, czego wiersz nie pokazał (T6890): ten wiersz zostaje, reszta pliku wchodzi', () => {
    const w = morningWrite({ ...NONE, sideB: '12.10–18.10', order: 'Ułóż pod energię' })
    expect(writesSideB(w)).toBe(true)
    expect(writesSideB(morningWrite({ ...NONE, sideB: '12.10–18.10', fixes: null, order: 'Ułóż pod energię' }))).toBe(false)
    expect(fixesLeave([])).toBeNull()
    expect(fixesLeave(undefined)).toBeNull()
    expect(fixesLeave(null)).toEqual({ row: 'sideB', why: 'Strona B tygodnia czeka: poprawki szablonu nie są jeszcze policzone.' })
    const leave = fixesLeave([{ id: 'a' } as WeekFix, { id: 'b' } as WeekFix])!
    expect(leave.why).toBe('Strona B tygodnia czeka: 2 poprawki szablonu.')
    const made = w.files[0]!.edit(null, leave.row)
    expect(made.rows).toEqual(['order'])
    expect(made.raw.asked).toEqual({ [ENERGY_ORDER_ASKED]: 'leave' })
    expect(w.files[0]!.edit(null).rows).toEqual(['order', 'sideB'])
  })

  const fix = (id: string): WeekFix => ({ id, kind: 'start', template: 't', templateName: 'Roboczy', block: id, name: id, text: id, was: 780, to: 840, preset: true })
  const only = (fixes: MorningListInput['fixes']): MorningListInput => ({ ...NONE, sideB: '12.10–18.10', fixes, boundary: '17:45' })
  it('z poprawkami wiersz ma tylko „Cała tabela ▸” i czeka: nie zapisuje go żadna odpowiedź', () => {
    const i = only([fix('a'), fix('b'), fix('c')])
    expect(labels(i, 'sideB')).toEqual(['Cała tabela ▸'])
    expect(row(i, 'sideB').preset).toBeNull()
    for (const choice of [undefined, 'skip', 'show']) {
      const w = morningWrite(i, choice ? { choice: { sideB: choice } } : {})
      expect(w.rows).toEqual([])
      expect(w.files).toEqual([])
      expect(w.words).toEqual(['granica 17:45'])
      expect(w.waits).toEqual([{ row: 'sideB', label: '3 poprawki szablonu', why: 'przyjmuje je tylko „Przyjmij zaznaczone”' }])
      expect(fixesLeft(w)).toBe('3 poprawki szablonu')
    }
    expect(morningBarDetail(morningWrite(i)).text).toBe('Zapisze: granica 17:45. Bez odpowiedzi zostaje: 3 poprawki szablonu (przyjmuje je tylko „Przyjmij zaznaczone”)')
    expect(morningWrite(only([fix('a')])).waits[0]).toMatchObject({ label: '1 poprawka szablonu', why: 'przyjmuje ją tylko „Przyjmij zaznaczone”' })
  })
  it('lista stoi, a zamknięcie dnia może dodać poprawkę (T6897): jedno zdanie na końcu, na pasku tylko, gdy nazywa tę listę', () => {
    const [THU, FRI] = ['2026-10-15', '2026-10-16']
    const with_ = (days: string[], fixes: MorningListInput['fixes'] = [fix('a')]) => morningWrite({ ...only(fixes), fixesOpen: days })
    expect(with_([FRI]).waits).toEqual([{ row: 'sideB', label: '1 poprawka szablonu', why: 'przyjmuje ją tylko „Przyjmij zaznaczone”', more: 'Po zamknięciu piątku może dojść jeszcze poprawka.' }])
    const bar = morningBarDetail(with_([FRI]))
    expect(bar.text).toBe('Zapisze: granica 17:45. Bez odpowiedzi zostaje: 1 poprawka szablonu (przyjmuje ją tylko „Przyjmij zaznaczone”). Po zamknięciu piątku może dojść jeszcze poprawka.')
    expect(bar.whole).toBe(bar.text)
    expect(with_([FRI, THU]).waits[0]!.more).toBe('Po zamknięciu czwartku i piątku może dojść jeszcze poprawka.')
    expect(['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-17', '2026-10-18'].map((d) => with_([d]).waits[0]!.more!.split(' ')[2])).toEqual(['poniedziałku', 'wtorku', 'środy', 'soboty', 'niedzieli'])
    expect(with_(['2026-10-12', '2026-10-13', '2026-10-14']).waits[0]!.more).toBe('Po zamknięciu poniedziałku, wtorku i środy może dojść jeszcze poprawka.')
    // Nothing on the list, or nothing known: no such sentence – the row itself waits (or is as any other).
    expect(with_([], [fix('a')]).waits[0]).not.toHaveProperty('more')
    expect(with_([FRI], null).waits[0]).not.toHaveProperty('more')
    // Cut from the bar's words with the list itself; whole for a reader of the screen.
    const day = { row: 'day', label: 'dzień', why: null }
    const cutted = morningBarDetail({ words: [], waits: [day, day, day, ...with_([FRI]).waits] })
    expect(cutted.text).toBe('Bez odpowiedzi zostaje: dzień · dzień i jeszcze 2')
    expect(cutted.whole).toMatch(/\)\. Po zamknięciu piątku może dojść jeszcze poprawka\.$/)
  })
  it('nie policzone (albo tygodnia nie da się odczytać) – nic wiersza nie zamyka i nie ma „pomiń”; bez poprawek – sama tabela, jak dotąd', () => {
    expect(labels(only(null), 'sideB')).toEqual(['pokaż ▸'])
    expect(row(only(null), 'sideB').preset).toBeNull()
    expect(morningWrite(only(null)).rows).toEqual([])
    expect(morningWrite(only(null)).waits).toHaveLength(1)
    for (const none of [[], undefined]) {
      const w = morningWrite(only(none))
      expect(labels(only(none), 'sideB')).toEqual(['pomiń', 'pokaż ▸'])
      expect(w.rows).toEqual(['sideB'])
      expect(w.files[0]!.edit(dayRaw(null, DATE)).raw).toMatchObject({ asked: { [SIDE_B_ASKED]: 'seen' } })
      expect(fixesLeft(w)).toBeNull()
    }
  })
  it('tabela rozwinięta przed policzeniem listy zostaje rozwinięta z nią i bez niej – to jeden wybór', () => {
    const open: MorningPicks = { choice: { sideB: 'show' } }
    for (const fixes of [null, [fix('a')], []]) expect(answerOf(row(only(fixes), 'sideB'), open)).toBe('show')
  })
  it('zaznaczenia poprawek to nie odpowiedź: pasek dalej zatwierdza resztę', () => {
    expect(ownRows({ fixes: { a: false } }, null)).toEqual([])
  })
})
