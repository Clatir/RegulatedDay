// @vitest-environment jsdom
/**
 * D1129: „Co poprawić (N)” of Monday's „Strona B tygodnia” on the morning card, over the real data folder with a week lived in it (`weekSeed`): the hours and the
 * lengths ticked beforehand, a removal never; „Przyjmij zaznaczone (N)” – one save (the template from tomorrow, what goes with a block taken out, today's answer) and
 * one „Cofnij”, all of it or none; „Nie teraz” – only the answer; „Zatwierdź” takes and closes nothing of the list and says so. Another device: the list goes with
 * its answer, and the same answer given on both writes the same.
 */
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import type { EditEntry, RawRecord, RdApi } from '@shared/api'
import { paths } from '@shared/data/paths'
import { templateBlockId } from '@shared/engine/createDay'
import type { DurationHistory } from '@shared/engine/durationHistory'
import { morningBarDetail, type MorningWrite } from '@shared/engine/morningList'
import type { WeekFix } from '@shared/engine/weekFixes'
import { allDayDraft, allDayJson } from '@shared/model/allDay'
import { attachmentJson, attachmentRel } from '@shared/model/attachment'
import { templateBlockIn, templateDurationOn, templateFrom, templatePlaceOn, type Template } from '@shared/model/plan'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { reloadData, tryRemoveRecord, updateRecord, useData } from '@renderer/store/data'
import { loadDurationHistory } from '@renderer/store/durationHistory'
import { setMorningPicks, useUi } from '@renderer/store/ui'
import { answerFixes, FIXES_ANSWERED_TEXT, FIXES_CHANGED_TEXT, FIXES_CLOSED_TEXT } from '@renderer/features/today/weekFixesSave'
import { forgetWeeks, longAnalysis, openFriday, seedWeek, walkMissed, WEEK_TEMPLATE, WEEK_TODAY } from '../e2e/weekSeed'
import { click, openMorning, q, rows, toasts, undoLast, until, type Morning } from './morningFolder'

/** The data folder's own access to the disk – by its path (its types belong to the node project). */
const FSIO = '../../src/main/data/fsio'
const { nodeFs } = (await import(/* @vite-ignore */ FSIO)) as { nodeFs: { read: (abs: string) => Promise<unknown>; list: (abs: string) => Promise<unknown> } }
const H = 60
const REL = paths.record('template', WEEK_TEMPLATE)
const TOMORROW = addDays(WEEK_TODAY, 1)
const all = (id: string) => [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)]
const json = (m: Morning, rel: string) => JSON.parse(readFileSync(join(m.dir, rel), 'utf8')) as RawRecord
const template = (m: Morning): Template => templateFrom(json(m, REL))!
/** The template's block as the days from tomorrow on have it. */
const block = (m: Morning, id: string, date = TOMORROW) => {
  const b = template(m).versions[0]!.blocks.find((x) => x.id === id)!
  return { start: templatePlaceOn(b, date).startMin, min: templateDurationOn(b, date), in: templateBlockIn(b, date) }
}
/** The record with the block `id` of its every version changed. */
const withBlock = (raw: RawRecord, id: string, patch: RawRecord): RawRecord => ({
  ...raw,
  versions: Object.fromEntries(Object.entries(raw.versions as Record<string, { blocks: RawRecord[] }>).map(([from, v]) => [from, { ...v, blocks: v.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) }]))
})
const answer = (m: Morning) => (m.day(m.today).asked as Record<string, string> | undefined)?.sideB
const ticks = () => all('week-fix').map((r) => `${r.querySelector('input')!.checked ? 'x' : '-'} ${r.textContent}`)
const tick = async (text: string) => {
  all('week-fix').find((r) => r.textContent!.includes(text))!.querySelector('input')!.click()
  await new Promise((r) => setTimeout(r, 0))
}
const shown = () => until(() => q('week-fixes') != null, '„Co poprawić”')
const toast = (start: string) => until(() => toasts().some((t) => t.startsWith(start)), `dymek „${start}”`)

let m: Morning | null = null
/** Every edit the window sent. */
let sent: EditEntry[][] = []
/** Another computer's change that lands on the disk just before the window's next edit is laid (cleared by it). */
let race: (() => void) | null = null
/** Monday's card with its list; `unread` – with no list yet. */
async function monday({ unread = false, ...o }: Parameters<typeof openMorning>[0] & { unread?: boolean } = {}): Promise<Morning> {
  sent = []
  race = null
  m = await openMorning({
    fill: (dir) => seedWeek(dir),
    ...o,
    wrap: (rd) => {
      const edit = rd.edit!
      rd.edit = (entries) => {
        sent.push(entries as EditEntry[])
        race?.()
        race = null
        return edit(entries)
      }
      o.wrap?.(rd)
    }
  })
  if (!unread) await shown()
  return m
}
afterEach(async () => {
  await m?.close()
  m = null
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})
afterAll(forgetWeeks)
// A week is lived in the first test that needs it.
vi.setConfig({ testTimeout: 90_000 })

