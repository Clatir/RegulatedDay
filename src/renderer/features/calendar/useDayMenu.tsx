/**
 * The menu of a day (D1118) with its actions and windows – one for every view: „Dziś” (the right button on the day's bar and its „⋯”), „Tydzień”, „3 dni” and
 * „Agenda” (the heading of a day; the phone – a finger held on it) and the calendar (its cells, also several days). The entries are `dayMenu`; here is what they do:
 * the type of a day to come at once and today's through the window with its proposals (D1112, `TypeChangeDialog`), the wake (`setWakeOnDays`), the template
 * (`useApplyFlow`), the copy – „Skopiuj na jutro” in one click, asking first when tomorrow has a plan of its own (`CopyTomorrowDialog`), the other days in the
 * window of days with the warning of D330 – and „Zapisz jako szablon / rutynę…” (`SaveAsWindow`). Every change has its „Cofnij” (the actions' own lines).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { RawRecord } from '@shared/api'
import { countLabel, logicalClock, plDate } from '@shared/format'
import { groupCount } from '@shared/groupText'
import { dayFileFrom, type DayFile, type Template } from '@shared/model/plan'
import { DAY_TYPE_NAMES, settingsOn, type DayTypeId } from '@shared/model/settings'
import { shortDay } from '@shared/quickDates'
import { logicalDayOf } from '@shared/time/day'
import { addDays, weekday } from '@shared/time/zone'
import { ContextMenu, type MenuEntry } from '../../components/ContextMenu'
import { Dialog } from '../../components/Dialog'
import { useBusy } from '../../lib/busy'
import { readDayFiles, useData } from '../../store/data'
import { dayTypeNow, readDay, useDayCount, type DayModel } from '../../store/day'
import { useFeature } from '../../store/features'
import type { GroupView } from '../../store/groupLine'
import { toast } from '../../store/ui'
import type { Names } from '../plan/blockView'
import { SaveAsWindow, type SaveAsOpen } from '../plan/SaveAsDialogs'
import { useApplyFlow } from '../templates/ApplyTemplate'
import { copyDayTo, setWakeOnDays } from '../today/dayActions'
import { setDayType } from '../today/dayTypeEdit'
import { CopyDayDialog, copySource } from '../today/MoveDialogs'
import { TypeChangeDialog } from '../today/TypeChangeDialog'
import { dayMenu, type DayMenuActions, type MenuDay } from './dayMenu'

const DAY_UNREAD = 'tego dnia nie da się teraz odczytać. Spróbuj za chwilę.'

/** What a day of the menu is by its file (`raw`) and the settings of that day. */
export function menuDayOf(date: string, raw: RawRecord | null, weekTypes: readonly DayTypeId[]): MenuDay {
  const own = raw ? dayFileFrom(raw, date) : null
  return { type: own?.dayType ?? weekTypes[weekday(date) - 1]!, own: own?.dayType != null, wake: own?.wakeMin ?? null }
}

/**
 * What of the target's own plan a copy of a day takes away, in words („3 bloki, pobudka 08:30”) – null: nothing arranged there, the copy asks nothing. Its
 * blocks, its own wake (the copy's takes its place), and its type when the copy brings another.
 */
export function arrangedWords(file: DayFile | null, copy: { dayType: string | null; wakeMin: number | null }): string | null {
  if (!file) return null
  const n = file.blocks.length
  const out = [
    ...(n ? [countLabel(n, 'blok', 'bloki', 'bloków')] : []),
    ...(file.dayType && copy.dayType && file.dayType !== copy.dayType ? [`typ ${DAY_TYPE_NAMES[file.dayType]}`] : []),
    ...(file.wakeMin != null && file.wakeMin !== copy.wakeMin ? [`pobudka ${logicalClock(file.wakeMin)}`] : [])
  ]
  return out.length ? out.join(', ') : null
}

type Open = { type: DayTypeId | null } | 'addType' | 'copy'

export interface DayMenuOptions {
  /** The test id of the menu; its entries – `<testId>-<key>` unless `entryId` says otherwise. */
  testId: string
  entryId?: (key: string) => string
  /** The files of days the view has read already – the others are read when the menu opens. */
  files?: Readonly<Record<string, RawRecord | null>>
  /** The calendar's own way of several days (its line „Zmieniono N dni”); of today alone the type goes its own way here. */
  many?: Pick<DayMenuActions, 'setType' | 'setWake'>
  /** The template was written to the days (not only its window opened). */
  onApplied?: (dates: readonly string[]) => void
  /** Another save of the view runs. */
  busy?: boolean
}

