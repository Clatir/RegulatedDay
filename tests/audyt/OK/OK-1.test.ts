// OK-1: the main process counts as seen other lines than the bar shows – `shownQuestions` slices the first 1–2 lines of
// the view, the bar shows `barLines(...).shown` (one `moved:`/`quick:` at most; in a quiet mode routines, tasks and „Jak
// poszło?” wait in „⋯”). A click of the desktop bar must count „everything the bar shows then” (spec „Powiadomienia”, T340).
import { describe, expect, it } from 'vitest'
import { barLines } from '@renderer/widget/Bar'
import { noFolderView, SEEN_LINE, type BarLine, type WidgetView } from '@shared/widget'
import { WidgetEngine } from '../../../src/main/widget'

const DAY = '2026-10-21'
const line = (id: string): BarLine => ({ id, text: id, actions: [], dot: false })
const view = (lines: BarLine[], quiet: boolean): WidgetView => ({ ...noFolderView(), day: DAY, quiet, lines, block: null, requests: { people: [], running: null, interrupted: null } })
/** `shownQuestions` of the main process over a given view (the engine's own `current()` stubbed). */
const mainSeen = (v: WidgetView): string[] => WidgetEngine.prototype.shownQuestions.call({ current: () => v } as unknown as WidgetEngine)
/** What the bar shows and counts (`useSeen` over `barLines(...).shown`). */
const barSeen = (v: WidgetView): string[] => [v.question?.id, ...barLines(v.lines, v.quiet).shown.map((l) => l.id)].filter((x): x is string => !!x && SEEN_LINE.test(x))

describe('OK-1 – shownQuestions a linie paska (barLines)', () => {
  it('OK-1 (A): dwie linie „Cofnij” i przypomnienie – pasek pokazuje przypomnienie, kliknięcie paska musi je zaliczyć', () => {
    const remind = `remind:${DAY}:morning`
    const v = view([line('moved:variant'), line('moved:push'), line(remind)], false)
    expect(barSeen(v)).toEqual([remind])
    expect(mainSeen(v)).toEqual(barSeen(v))
  })

  it('OK-1 (B′): „mniej pytań” – rutyna w „⋯”, w jedynym wierszu przypomnienie; pasek je pokazuje, main musi je zaliczyć', () => {
    const remind = `remind:${DAY}:ritual`
    const v = view([line(`routine:${DAY}:r`), line(remind)], true)
    expect(barSeen(v)).toEqual([remind])
    expect(mainSeen(v)).toEqual(barSeen(v))
  })
})