describe('lista (makieta B)', () => {
  it('trzy poprawki: godzina i długość zaznaczone, usunięcie nie; „Cała tabela ▸” rozwija i zwija; bez kosztów', async () => {
    await monday()
    expect(q('week-fixes-head')!.textContent).toBe('Co poprawić (3)')
    expect(ticks()).toEqual(['x Obiad: 4 z 5 dni około 14:0013:00 → 14:00', 'x Analiza: zwykle trwa 1 h 15 min1 h → 1 h 15 min', '- Samotny spacer: 0 z 5 dniusuń z szablonu'])
    expect(q('week-fixes-accept')!.textContent).toBe('Przyjmij zaznaczone (2)')
    expect(q('week-fixes-note')!.textContent).toContain('Zmiana w szablonie „Roboczy” od 20.10')
    expect(q('week-fixes')!.textContent).not.toMatch(/koszt/i)
    // The row of the list: only the table to unfold, no „pomiń” that would close the list unseen.
    expect([...q('side-b')!.querySelectorAll('[data-testid^="side-b-"]')].map((x) => x.textContent)).toEqual(['Cała tabela ▸'])
    await click('side-b-show')
    await until(() => q('side-b-table') != null, 'tabela')
    expect(q('week-fixes')).not.toBeNull()
    await click('side-b-show')
    await until(() => q('side-b-table') == null, 'tabela zwinięta')
    await tick('Analiza')
    await until(() => q('week-fixes-accept')!.textContent === 'Przyjmij zaznaczone (1)', 'licznik')
    await tick('Obiad')
    await until(() => (q('week-fixes-accept') as unknown as { disabled: boolean }).disabled, 'nic do przyjęcia')
  })

  it('„Strona B” schowana w „Czego nie używasz?” (D1130): bez wiersza i bez czytania tygodnia – na karcie i na pasku; „Zatwierdź” o poprawkach milczy', async () => {
    const weekRead: string[] = []
    const x = await monday({
      unread: true,
      prepare: (dir) => {
        const file = join(dir, 'rd.json')
        const raw = JSON.parse(readFileSync(file, 'utf8')) as RawRecord
        writeFileSync(file, JSON.stringify({ ...raw, general: { ...(raw.general as RawRecord | undefined), features: { sideB: false } } }))
      },
      wrap: (rd) => {
        const read = rd.dayData!
        rd.dayData = (d) => {
          weekRead.push(d)
          return read(d)
        }
      }
    })
    await until(() => q('morning-words') != null, 'plan poranny')
    expect(q('side-b')).toBeNull()
    expect(q('week-fixes')).toBeNull()
    expect(q('morning-plan')!.textContent).not.toMatch(/poprawk|Strona B/i)
    const bar = (x.hub as unknown as { morning: { list(): Promise<{ write: MorningWrite }> } }).morning
    const { write } = await bar.list()
    expect(write.rows).not.toContain('sideB')
    expect(morningBarDetail(write).whole).not.toMatch(/poprawk/i)
    await click('morning-approve')
    await toast('Zapisano')
    // The oldest day of the week is read by nothing but the list.
    expect(weekRead).not.toContain(addDays(WEEK_TODAY, -7))
  })

  /** Thursday's log held by OneDrive from the start (the hub has never read it) till `free`. */
  const locked = () => {
    let on = true
    const prepare = (dir: string) => {
      const held = join(dir, paths.log(addDays(WEEK_TODAY, -4), 'pca'))
      const read = nodeFs.read
      vi.spyOn(nodeFs, 'read').mockImplementation((abs) => (on && abs === held ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : read(abs)))
    }
    return { prepare, free: () => void (on = false) }
  }

  it('dnia tygodnia nie da się teraz odczytać: wiersz ma tylko tabelę, „Zatwierdź” go nie zamyka, a po odczycie jest cała lista', async () => {
    const day = locked()
    const x = await monday({ unread: true, prepare: day.prepare })
    await until(() => q('side-b') != null, 'wiersz')
    const chips = () => [...q('side-b')!.querySelectorAll('[data-testid^="side-b-"]')].filter((b) => b.tagName === 'BUTTON').map((b) => `${b.textContent}${b.getAttribute('aria-pressed') === 'true' ? '*' : ''}`)
    expect(chips()).toEqual(['pokaż ▸'])
    // The table unfolded now stays so when the list comes – one choice, no answer.
    await click('side-b-show')
    await until(() => q('side-b-table') != null, 'tabela')
    expect(q('week-fixes')).toBeNull()
    expect(q('morning-waits')!.textContent).toContain('Strona B tygodnia (poprawki szablonu nie są jeszcze policzone)')
    await click('morning-approve')
    await toast('Zapisano')
    expect(answer(x)).toBeUndefined()
    day.free()
    await reloadData(true)
    // The plan approved folds the card (when the click ends); what is left stands in it.
    await until(() => (q('morning-steps') ?? q('morning-toggle')!.click(), q('week-fixes') != null), '„Co poprawić” po odczycie')
    expect(ticks()).toHaveLength(3)
    expect(chips()).toEqual(['Cała tabela ▸*'])
    await until(() => q('side-b-table') != null, 'tabela po ponownym rozwinięciu karty')
  })

  describe('czegoś, z czego liczy się tydzień, nie da się teraz odczytać (T6892): wiersz czeka, „Zatwierdź” go nie zamyka – ani na karcie, ani na pasku', () => {
    /** A file (or the listing of a folder) held by OneDrive from the start till `free`. */
    const held = (rel: string, how: 'read' | 'list' = 'read') => {
      let on = true
      const prepare = (dir: string) => {
        const real = nodeFs[how].bind(nodeFs)
        vi.spyOn(nodeFs, how).mockImplementation((abs) => (on && abs === join(dir, rel) ? Promise.reject(Object.assign(new Error('EBUSY'), { code: 'EBUSY' })) : real(abs)))
      }
      return { prepare, free: () => void (on = false) }
    }
    /** The template not come from OneDrive yet: no file, and nothing says it was removed. */
    const notCome = () => {
      let file = ''
      let at = ''
      return { prepare: (dir: string) => ((at = join(dir, REL)), (file = readFileSync(at, 'utf8')), rmSync(at)), free: () => writeFileSync(at, file) }
    }
    const TRIP = paths.record('allDay', 'wyjazd')
    /** An all-day event that makes three days of the week unlike the others: nothing to correct is left. */
    const trip = (dir: string) => {
      const x = { ...allDayDraft('wyjazd', addDays(WEEK_TODAY, -6), addDays(WEEK_TODAY, -4)), title: 'Wyjazd', free: true }
      mkdirSync(dirname(join(dir, TRIP)), { recursive: true })
      writeFileSync(join(dir, TRIP), JSON.stringify(allDayJson(x)))
    }
    const LEFT = 'Strona B tygodnia (poprawki szablonu nie są jeszcze policzone)'
    /** The window's reads of the week: `done` – every day of it read, and nothing of it or of the history read for a while. */
    const weekReads = () => {
      const days = new Set<string>()
      let going = 0
      let last = performance.now()
      const told = <A extends unknown[], T>(f: (...a: A) => Promise<T>, seen: (...a: A) => void = () => undefined) => async (...a: A) => {
        going++
        try {
          return await f(...a)
        } finally {
          seen(...a)
          going--
          last = performance.now()
        }
      }
      return {
        wrap: (rd: Partial<RdApi>) => {
          rd.dayData = told(rd.dayData!, (d) => void days.add(d))
          rd.durationHistory = told(rd.durationHistory!)
        },
        done: () => Array.from({ length: 7 }, (_, i) => addDays(WEEK_TODAY, i - 7)).every((d) => days.has(d)) && !going && performance.now() - last > 300
      }
    }

    for (const [what, input, away] of [
      ['pliku szablonu', () => held(REL), false],
      ['szablonu, który nie przyszedł jeszcze z OneDrive', notCome, false],
      ['listy szablonów', () => held('templates', 'list'), false],
      ['ustawień', () => held('rd.json'), false],
      ['wydarzenia całodniowego', () => held(TRIP), true],
      ['listy wydarzeń całodniowych', () => held('allday', 'list'), true]
    ] as const) {
      it.each([['komputer', false], ['telefon', true]])(`${what} – %s`, async (_name, compact) => {
        const x = input()
        const reads = weekReads()
        const w = await monday({ compact, unread: true, prepare: (dir) => (away && trip(dir), x.prepare(dir)), wrap: reads.wrap })
        await until(() => q('side-b') != null || (q('morning-toggle')?.click(), false), 'wiersz')
        // Counted with all that can be read – not only waiting for its first read.
        await until(reads.done, 'tydzień odczytany')
        await until(() => q('morning-waits')?.textContent?.includes(LEFT) === true, 'tydzień nieznany')
        expect(q('week-fixes')).toBeNull()
        expect(q('side-b-skip')).toBeNull()
        // Set or put away in the settings – not known now, so not asked (they are skipped here) and nothing written of them.
        expect(rows().filter((r) => r.startsWith('goals'))).toEqual([])
        const bar = (w.hub as unknown as { morning: { list(): Promise<{ write: MorningWrite } | null> } }).morning
        // With no settings, or no plan of today (made from that very template), the bar has no list at all; with today made – `tests/fs/week-fixes`.
        expect((await bar.list())?.write.rows ?? []).not.toContain('sideB')
        await click('morning-approve')
        await until(() => toasts().length > 0, 'odpowiedź na „Zatwierdź”')
        expect(answer(w)).toBeUndefined()
        x.free()
        await reloadData(true)
        await until(() => (q('morning-steps') ?? q('morning-toggle')!.click(), away ? q('side-b-skip') != null : q('week-fixes') != null), 'po odczycie')
        expect(ticks()).toHaveLength(away ? 0 : 3)
      })
    }

    describe('wydarzenie całodniowe uszkodzone na stałe (mówi o nim pasek z „Historią”) – tak, jakby go nie było', () => {
      const old = paths.record('allDay', 'dawne')
      const broken = (dir: string) => (mkdirSync(dirname(join(dir, old)), { recursive: true }), writeFileSync(join(dir, old), '{ "id": "daw'))
      it.each([['komputer', false], ['telefon', true]])('poprawki są na liście – %s', async (_name, compact) => {
        await monday({ compact, unread: true, prepare: broken })
        await until(() => q('week-fixes') != null || (q('morning-steps') == null && q('morning-toggle')?.click(), false), 'poprawki')
        expect([useData.getState().view!.problems.map((p) => p.slice(0, p.indexOf(':'))), ticks().length]).toEqual([[old], 3])
      })
      it.each([['komputer', false], ['telefon', true]])('bez poprawek „Zatwierdź” zamyka wiersz – %s', async (_name, compact) => {
        const w = await monday({ compact, unread: true, prepare: (dir) => (trip(dir), broken(dir)) })
        await until(() => q('side-b-skip') != null || (q('morning-steps') == null && q('morning-toggle')?.click(), false), 'wiersz bez poprawek')
        await click('morning-approve')
        await until(() => answer(w) === 'seen', 'odpowiedź')
      })
    })

    it('szablon usunięty (widać to w historii) – nie ma na co czekać: „pomiń” jak zwykle', async () => {
      const w = await monday()
      expect((await tryRemoveRecord(REL)).saved).toBe(true)
      await until(() => q('week-fixes') == null && q('side-b-skip') != null, 'wiersz bez poprawek')
      await click('morning-approve')
      await until(() => answer(w) === 'seen', 'odpowiedź')
    })
  })

  it('tydzień czytany znów sam, jak każdy miniony dzień (co 30 s): log, który doszedł później, daje listę bez innej zmiany danych', async () => {
    const day = locked()
    // No news of the data reaches the window from then on: its view is held till the end.
    let release: (() => void) | null = null
    let held: Promise<void> | null = null
    await monday({
      unread: true,
      prepare: day.prepare,
      wrap: (rd) => {
        const view = rd.dataView!
        rd.dataView = async () => (await held, view())
      }
    })
    await until(() => q('morning-waits')?.textContent?.includes('nie są jeszcze policzone') === true, 'tydzień nieznany')
    await reloadData(false)
    held = new Promise((r) => (release = r))
    try {
      await new Promise((r) => setTimeout(r, 300))
      expect(q('week-fixes')).toBeNull()
      day.free()
      vi.setSystemTime(Date.now() + 31_000)
      for (const seen of ['hidden', 'visible'] as const) {
        vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(seen)
        document.dispatchEvent(new Event('visibilitychange'))
      }
      await shown()
      expect(ticks()).toHaveLength(3)
    } finally {
      release!()
    }
  })

  describe('tydzień z otwartym jeszcze piątkiem', () => {
    const FRI = addDays(WEEK_TODAY, -3)
    const LEFT = 'Strona B tygodnia (poprawki szablonu nie są jeszcze policzone)'
    const day = () => rows().find((r) => r.startsWith(`day:${FRI}=`))?.split('=')[1]
    const chips = () => [...document.querySelectorAll('[data-testid="side-b"] button[data-testid^="side-b-"]')].map((b) => b.textContent)
    const fill = (dir: string) => seedWeek(dir, openFriday(true), 'piatek')
    /** The plan approved folds the card when its click ends: opened again, whenever that is. */
    const opened = (ok: () => boolean, what: string) => until(() => (q('morning-steps') ?? q('morning-toggle')!.click(), ok()), what)

    it.each([
      ['komputer', false],
      ['telefon', true]
    ])('%s: poprawka z dnia, który zamyka to samo „Zatwierdź”, stoi na karcie przed kliknięciem i po nim; słowa jak na pasku (T6889)', async (_name, compact) => {
      const x = await monday({ fill, compact })
      expect(day()).toBe('asWritten')
      expect(ticks()).toEqual(['- Samotny spacer: 0 z 3 dniusuń z szablonu'])
      expect(chips()).toEqual(['Cała tabela ▸'])
      const bar = (x.hub as unknown as { morning: { list(): Promise<{ write: MorningWrite }> } }).morning
      const { write } = await bar.list()
      expect(q('morning-words')!.textContent).toBe(`Zapisze: ${write.words.join(', ')}`)
      expect(q('morning-waits')!.textContent).toContain('1 poprawka szablonu')
      expect(write.waits.map((w) => w.label)).toContain('1 poprawka szablonu')
      await click('morning-approve')
      await toast('Zapisano 2 odpowiedzi')
      expect(x.events(FRI, 'ritual.close').map((e) => e.how)).toEqual(['asWritten'])
      expect(answer(x)).toBeUndefined()
      await opened(() => q('week-fixes') != null && day() == null, 'lista po zamknięciu piątku')
      expect(ticks()).toEqual(['- Samotny spacer: 0 z 3 dniusuń z szablonu'])
      // Taken back: Friday open again, the list with it as before.
      await undoLast()
      await until(() => day() === 'asWritten' && q('week-fixes') != null, 'po „Cofnij”')
    })

    it('piątek bez odpowiedzi – wiersz czeka na niego i „Zatwierdź” go nie zamyka; „wolne” – bez poprawki, „pomiń” jak zwykle', async () => {
      const x = await monday({ fill })
      await click(`unclosed-aswritten-${FRI}`)
      await until(() => day() === '' && q('week-fixes') == null, 'piątek zostaje otwarty')
      expect(chips()).toEqual(['pokaż ▸'])
      expect(q('morning-waits')!.textContent).toContain(LEFT)
      await click('morning-approve')
      await toast('Zapisano')
      expect(answer(x)).toBeUndefined()
      expect(x.events(FRI, 'ritual.close')).toEqual([])
      // The answers are held till the click is over.
      await opened(() => (q(`unclosed-free-${FRI}`) as unknown as { disabled: boolean } | null)?.disabled === false, 'karta po zatwierdzeniu')
      await click(`unclosed-free-${FRI}`)
      await opened(() => chips().length === 2, '„pomiń” wraca')
      expect(q('week-fixes')).toBeNull()
      await click('morning-approve')
      await until(() => answer(x) === 'seen', 'odpowiedź')
      expect(x.events(FRI, 'ritual.close').map((e) => e.how)).toEqual(['free'])
    })

    it.each([
      ['komputer', false],
      ['telefon', true]
    ])('%s: lista stoi, a zamknięcie piątku dodałoby poprawkę – mówi to jedno zdanie pod listą, to samo na pasku; z odpowiedzią na piątek znika (T6897)', async (_name, compact) => {
      const MORE = 'Po zamknięciu piątku może dojść jeszcze poprawka.'
      const x = await monday({ fill: (dir) => seedWeek(dir, openFriday(false, true), 'piatek-obiad'), compact })
      const more = () => q('week-fixes-more')?.textContent ?? null
      expect(ticks()).toEqual(['x Obiad: 3 z 3 dni około 14:0013:00 → 14:00'])
      expect([day(), more()]).toEqual(['', MORE])
      const bar = (x.hub as unknown as { morning: { list(): Promise<{ write: MorningWrite }> } }).morning
      const { whole } = morningBarDetail((await bar.list()).write)
      expect(whole).toMatch(/\. Bez odpowiedzi zostaje: .*1 poprawka szablonu \(przyjmuje ją tylko „Przyjmij zaznaczone”\)\. Po zamknięciu piątku może dojść jeszcze poprawka\.$/)
      // Closed by this click – the fix is in the list; „wolne” – there is none to come (nor enough days with the lunch at 14:00).
      await click(`unclosed-aswritten-${FRI}`)
      await until(() => ticks().length === 2, 'poprawka z piątku')
      expect([ticks()[1], more()]).toEqual(['- Samotny spacer: 0 z 3 dniusuń z szablonu', null])
      await click(`unclosed-free-${FRI}`)
      await until(() => ticks().length === 0, '„wolne”')
      expect(more()).toBeNull()
      // Left open again and the list accepted: one list a week, as before – the sentence said it.
      await click(`unclosed-free-${FRI}`)
      await until(() => more() === MORE, 'piątek znowu otwarty')
      await click('week-fixes-accept')
      await toast('Przyjęto 1 poprawkę')
      expect(answer(x)).toBe('seen')
    })

    /** „wolne” on Friday: the week has nothing to correct then, so the click closes the row „Strona B” too. */
    const freeFriday = async () => {
      await click(`unclosed-free-${FRI}`)
      await until(() => day() === 'free' && chips().join() === 'pomiń,pokaż ▸', '„wolne” – tydzień bez poprawek')
    }

    it.each([
      ['folder danych znika w połowie kliknięcia: mówi dlaczego, a to, co weszło, ma „Cofnij”', true],
      ['jeden odczyt pliku dnia się nie udaje: sam wiersz „Strona B” czeka, reszta się zapisuje', false]
    ])('%s (T6891)', async (_name, forGood) => {
      let away = false
      const x = await monday({
        fill,
        wrap: (rd) => {
          const [close, files] = [rd.closeDay!, rd.dayFiles!]
          rd.closeDay = async (...a) => {
            const r = await close(...a)
            away = true
            return r
          }
          // As the hub without its folder answers; the days of the other questions of the morning are read by many at once.
          rd.dayFiles = async (dates) => {
            if (!away || dates.join() !== WEEK_TODAY) return files(dates)
            away = forGood
            throw new Error('folder danych nie jest otwarty')
          }
        }
      })
      await freeFriday()
      await click('morning-approve')
      await toast('Zapisano 2 z 3 odpowiedzi – reszta czeka')
      expect(toasts()).toContain('Strona B tygodnia czeka: poprawki szablonu nie są jeszcze policzone.')
      expect(toasts().includes('Nie zapisano: folder danych nie jest otwarty')).toBe(forGood)
      expect(answer(x)).toBeUndefined()
      expect(x.events(x.today, 'energy.checkin')).toHaveLength(1)
      expect(x.events(x.today, 'boundary.approve')).toHaveLength(forGood ? 0 : 1)
      away = false
      await undoLast()
      await opened(() => day() === 'free' && rows().includes('checkin=usual'), 'po „Cofnij”')
    })

    it('zamknięcie piątku odmówione: tydzień policzony z „wolne” nie zamyka wiersza – piątek zostaje otwarty, „Strona B” czeka z nim (T6890)', async () => {
      const x = await monday({ fill, wrap: (rd) => void (rd.closeDay = async () => ({ ok: false, why: 'Dnia nie da się teraz odczytać', confirm: null, written: [] })) })
      await freeFriday()
      await click('morning-approve')
      await toast('Zapisano')
      expect(toasts()).toContain('Strona B tygodnia czeka: poprawki szablonu nie są jeszcze policzone.')
      expect(answer(x)).toBeUndefined()
      expect(x.events(FRI, 'ritual.close')).toEqual([])
    })

    it('log dnia sprzed sześciu dni dochodzi, gdy karta pokazuje jeszcze „pomiń”: kliknięcie liczy tydzień od nowa i wiersza nie zamyka (T6890)', async () => {
      const kept = mkdtempSync(join(tmpdir(), 'rd-log-w-drodze-'))
      const log = (dir: string) => dirname(join(dir, paths.log(addDays(WEEK_TODAY, -6), 'pca')))
      try {
        const x = await monday({
          unread: true,
          fill: async (dir) => {
            const seed = await seedWeek(dir, walkMissed, 'log-w-drodze')
            cpSync(log(dir), kept, { recursive: true })
            rmSync(log(dir), { recursive: true })
            return seed
          }
        })
        await until(() => chips().join() === 'pomiń,pokaż ▸', 'tydzień bez poprawek')
        cpSync(kept, log(x.dir), { recursive: true })
        await click('morning-approve')
        await toast('Zapisano')
        expect(toasts()).toContain('Strona B tygodnia czeka: 1 poprawka szablonu.')
        expect(toasts().at(-1)).toMatch(/^Zapisano \d z \d odpowiedzi – reszta czeka/)
        expect(answer(x)).toBeUndefined()
        expect(x.events(x.today, 'boundary.approve')).toHaveLength(1)
        await opened(() => q('week-fixes') != null, 'lista po kliknięciu')
        expect(ticks()).toEqual(['- Samotny spacer: 0 z 3 dniusuń z szablonu'])
      } finally {
        rmSync(kept, { recursive: true, force: true })
      }
    })
  })

  it('historia długości, którą okno ma jeszcze bez tego tygodnia: kliknięcie czyta ją od nowa, wiersz zostaje, a karta od razu ma listę (T6890)', async () => {
    let old = true
    const x = await monday({
      unread: true,
      fill: (dir) => seedWeek(dir, longAnalysis, 'dlugosc'),
      wrap: (rd) => {
        const history = rd.durationHistory!
        rd.durationHistory = async () => (old ? { ...(await history()), byCategory: {} } : history())
      }
    })
    await until(() => q('side-b-skip') != null, 'tydzień bez poprawek')
    old = false
    await click('morning-approve')
    await toast('Zapisano')
    expect(toasts()).toContain('Strona B tygodnia czeka: 1 poprawka szablonu.')
    expect(answer(x)).toBeUndefined()
    await until(() => (q('morning-steps') ?? q('morning-toggle')!.click(), q('week-fixes') != null), 'lista po kliknięciu')
    expect(ticks()).toEqual(['x Analiza: zwykle trwa 1 h 15 min1 h → 1 h 15 min'])
  })

  it.each([
    ['nie udaje się', () => Promise.reject(new Error('folder danych nie jest otwarty'))],
    ['mówi o innym dniu', (h: DurationHistory) => Promise.resolve({ ...h, to: addDays(WEEK_TODAY, -2), byCategory: {} })]
  ])('historia długości sprzed zapisów z innego komputera, a jej odczyt przy kliknięciu %s: długości nie widać, więc wiersz zostaje (T6896)', async (_name, answers) => {
    let state: 'old' | 'fails' | 'now' = 'old'
    const x = await monday({
      unread: true,
      fill: (dir) => seedWeek(dir, longAnalysis, 'dlugosc'),
      wrap: (rd) => {
        const history = rd.durationHistory!
        rd.durationHistory = async () => (state === 'fails' ? answers((await history()) as DurationHistory) : { ...(await history())!, ...(state === 'old' ? { byCategory: {} } : {}) })
      }
    })
    await until(() => q('side-b-skip') != null, 'tydzień bez poprawek')
    state = 'fails'
    await click('morning-approve')
    await toast('Zapisano')
    expect(toasts()).toContain('Strona B tygodnia czeka: poprawki szablonu nie są jeszcze policzone.')
    expect(answer(x)).toBeUndefined()
    // Readable again: the next look (each minute) has the length.
    state = 'now'
    await loadDurationHistory(WEEK_TODAY, useData.getState().view!.folder ?? null, Date.now(), true)
    await until(() => (q('morning-steps') ?? q('morning-toggle')!.click(), q('week-fixes') != null), 'lista po odczycie')
    expect(ticks()).toEqual(['x Analiza: zwykle trwa 1 h 15 min1 h → 1 h 15 min'])
  })

  it('telefon: ta sama lista na karcie', async () => {
    await monday({ compact: true })
    expect(ticks()).toHaveLength(3)
  })
})