export interface DayMenuUse {
  /** The menu of `dates` at `at` – shown once what the days are is read. */
  open: (dates: readonly string[], at: { x: number; y: number }) => void
  /** The same entries for one day the view has counted (the „⋯” of „Dziś”). */
  entriesOf: (model: DayModel) => MenuEntry[]
  /** „Typ dnia” of the menu for a button of the view (the calendar's bar): today alone – the window with its proposals. */
  setType: DayMenuActions['setType']
  busy: boolean
  /** The menu and the windows – rendered once by the view. */
  node: ReactNode
}

export function useDayMenu(view: GroupView, o: DayMenuOptions): DayMenuUse {
  const templates = useData((s) => s.templates)
  const today = useData((s) => s.view?.today ?? '')
  const [menu, setMenu] = useState<{ dates: readonly string[]; at: { x: number; y: number }; days: ReadonlyMap<string, MenuDay>; made: boolean; changed: DayTypeId | null } | null>(null)
  const [window_, setWindow] = useState<{ date: string; open: Open } | null>(null)
  const [saving, setSaving] = useState<SaveAsOpen | null>(null)
  const [asking, setAsking] = useState<{ from: string; to: string; words: string } | null>(null)
  const [running, run] = useBusy()
  // D1130: „Rutyny” put away – no „Zapisz jako rutynę…”.
  const noRoutines = !useFeature('routines')
  const apply = useApplyFlow()
  const busy = running || apply.busy || o.busy === true
  const asked = useRef(0)
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => void (gone.current = true)
  }, [])

  const known = (model: DayModel | null) => ({ made: model?.fromLog === true, changed: model?.state.facts.snapshots.some((s) => s.reason === 'type') ? dayTypeNow(model) : null })
  /** The menu opens once its days are read: the ✓ and „—” are of the days as they are; of today alone – as the day runs (its type may have changed in the day). */
  const open = (dates: readonly string[], at: { x: number; y: number }) => {
    const mine = ++asked.current
    const now = useData.getState().view?.today ?? ''
    const missing = dates.filter((d) => !(d in (o.files ?? {})))
    const show = (read: Record<string, RawRecord | null>, model: DayModel | null) => {
      if (gone.current || mine !== asked.current) return
      const src = { ...o.files, ...read }
      const { rd } = useData.getState()
      const days = new Map(dates.map((d) => [d, menuDayOf(d, src[d] ?? null, settingsOn(rd.settings, d).weekTypes)]))
      if (model) days.set(model.date, { ...days.get(model.date)!, type: dayTypeNow(model) })
      setMenu({ dates, at, days, ...known(model) })
    }
    const alone = dates.length === 1 && dates[0] === now
    if (!missing.length && !alone) return show({}, null)
    void Promise.all([missing.length ? readDayFiles(missing).catch(() => ({}) as Record<string, RawRecord | null>) : {}, alone ? readDay(now) : null]).then(([read, model]) => show(read, model))
  }

  const seen = async (date: string): Promise<RawRecord | null> => (await readDayFiles([date]).catch(() => ({}) as Record<string, RawRecord | null>))[date] ?? null
  const setOne = (type: DayTypeId | null, date: string) =>
    run(async () => {
      const own = settingsOn(useData.getState().rd.settings, date).weekTypes[weekday(date) - 1]!
      const to = type ?? own
      if (date === logicalDayOf(Date.now())) {
        const model = await readDay(date)
        if (!model) return void toast(`Nie zmieniono typu: ${DAY_UNREAD}`, 'error', 6000)
        // The type it has now: nothing to change – no window of proposals of nothing.
        if (model.fromLog && to === dayTypeNow(model)) return
        if (model.fromLog) return void setWindow({ date, open: { type: to } })
      }
      await setDayType(date, await seen(date), to, plDate(date))
    })
  const copyTomorrow = (from: string) =>
    run(async () => {
      const to = addDays(logicalDayOf(Date.now()), 1)
      if (from === to) return
      const model = await readDay(from)
      if (!model) return void toast(`Nie skopiowano: ${DAY_UNREAD}`, 'error', 6000)
      const files = await readDayFiles([to]).catch(() => ({}) as Record<string, RawRecord | null>)
      // Its plan not known now is not „nothing there”: nothing is written over it unasked.
      if (!(to in files)) return void toast('Nie skopiowano: planu jutra nie da się teraz odczytać. Spróbuj za chwilę.', 'error', 6000)
      const source = copySource(model)
      const words = arrangedWords(files[to] ? dayFileFrom(files[to], to) : null, source)
      if (words) return void setAsking({ from, to, words })
      await copyDayTo(source, [to], () => null)
    })
  const copyOver = (a: { from: string; to: string }) =>
    run(async () => {
      const model = await readDay(a.from)
      if (!model) return void toast(`Nie skopiowano: ${DAY_UNREAD}`, 'error', 6000)
      if (await copyDayTo(copySource(model), [a.to], () => null)) setAsking(null)
    })
  const act: DayMenuActions = {
    setType: (type, dates) => {
      if (dates.length === 1 && (dates[0] === today || !o.many)) return void setOne(type, dates[0]!)
      o.many?.setType(type, dates)
    },
    setWake: (wake, dates) => {
      if (o.many) return o.many.setWake(wake, dates)
      void run(async () => {
        const files = await readDayFiles(dates).catch(() => ({}) as Record<string, RawRecord | null>)
        await setWakeOnDays(dates, today, (d) => files[d] ?? null, wake)
      })
    },
    applyTemplate: (t: Template, dates) => void apply.start(t, dates, o.onApplied && (() => o.onApplied!(dates))),
    copyTomorrow: (date) => void copyTomorrow(date),
    copyTo: (date) => setWindow({ date, open: 'copy' }),
    saveAs: (kind, date) => setSaving({ kind, date, ids: null }),
    addTypeBlocks: (date) => setWindow({ date, open: 'addType' })
  }
  const testId = o.entryId ?? ((key: string) => `${o.testId}-${key}`)
  const entriesOf = (model: DayModel): MenuEntry[] => {
    const day: MenuDay = { type: dayTypeNow(model), own: model.dayFile?.dayType != null, wake: model.dayFile?.wakeMin ?? null }
    const k = model.date === today ? known(model) : { made: false, changed: null }
    return dayMenu([model.date], new Map([[model.date, day]]), today, busy, act, templates, { testId, todayMade: k.made, addType: k.changed, noRoutines })
  }

  const node = (
    <>
      {menu && (
        <ContextMenu
          title={menu.dates.length === 1 ? `Dzień ${plDate(menu.dates[0]!)}` : `Zmień ${groupCount(menu.dates.length, 'day')}`}
          at={menu.at}
          items={dayMenu(menu.dates, menu.days, today, busy, act, templates, { testId, todayMade: menu.made, addType: menu.changed, noRoutines })}
          onClose={() => setMenu(null)}
          testId={o.testId}
        />
      )}
      {window_ && <DayWindow key={`${window_.date}-${typeof window_.open === 'string' ? window_.open : 'type'}`} date={window_.date} open={window_.open} today={today} onClose={() => setWindow(null)} />}
      {asking && <CopyTomorrowDialog {...asking} today={today} busy={busy} onClose={() => setAsking(null)} onCopy={() => void copyOver(asking)} />}
      {saving && <SaveAsWindow open={saving} view={view} onClose={() => setSaving(null)} />}
      {apply.dialogs}
    </>
  )
  return { open, entriesOf, setType: act.setType, busy, node }
}

