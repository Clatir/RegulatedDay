/**
 * The fields of a template's session in its panel (D511, D515), without DOM: the choices of „według czasu” – New York,
 * London, Poland, a zone a session of the layer had (kept as it was) and „zwykły blok” (no rules of a session) – and the
 * change a choice makes; the answers of the weekdays („✓ tak · ? pytaj · ✗ nie”, a click – the next one); the template's
 * block a block of the axis of „Szablony” is (a session of the day is its entry) and the version that axis shows (every
 * entry on its day).
 */
import { sessionWindow } from '@shared/engine/createDay'
import { isSessionEntry, sessionIdOf, templateBlockFor, type PlanBlock, type TemplateVersion } from '@shared/model/plan'
import { isPlain, type SessionChoice, type SettingsChange } from '@shared/model/settings'
import { PL_ZONE } from '@shared/time/zone'
import { blockSessionFor, entryDef, marketsOfZone, sessionEntries, zoneChoices } from '@shared/model/templateSessions'

/** „Według czasu” of a block that is no session: an ordinary block of its category. */
export const NO_ZONE = '-'

export function zoneOptions(current: string | null): Array<{ value: string; label: string }> {
  return [...zoneChoices(current), { value: NO_ZONE, label: 'zwykły blok (bez reguł sesji)' }]
}

/**
 * A choice of „według czasu”: the zone with its markets (the hour in Polish time, the answers of the weekdays and the
 * session's id stay), fixed; „zwykły blok” – no field. A block becoming a session never takes another session's id of its
 * version (`blocks`, T1416).
 */
export function zonePatch(b: Pick<PlanBlock, 'id' | 'session'>, zone: string, blocks: readonly PlanBlock[] = []): Partial<PlanBlock> {
  if (zone === NO_ZONE) return { session: null }
  return { session: { ...(b.session ?? blockSessionFor(b, blocks, zone)), zone, markets: marketsOfZone(zone) }, fixed: true }
}

/** What a weekday's answer shows on its button and says. */
export const DAY_MARK: Record<SessionChoice, string> = { yes: '✓', ask: '?', no: '✗' }
export const DAY_WORD: Record<SessionChoice, string> = { yes: 'tak', ask: 'pytaj rano', no: 'nie' }

/** A click on a weekday: tak → pytaj → nie → tak. */
const NEXT: Record<SessionChoice, SessionChoice> = { yes: 'ask', ask: 'no', no: 'yes' }

/** The session with the answer of weekday `i` (0 – Monday) moved on by a click (D515). */
export function dayPatch(b: Pick<PlanBlock, 'session'>, i: number): Partial<PlanBlock> {
  const s = b.session!
  return { session: { ...s, days: s.days.map((c, j) => (j === i ? NEXT[c] : c)) } }
}

/**
 * The template's block of each block of the day the axis shows (by the day's id): one of origin „template” by its source, a
 * session by its entry – the session's id is its entry's (`sessionIdOf`). `date` – the day of the axis (the entries it has, T6662).
 */
export function axisSources(plan: readonly Pick<PlanBlock, 'id' | 'origin' | 'sourceId'>[], version: readonly PlanBlock[], date?: string): Map<string, string> {
  // The first entry of a session's id (T1416) – the one the day has.
  const entries = new Map(sessionEntries({ blocks: [...version] }, date).map((b) => [sessionIdOf(b), b.id]))
  const out = new Map<string, string>()
  for (const b of plan) {
    if (!b.sourceId) continue
    if (b.origin === 'template') out.set(b.id, b.sourceId)
    else if (b.origin === 'session' && entries.has(b.sourceId)) out.set(b.id, entries.get(b.sourceId)!)
  }
  return out
}

/**
 * The version as the axis of „Szablony” draws it on `date` (D515, T1417, T1455): every session of the template whole and on its
 * day – whatever the answer of the weekday the axis shows or an early close of its market that day (no markets, no „nie”): a
 * block of the template to open and change. Its zone stays, so in the weeks of the shift of the clocks in the USA it stands an
 * hour earlier and the wake with it (D372 – the axis keeps the shift of the wake); one the shift would take out of the day
 * stays at its hour as written (Polish time). The version's own blocks keep theirs – the panel shows them.
 */
export function axisVersion(v: TemplateVersion, date: string): TemplateVersion {
  if (!v.blocks.some(isSessionEntry)) return v
  const year = Number(date.slice(0, 4))
  return {
    ...v,
    blocks: v.blocks.map((b) => {
      if (!isSessionEntry(b)) return b
      // D1119 (T6662): at the hour the entry has that day (none on it – as it is written).
      const own = templateBlockFor(b, date)
      const zone = sessionWindow(entryDef(own && isSessionEntry(own) ? own : b, year), date) ? b.session.zone : PL_ZONE
      return { ...b, session: { ...b.session, zone, markets: [], days: b.session.days.map((c) => (c === 'no' ? 'yes' : c)) } }
    })
  }
}

/**
 * The changes of the settings as the axis of „Szablony” counts its template (T1450): without the layer the move of sessions
 * took (`movedLayer`) – the template as it is written, never the layer of a template „not come yet”; without the buffers of decompression
 * (`decompress`, D583, T2460: a template has none – the days it makes count them).
 */
export function previewChanges(changes: readonly SettingsChange[]): SettingsChange[] {
  return changes.map((c) => (isPlain(c.patch) && (c.patch.movedLayer !== undefined || c.patch.decompress !== undefined) ? { ...c, patch: { ...c.patch, movedLayer: undefined, decompress: undefined } } : c))
}