/** What goes with „Samotny spacer” out of the template: a block set after it on Wednesday, and its link. */
const company = (() => {
  const day = addDays(WEEK_TODAY, 2)
  const mine = { id: 'telefon', categoryId: 'inne', name: 'Telefon', startMin: null, anchor: templateBlockId(day, WEEK_TEMPLATE, 'spacer'), durationMin: 15, fixed: false, origin: 'user' }
  const at = placeLogical(addDays(WEEK_TODAY, -20), 600)
  const file = { id: 'zal1', kind: 'link', name: 'mapa', link: { url: 'https://example.com', title: null, iconDataUrl: null, domain: 'example.com' }, file: null, addedAt: at, removedAt: null, owner: { scope: 'template', templateId: WEEK_TEMPLATE, blockId: 'spacer' } }
  const prepare = (dir: string) => {
    const rel = join(dir, paths.day(day))
    writeFileSync(rel, JSON.stringify({ ...(JSON.parse(readFileSync(rel, 'utf8')) as RawRecord), blocks: [mine] }))
    const att = join(dir, attachmentRel('zal1'))
    mkdirSync(join(att, '..'), { recursive: true })
    writeFileSync(att, JSON.stringify(attachmentJson(file as never)))
  }
  return { day, mine, prepare }
})()

