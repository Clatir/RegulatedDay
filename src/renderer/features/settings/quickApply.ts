/**
 * The writes of a setting changed from Ctrl K (D1124, the rows – `quickSettings.ts`). A dated one from tomorrow (spec „Każda zmiana … domyślnie
 * od jutra”, whatever the bar of the settings' page holds): its message has „Od dziś” and „Cofnij”. The others work at once: their message has
 * „Cofnij”. „Cofnij” takes the change back only while the setting still stands as it left it.
 */
import { featureOn } from '@shared/model/features'
import { rdFrom } from '@shared/model/rd'
import { settingsOn, type DayTypeId } from '@shared/model/settings'
import type { RawRecord } from '@shared/api'
import { addDays } from '@shared/time/zone'
import { dropChange, UNDO_DONE, UNDO_KEPT } from '../../lib/undoStack'
import { editOf, isSaved, logEvents, rawRecord, trySaveRd, trySaveWith, useData } from '../../store/data'
import { setMachinePrefs, shellChanged, useMachine } from '../../store/machine'
import { toast, undoToast, UNDO_MS, useUi } from '../../store/ui'
import { useWidget } from '../../store/widget'
import { inForceText, todayNow, WITHDRAW_GONE_TEXT } from './plannedWithdraw'
import { atPath, BAR_KEY, quickValueText, type QuickSetting, type QuickValue, type QuickValues } from './quickSettings'
import { setFeature, setModule, todayTypeNow, TODAY_UNREAD_TEXT, withSettingsChange } from './settingsStore'

export const FROM_TODAY_LABEL = 'Od dziś'
/** What a „Cofnij” says when the setting was changed again since (D313: that change stays). */
export const CHANGED_SINCE_TEXT = 'Ustawienie zmieniło się od tego czasu – zostaje tak, jak jest teraz.'
/** What „Cofnij” of a change „od dziś” says while today cannot be read: nothing taken back, neither the setting nor the day (A7-09). */
export const TODAY_UNDO_UNREAD_TEXT = 'Nie cofnięto – nie da się teraz odczytać dzisiejszego dnia. Spróbuj za chwilę.'

const keptSince = (): void => void toast(CHANGED_SINCE_TEXT, 'info', 8000)

/** A patch of the dated settings for one path (laid over the settings in force, so only this value changes). */
const patchOf = (path: readonly string[], value: QuickValue): Record<string, unknown> => ({ [path[0]!]: path.length === 1 ? value : patchOf(path.slice(1), value) })

const valueIn = (raw: RawRecord, day: string, path: readonly string[], at: number | null = null): QuickValue => atPath(settingsOn(rdFrom(raw).settings, day, at), path)

const changesOf = (raw: RawRecord): Array<Record<string, unknown>> => (Array.isArray(raw.settings) ? (raw.settings as Array<Record<string, unknown>>) : [])
const without = (raw: RawRecord, id: string): RawRecord => ({ ...raw, settings: changesOf(raw).filter((c) => c.id !== id) })
const lastId = (raw: RawRecord): string => String(changesOf(raw).at(-1)!.id)

const said = (s: QuickSetting, value: QuickValue, when: string) => `„${s.title}”: ${quickValueText(s, value)}${when}.`

/** Today's snapshot of a change from `at`; its type is read before the change is saved, so a day not readable then saves nothing (A7-09). */
const snapshot = (day: string, at: number, dayType: DayTypeId) => logEvents([{ k: 'day.snapshot', day, at, dayType, reason: 'today' }])

/** What a change from tomorrow left: its entry of rd.json, its date, and its place on the window's stack. */
interface Planned {
  id: string
  from: string
  undoId?: number
}

/** A dated setting from tomorrow; „Od dziś” only while today's value is another one. */
async function applyDated(s: QuickSetting, path: readonly string[], value: QuickValue): Promise<void> {
  if (!useData.getState().view) return
  const today = todayNow()
  const planned: Planned = { id: '', from: addDays(today, 1) }
  let todays: QuickValue = value
  const out = await trySaveRd((raw) => {
    todays = valueIn(raw, today, path, Date.now())
    const next = withSettingsChange(raw, patchOf(path, value), planned.from, null)
    planned.id = lastId(next)
    return next
  })
  if (!isSaved(out)) return
  const undo = async () => {
    // Its date came while the message stood (04:00, also before the view reads the new day): it works, so it stays.
    if (planned.from <= todayNow()) return void toast(inForceText(planned.from), 'info', 8000)
    let gone = false
    await trySaveRd((raw) => {
      gone = !changesOf(raw).some((c) => c.id === planned.id)
      return gone ? raw : without(raw, planned.id)
    })
    if (gone) toast(WITHDRAW_GONE_TEXT, 'info', 6000)
  }
  const fromToday = todays === value ? undefined : { label: FROM_TODAY_LABEL, run: () => applyToday(s, path, value, planned) }
  const shown = toast(said(s, value, ' od jutra'), 'info', UNDO_MS, { label: 'Cofnij', run: undo }, fromToday)
  planned.undoId = useUi.getState().toasts.find((t) => t.id === shown)?.undoId
}

