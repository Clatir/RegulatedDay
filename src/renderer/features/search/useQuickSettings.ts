/**
 * The open palette's rows of a setting changed from the words typed (D1124): the values as they are now, the rows (`quickSettings.ts`), and
 * what Enter on a change does (`quickApply.ts`). What only the main process knows („Uruchamiaj z Windows”, „Instalacja w nocy”) is read once,
 * when the palette opens; a setting that cannot be read is not offered.
 */
import { useEffect, useMemo, useState } from 'react'
import { settingsOn } from '@shared/model/settings'
import { GROUP_SIZE, type SearchRecord } from '@shared/search'
import { addDays } from '@shared/time/zone'
import { useData } from '../../store/data'
import { useMachine } from '../../store/machine'
import { useWidget } from '../../store/widget'
import { applyQuick } from '../settings/quickApply'
import { quickMatches, quickQueries, quickRows, quickSettings, type QuickRow, type QuickValues } from '../settings/quickSettings'

export interface PaletteQuick {
  /** The rows that change a setting. */
  changes: readonly SearchRecord[]
  /** The ways to the fields named: the reason no change is offered, else the field's own result. */
  leads: readonly SearchRecord[]
  /** Those of `leads` that say why no change is offered: they stand instead of the plain results of their fields. */
  reasoned: readonly SearchRecord[]
  apply: (id: string) => void
}

interface Shell {
  /** Null – not read (or this identity has no Run entry): not offered. */
  autostart: boolean | null
  nightInstall: boolean | null
}

const NONE: PaletteQuick = { changes: [], leads: [], reasoned: [], apply: () => undefined }

function useShell(on: boolean): Shell {
  const [shell, setShell] = useState<Shell>({ autostart: null, nightInstall: null })
  useEffect(() => {
    if (!on) return
    let gone = false
    const read = (patch: () => Promise<Partial<Shell>>) =>
      void (async () => {
        try {
          const p = await patch()
          if (!gone) setShell((s) => ({ ...s, ...p }))
        } catch {
          // Not read now: not offered.
        }
      })()
    read(async () => {
      const a = await window.rd.autostart()
      return { autostart: a.supported ? a.willStart : null }
    })
    read(async () => ({ nightInstall: (await window.rd.appInfo()).nightInstall }))
    return () => {
      gone = true
    }
  }, [on])
  return shell
}

export function useQuickSettings(query: string, today: string, records: readonly SearchRecord[], on: boolean): PaletteQuick {
  const rd = useData((s) => s.rd)
  const dataOpen = useData((s) => s.view?.status === 'open')
  const prefs = useMachine((s) => s.prefs)
  const barClosed = useWidget((s) => s.view?.barClosed ?? false)
  const shell = useShell(on)
  return useMemo(() => {
    if (!on || !quickQueries(query).length) return NONE
    const matches = quickMatches(query, quickSettings({ dataOpen, autostart: shell.autostart != null, nightInstall: shell.nightInstall != null })).slice(0, GROUP_SIZE)
    if (!matches.length) return NONE
    const values: QuickValues = {
      today: settingsOn(rd.settings, today, Date.now()),
      tomorrow: settingsOn(rd.settings, addDays(today, 1)),
      general: rd.general,
      prefs,
      barClosed,
      autostart: shell.autostart === true,
      nightInstall: shell.nightInstall === true
    }
    const rows: QuickRow[] = quickRows(matches, values)
    const changes = rows.filter((r) => r.change)
    const refused = rows.filter((r) => !r.change).map((r) => r.record)
    // The field itself beside its change: a plain Enter on it opens it, as before.
    const fields = changes.flatMap((r) => records.filter((x) => x.kind === 'setting' && x.id === r.change!.setting.field))
    const leads = [...refused, ...fields]
    return {
      changes: changes.map((r) => r.record),
      reasoned: refused,
      leads: leads.filter((r, i) => leads.findIndex((x) => x.id === r.id) === i),
      apply: (id: string) => {
        const change = changes.find((r) => r.record.id === id)?.change
        if (change) void applyQuick(change.setting, change.value, values)
      }
    }
  }, [on, query, today, records, rd, dataOpen, prefs, barClosed, shell])
}
