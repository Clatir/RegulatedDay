// OK-1: the main process counts as seen the lines the bar shows (`barLines(...).shown`, one rule – K7), not the first 1–2 lines
// of the view: one `moved:`/`quick:` at most on view, in a quiet mode routines, tasks and „Jak poszło?” wait in „⋯”. A click of
// the desktop bar counts „everything the bar shows then” (spec „Powiadomienia”, T340) – the same lines the window counts (`useSeen`).
import { describe, expect, it } from 'vitest'
import { barLines, noFolderView, seenIds, type BarLine, type WidgetView } from '@shared/widget'
import { WidgetEngine } from '../../src/main/widget'

const DAY = '2026-10-21'
const line = (id: string): BarLine => ({ id, text: id, actions: [], dot: false })
const view = (lines: BarLine[], quiet: boolean, question: BarLine | null = null): WidgetView => ({ ...noFolderView(), day: DAY, quiet, question, lines, block: null, requests: { people: [], running: null, interrupted: null } })
/** `shownQuestions` of the main process over a given view (the engine's own `current()` stubbed). */
const mainSeen = (v: WidgetView): string[] => WidgetEngine.prototype.shownQuestions.call({ current: () => v } as unknown as WidgetEngine)
/** What the bar's renderer counts (`useSeen` over `barLines(...).shown`). */
const barSeen = (v: WidgetView): string[] => seenIds(v.question, barLines(v.lines, v.quiet).shown)

describe('shownQuestions – te same linie, co pasek (OK-1)', () => {
  it('dwie linie „Cofnij” i przypomnienie – pasek pokazuje przypomnienie, kliknięcie paska je zalicza', () => {
    const remind = `remind:${DAY}:morning`
    const v = view([line('moved:variant'), line('moved:push'), line(remind)], false)
    expect(barSeen(v)).toEqual([remind])
    expect(mainSeen(v)).toEqual([remind])
  })

  it('„mniej pytań” – rutyna w „⋯”, w jedynym wierszu przypomnienie; main je zalicza', () => {
    const remind = `remind:${DAY}:ritual`
    const v = view([line(`routine:${DAY}:r`), line(remind)], true)
    expect(barSeen(v)).toEqual([remind])
    expect(mainSeen(v)).toEqual([remind])
  })

  it('„Dalej?” i linie na widoku – bez tych w „⋯” i bez linii, które nie są pytaniem', () => {
    const next = line(`next:${DAY}:b1:0`)
    const v = view([line(`reserve:${DAY}:c:600`), line('water:x'), line(`return:${DAY}:b1:0`)], false, next)
    expect(mainSeen(v)).toEqual([next.id, `reserve:${DAY}:c:600`])
    expect(mainSeen(v)).toEqual(barSeen(v))
  })

  it('bez dnia – nic', () => {
    expect(mainSeen({ ...view([line(`reserve:${DAY}:c:600`)], false), day: null })).toEqual([])
  })
})