describe('„Przyjmij zaznaczone”', () => {
  it('jeden zapis: szablon od jutra, wiersz odpowiedziany; „Cofnij” oddaje wszystko – także po zapisach prowadzącego i bez utraty zaznaczeń', async () => {
    const x = await monday()
    const before = { template: json(x, REL) }
    await click('week-fixes-accept')
    await toast('Przyjęto 2 poprawki w szablonie „Roboczy” od 20.10')
    expect(sent).toHaveLength(1)
    expect(sent[0]!.map((e) => e.rel)).toEqual([REL, paths.day(x.today)])
    expect(block(x, 'obiad')).toEqual({ start: 14 * H, min: 30, in: true })
    expect(block(x, 'analiza')).toEqual({ start: 9 * H, min: 75, in: true })
    expect(block(x, 'spacer').in).toBe(true)
    // Today and the days before keep the template's old values.
    expect(block(x, 'obiad', x.today).start).toBe(13 * H)
    expect(block(x, 'analiza', x.today).min).toBe(60)
    expect(answer(x)).toBe('seen')
    await until(() => q('side-b') == null, 'wiersz odpowiedziany')
    // The app's own writes of this minute: the leader's passes.
    await x.hub.service!.tick()
    await x.hub.service!.tick()
    await undoLast()
    expect(json(x, REL).versions).toEqual(before.template.versions)
    expect(answer(x)).toBeUndefined()
    await shown()
    expect(ticks().map((t) => t[0])).toEqual(['x', 'x', '-'])
  })

  it('z usunięciem: załącznik bloku i blok „po nim” w pliku późniejszego dnia idą tym samym zapisem i tym samym „Cofnij”', async () => {
    const { day, mine, prepare } = company
    const x = await monday({ prepare })
    const phone = () => (json(x, paths.day(day)).blocks as RawRecord[]).find((b) => b.id === 'telefon')!
    const before = { template: json(x, REL) }
    await tick('Samotny spacer')
    await click('week-fixes-accept')
    await toast('Przyjęto 3 poprawki')
    expect(toasts().at(-1)).toMatch(/od 20\.10/)
    expect(block(x, 'spacer').in).toBe(false)
    expect(phone()).toMatchObject({ startMin: 18 * H, anchor: null })
    expect(json(x, attachmentRel('zal1')).removedAt).toBe(placeLogical(x.today, 4 * H))
    expect(sent).toHaveLength(1)
    // What goes with the template waits for its fate.
    expect(sent[0]!.slice(1).every((e) => e.after?.includes(0))).toBe(true)
    await undoLast()
    expect(json(x, REL).versions).toEqual(before.template.versions)
    expect(phone()).toMatchObject({ startMin: null, anchor: mine.anchor })
    expect(json(x, attachmentRel('zal1')).removedAt ?? null).toBeNull()
    expect(answer(x)).toBeUndefined()
  })

  it('dwa usunięcia naraz: plik późniejszego dnia z blokami „po” obu zapisuje się raz, a „Cofnij” oddaje oba (T6664)', async () => {
    const { day, mine, prepare } = company
    const note = { ...mine, id: 'notatki', name: 'Notatki', anchor: templateBlockId(day, WEEK_TEMPLATE, 'kawa') }
    const x = await monday({
      prepare: (dir) => {
        prepare(dir)
        const rel = join(dir, paths.day(day))
        writeFileSync(rel, JSON.stringify({ ...(JSON.parse(readFileSync(rel, 'utf8')) as RawRecord), blocks: [mine, note] }))
      }
    })
    const own = () => Object.fromEntries((json(x, paths.day(day)).blocks as RawRecord[]).map((b) => [b.id, [b.startMin, b.anchor]]))
    const remove = (b: string, name: string): WeekFix => ({ id: `remove-${b}`, kind: 'remove', template: WEEK_TEMPLATE, templateName: 'Roboczy', block: b, name, was: null, to: null }) as unknown as WeekFix
    expect(await answerFixes(x.today, [remove('spacer', 'Samotny spacer'), remove('kawa', 'Kawa')], null)).toBe(true)
    expect([block(x, 'spacer').in, block(x, 'kawa').in]).toEqual([false, false])
    expect(own()).toEqual({ telefon: [18 * H, null], notatki: [13 * H + 45, null] })
    expect(sent).toHaveLength(1)
    expect(sent[0]!.filter((e) => e.rel === paths.day(day))).toHaveLength(1)
    await undoLast()
    expect([block(x, 'spacer').in, block(x, 'kawa').in]).toEqual([true, true])
    expect(own()).toEqual({ telefon: [null, mine.anchor], notatki: [null, note.anchor] })
  })

  it('„Cofnij” po zmianie tego bloku w szablonie: odmowa z powodem, wszystko zostaje', async () => {
    const x = await monday()
    await click('week-fixes-accept')
    await toast('Przyjęto 2 poprawki')
    await updateRecord(REL, (raw) => withBlock(raw, 'obiad', { startMin: 15 * H, placeFrom: null }))
    const now = json(x, REL)
    await undoLast()
    expect(toasts()).toContain(FIXES_CHANGED_TEXT)
    expect(json(x, REL)).toEqual(now)
    expect(answer(x)).toBe('seen')
  })

  it('„Cofnij” po zmianie innego bloku tego szablonu cofa poprawki, a tamta zmiana zostaje', async () => {
    const x = await monday()
    await click('week-fixes-accept')
    await toast('Przyjęto 2 poprawki')
    await updateRecord(REL, (raw) => withBlock(raw, 'spacer', { note: 'inna trasa' }))
    await undoLast()
    expect(toasts()).not.toContain(FIXES_CHANGED_TEXT)
    expect(block(x, 'obiad')).toEqual({ start: 13 * H, min: 30, in: true })
    expect(block(x, 'analiza')).toEqual({ start: 9 * H, min: 60, in: true })
    expect(template(x).versions[0]!.blocks.find((b) => b.id === 'spacer')!.note).toBe('inna trasa')
    expect(answer(x)).toBeUndefined()
  })

  /** A second template like the first one, and a fix of the same block in both. */
  const REL2 = paths.record('template', 'drugi')
  const other = (dir: string, change: (raw: RawRecord) => RawRecord) => writeFileSync(join(dir, REL2), JSON.stringify(change(JSON.parse(readFileSync(join(dir, REL2), 'utf8')) as RawRecord)))
  const second = {
    prepare: (dir: string) => writeFileSync(join(dir, REL2), JSON.stringify({ ...(JSON.parse(readFileSync(join(dir, REL), 'utf8')) as RawRecord), id: 'drugi', name: 'Drugi', weekdays: [] }))
  }
  const both = (): WeekFix[] => [WEEK_TEMPLATE, 'drugi'].map((template) => ({ id: `start:${template}`, kind: 'start', template, templateName: template === 'drugi' ? 'Drugi' : 'Roboczy', block: 'obiad', name: 'Obiad', text: '', was: 13 * H, to: 14 * H, preset: true }))
  const startOf = (x: Morning, rel: string) => templatePlaceOn(templateFrom(json(x, rel))!.versions[0]!.blocks.find((b) => b.id === 'obiad')!, TOMORROW).startMin

  it('dwa szablony, drugi zmieniony na innym komputerze (okno jeszcze tego nie wie): pytanie o drugi, a pierwszy ma swój dymek z „Cofnij” – nic po cichu', async () => {
    const x = await monday({ prepare: (dir) => (company.prepare(dir), second.prepare(dir)) })
    const telefon = () => (json(x, paths.day(company.day)).blocks as RawRecord[]).find((b) => b.id === 'telefon')!.startMin
    const link = () => json(x, attachmentRel('zal1')).removedAt ?? null
    other(x.dir, (raw) => withBlock(raw, 'obiad', { startMin: 12 * H }))
    const [one, two] = both()
    expect(await answerFixes(x.today, [one!, { ...one!, id: 'remove', kind: 'remove', block: 'spacer', name: 'Samotny spacer', was: null, to: null }, two!], null)).toBe(false)
    expect(toasts()).toContain('Ta zmiana spotkała się ze zmianą z innego komputera – odpowiedz na pytanie u góry okna.')
    expect(toasts().at(-1)).toMatch(/^Przyjęto 2 poprawki w szablonie „Roboczy” od 20\.10/)
    expect([startOf(x, REL), startOf(x, REL2)]).toEqual([14 * H, 12 * H])
    // What goes with the first one went with it; the answer waits with the question.
    expect([telefon(), link()]).toEqual([18 * H, placeLogical(x.today, 4 * H)])
    expect(answer(x)).toBeUndefined()
    await undoLast()
    expect([startOf(x, REL), startOf(x, REL2), telefon(), link()]).toEqual([13 * H, 12 * H, null, null])
    expect(block(x, 'spacer').in).toBe(true)
    expect(toasts()).not.toContain(FIXES_CHANGED_TEXT)
  })

  it('dwa szablony: jeden zapis i jedno „Cofnij”; drugi zmieniony od tego czasu – „Cofnij” nie cofa połowy', async () => {
    const x = await monday(second)
    expect(await answerFixes(x.today, both(), null)).toBe(true)
    expect(toasts().at(-1)).toBe('Przyjęto 2 poprawki w szablonach „Roboczy”, „Drugi” od 20.10')
    expect(sent).toHaveLength(1)
    expect([startOf(x, REL), startOf(x, REL2)]).toEqual([14 * H, 14 * H])
    const undo = useUi.getState().toasts.at(-1)!.action!
    await updateRecord(REL2, (raw) => withBlock(raw, 'obiad', { startMin: 15 * H }))
    await undo.run()
    expect(toasts()).toContain(FIXES_CHANGED_TEXT)
    expect([startOf(x, REL), startOf(x, REL2)]).toEqual([14 * H, 15 * H])
    expect(answer(x)).toBe('seen')
    // As the click left it again: the whole goes.
    await updateRecord(REL2, (raw) => withBlock(raw, 'obiad', { startMin: 14 * H }))
    await undo.run()
    expect([startOf(x, REL), startOf(x, REL2)]).toEqual([13 * H, 13 * H])
    expect(answer(x)).toBeUndefined()
  })

  it('ten sam blok zmieniony w szablonie na innym komputerze w chwili zapisu: pytanie o szablon, a odpowiedź na listę czeka z nim – bez dymku „Cofnij”', async () => {
    const x = await monday()
    const changed = withBlock(json(x, REL), 'obiad', { startMin: 12 * H })
    race = () => writeFileSync(join(x.dir, REL), JSON.stringify(changed))
    await click('week-fixes-accept')
    await toast('Ta zmiana spotkała się ze zmianą z innego komputera')
    expect(toasts().some((t) => t.startsWith('Przyjęto'))).toBe(false)
    expect(json(x, REL)).toEqual(changed)
    expect(answer(x)).toBeUndefined()
  })
})