/** A window over the day counted now („Skopiuj ten dzień do…”, today's change of type); a day that cannot be read – said, the window does not open. */
function DayWindow({ date, open, today, onClose }: { date: string; open: Open; today: string; onClose: () => void }) {
  const { rd, routines, requests } = useData()
  const { model, failed } = useDayCount(date)
  const unread = failed && !model
  useEffect(() => {
    if (!unread) return
    toast(`Nie otwarto okna: ${DAY_UNREAD}`, 'error', 6000)
    onClose()
  }, [unread])
  if (!model) return null
  if (open === 'copy') return <CopyDayDialog model={model} today={today} onClose={onClose} />
  const names: Names = { rd, settings: settingsOn(rd.settings, date), routines, requests }
  if (open === 'addType') return <TypeChangeDialog model={model} names={names} isToday onlyAdd onClose={onClose} />
  return <TypeChangeDialog model={model} names={names} isToday={date === today} {...(open.type ? { initialTo: open.type } : {})} onClose={onClose} />
}

/** „Skopiuj na jutro” onto a tomorrow with a plan of its own: what the copy takes the place of, before anything is written (D1118). */
function CopyTomorrowDialog({ from, to, words, today, busy, onClose, onCopy }: { from: string; to: string; words: string; today: string; busy: boolean; onClose: () => void; onCopy: () => void }) {
  return (
    <Dialog
      title={`Skopiuj ${plDate(from)} na jutro`}
      onClose={() => !busy && onClose()}
      data-testid="copy-tomorrow-ask"
      actions={
        <>
          <button type="button" className="btn" disabled={busy} onClick={onClose} data-testid="copy-tomorrow-cancel">
            Anuluj
          </button>
          <button type="button" className="btn btn-accent" disabled={busy} onClick={onCopy} data-testid="copy-tomorrow-over">
            Zastąp plan jutra
          </button>
        </>
      }
    >
      <p className="text-[13px]">
        Jutro ({shortDay(to, today)}) ma już swój plan: {words}.
      </p>
      <p className="mt-2 text-[12.5px] text-muted">Kopia go zastąpi – sesje i wykłady zostają z planu jutra. „Cofnij” przywróci to, co było.</p>
    </Dialog>
  )
}