/** „Od dziś” of the message: the change from this instant, today's snapshot with it; the one from tomorrow goes when it adds nothing more. */
async function applyToday(s: QuickSetting, path: readonly string[], value: QuickValue, planned: Planned): Promise<void> {
  const today = todayNow()
  // Its date came while the message stood: it works today already.
  if (planned.from <= today) return void toast(said(s, value, ' od dziś'))
  const dayType = await todayTypeNow(today)
  if (!dayType) return void toast(TODAY_UNREAD_TEXT, 'error', 8000)
  const tomorrow = addDays(today, 1)
  const at = Date.now()
  let before: QuickValue = value
  const out = await trySaveRd((raw) => {
    before = valueIn(raw, today, path, at)
    const next = withSettingsChange(raw, patchOf(path, value), today, at, at)
    const lean = without(next, planned.id)
    return valueIn(lean, tomorrow, path) === value ? lean : next
  })
  if (!isSaved(out)) return
  // Its „Cofnij” takes both back: the one from tomorrow is no change of its own any more.
  dropChange(planned.undoId)
  await snapshot(today, at, dayType)
  const undo = async (): Promise<unknown> => {
    let fate = 'back' as 'back' | 'since' | 'unread'
    let snap: Parameters<typeof snapshot> | null = null
    // The day is read in the turn of the save (its type goes to the second snapshot): not readable – neither of the two is written.
    const saved = await trySaveWith(async () => {
      const day = todayNow()
      const undone = Date.now()
      const type = await todayTypeNow(day)
      const raw = rawRecord('rd.json')
      if (!type || !raw) return ((fate = 'unread'), [])
      // Changed since (the same setting again, here or on another device): that stays.
      if (valueIn(raw, day, path, undone) !== value) return ((fate = 'since'), [])
      snap = [day, undone, type]
      return [editOf('rd.json', raw, withSettingsChange(without(raw, planned.id), patchOf(path, before), day, undone, undone))]
    })
    if (fate === 'unread') {
      toast(TODAY_UNDO_UNREAD_TEXT, 'error', UNDO_MS, { label: 'Cofnij', run: undo })
      return UNDO_KEPT
    }
    if (fate === 'since') return keptSince()
    if (snap && isSaved(saved)) await snapshot(...(snap as Parameters<typeof snapshot>))
    return undefined
  }
  undoToast(said(s, value, ' od dziś'), undo)
}

/** A shared setting without a date. */
async function applyGeneral(s: QuickSetting, key: string, value: QuickValue): Promise<void> {
  const general = (raw: RawRecord) => (raw.general && typeof raw.general === 'object' ? (raw.general as Record<string, unknown>) : {})
  const read = (raw: RawRecord) => (rdFrom(raw).general as unknown as Record<string, QuickValue>)[key]!
  let before = value
  const out = await trySaveRd((raw) => {
    before = read(raw)
    return { ...raw, general: { ...general(raw), [key]: value } }
  })
  if (!isSaved(out)) return
  undoToast(said(s, value, ''), async () => {
    let kept = false
    await trySaveRd((raw) => ((kept = read(raw) !== value) ? raw : { ...raw, general: { ...general(raw), [key]: before } }))
    if (kept) keptSince()
  })
}

/** A switch of this computer: `set` writes it, `read` says what it is now; `back` – its „Cofnij”, when that is not the setting set back. */
async function applyHere(s: QuickSetting, value: boolean, set: (on: boolean) => Promise<boolean>, read: () => Promise<boolean> | boolean, back?: () => Promise<void>): Promise<void> {
  const before = await read()
  if ((await set(value)) !== value) return void toast(`Nie udało się zmienić „${s.title}”.`, 'error', 8000)
  undoToast(said(s, value, ''), async () => {
    if ((await read()) !== value) return keptSince()
    if (back) await back()
    else await set(before)
    return UNDO_DONE
  })
}

/** The change of a row of Ctrl K, with its message. `values` – what the palette showed (the bar's „×”). */
export async function applyQuick(s: QuickSetting, value: QuickValue, values: QuickValues): Promise<void> {
  const w = s.write
  switch (w.kind) {
    case 'dated':
      return applyDated(s, w.path, value)
    case 'general':
      return applyGeneral(s, w.key, value)
    case 'module': {
      if (!(await setModule(w.module, value as boolean))) return
      return void undoToast(said(s, value, ''), async () => {
        const now = rawRecord('rd.json')
        if (now && rdFrom(now).general.modules[w.module] === value) await setModule(w.module, !value)
        else keptSince()
      })
    }
    case 'feature': {
      if (!(await setFeature(w.feature, value as boolean))) return
      return void undoToast(said(s, value, ''), async () => {
        const now = rawRecord('rd.json')
        if (now && featureOn(rdFrom(now), w.feature) === value) await setFeature(w.feature, !value)
        else keptSince()
      })
    }
    case 'pref': {
      const read = () => {
        const prefs = useMachine.getState().prefs
        if (s.key === BAR_KEY) return prefs.desktopBar && !(useWidget.getState().view?.barClosed ?? values.barClosed)
        if (s.key.startsWith('pref.notices.')) return prefs.notices[s.key.slice('pref.notices.'.length) as keyof typeof prefs.notices]
        return prefs[s.key.slice('pref.'.length) as 'sound']
      }
      // Only its „×” hid the bar: the setting was on and stays on, „Cofnij” hides the bar again as the „×” did.
      const closedOnly = s.key === BAR_KEY && useMachine.getState().prefs.desktopBar && !read()
      // The window's own prefs come back from the write; the bar's view (its „×”) follows a moment later.
      const set = async (on: boolean) => (await setMachinePrefs(w.patch(on, useMachine.getState().prefs)), on)
      return applyHere(s, value as boolean, set, read, closedOnly ? () => window.rd.barAction('hideAgain') : undefined)
    }
    case 'autostart':
      return applyHere(
        s,
        value as boolean,
        async (on) => {
          const state = await window.rd.setAutostart(on)
          shellChanged()
          return state.willStart
        },
        async () => (await window.rd.autostart()).willStart
      )
    case 'nightInstall':
      return applyHere(
        s,
        value as boolean,
        async (on) => {
          const info = await window.rd.setNightInstall(on)
          shellChanged()
          return info.nightInstall
        },
        async () => (await window.rd.appInfo()).nightInstall
      )
  }
}