describe('„Nie teraz” i „Zatwierdź”', () => {
  it('„Nie teraz” zamyka listę na ten tydzień: tylko odpowiedź w pliku dnia, z „Cofnij”', async () => {
    const x = await monday()
    const before = json(x, REL)
    await click('week-fixes-later')
    await toast(FIXES_CLOSED_TEXT)
    expect(sent.map((s) => s.map((e) => e.rel))).toEqual([[paths.day(x.today)]])
    expect(answer(x)).toBe('seen')
    expect(json(x, REL)).toEqual(before)
    await until(() => q('side-b') == null, 'wiersz odpowiedziany')
    await undoLast()
    expect(answer(x)).toBeUndefined()
    await shown()
  })

  it('„Zatwierdź” mówi, że poprawki zostają, niczego z nich nie przyjmuje i nie zamyka listy – pasek mówi to samo', async () => {
    const x = await monday()
    const before = json(x, REL)
    setMorningPicks(x.today, { fixes: { nieznane: true } })
    expect(q('morning-words')!.textContent).not.toMatch(/Strona B|popraw/)
    expect(q('morning-waits')!.textContent).toBe('Bez odpowiedzi zostaje: 3 poprawki szablonu (przyjmuje je tylko „Przyjmij zaznaczone”)')
    const bar = (x.hub as unknown as { morning: { list(): Promise<{ write: MorningWrite } | null> } }).morning
    const write = (await bar.list())!.write
    expect(morningBarDetail(write).whole).toBe(`${q('morning-words')!.textContent}. ${q('morning-waits')!.textContent}`)
    await click('morning-approve')
    await toast('Zapisano')
    expect(json(x, REL)).toEqual(before)
    expect(answer(x)).toBeUndefined()
    await until(() => q('morning-state')!.textContent === 'zatwierdzony · do decyzji 1', 'lista czeka')
    expect(rows().filter((r) => r.startsWith('sideB'))).toEqual(q('morning-steps') ? ['sideB='] : [])
  })
})

describe('dwa urządzenia', () => {
  it('odpowiedź z innego urządzenia zdejmuje listę; klik sprzed tej wiadomości nic nie zapisuje i mówi dlaczego', async () => {
    const x = await monday()
    // The other device's answer, on the disk before this window reads it.
    const rel = join(x.dir, paths.day(x.today))
    writeFileSync(rel, JSON.stringify({ ...(JSON.parse(readFileSync(rel, 'utf8')) as RawRecord), asked: { sideB: 'seen' } }))
    const before = json(x, REL)
    await click('week-fixes-accept')
    await toast(FIXES_ANSWERED_TEXT)
    expect(json(x, REL)).toEqual(before)
    await reloadData(true)
    await until(() => q('side-b') == null, 'lista zdjęta')
  })

  it('ta sama odpowiedź na obu bez łączności daje te same pliki – nie ma o co pytać', async () => {
    const run = async () => {
      const x = await monday()
      await tick('Samotny spacer')
      await click('week-fixes-accept')
      await toast('Przyjęto 3 poprawki')
      const { updatedAt: _a, ...tpl } = json(x, REL)
      const { updatedAt: _b, ...day } = x.day(x.today) as RawRecord
      await x.close()
      m = null
      document.body.innerHTML = ''
      return { tpl, day }
    }
    const one = await run()
    expect(await run()).toEqual(one)
  })
})
