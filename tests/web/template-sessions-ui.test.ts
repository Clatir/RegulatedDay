/**
 * D511, D515 in the window: no section „Sesje” in the settings (nor in Ctrl K); a block of a template of a category of
 * sessions has „według czasu” (New York, London, Poland – a zone of the layer kept; „zwykły blok”) and the answers of the
 * weekdays (✓ tak · ? pytaj · ✗ nie, a click – the next one); a block given a category of sessions becomes a session („tak”
 * every day), given another – stops being one; the axis of „Szablony” finds a session's entry (also one whose block id is
 * not the session's) and shows every entry, whatever the answer of its sample's weekday.
 */
import { describe, expect, it } from 'vitest'
import { marketDay } from '@shared/calendar/holidays'
import { createDay } from '@shared/engine/createDay'
import { DEFAULT_SETTINGS, DAY_TYPES, NY_ZONE, settingsOn, type SessionChoice } from '@shared/model/settings'
import { planBlock, type Template, type TemplateVersion } from '@shared/model/plan'
import { templateBlockPatch, zoneChoices } from '@shared/model/templateSessions'
import { SETTING_SECTIONS } from '@renderer/features/search/records'
import * as shared from '@renderer/features/settings/SharedSettings'
import { axisSources, axisVersion, DAY_MARK, DAY_WORD, dayPatch, NO_ZONE, previewChanges, zoneOptions, zonePatch } from '@renderer/features/templates/sessionChoices'

const cats = DEFAULT_SETTINGS.categories
const YES7: SessionChoice[] = ['yes', 'yes', 'yes', 'yes', 'yes', 'yes', 'yes']
const MIXED: SessionChoice[] = ['yes', 'ask', 'yes', 'yes', 'yes', 'no', 'no']

describe('sesje w szablonach – okno (D511, D515)', () => {
  it('Ustawienia nie mają sekcji „Sesje”, Ctrl K jej nie znajduje', () => {
    expect(SETTING_SECTIONS.map((s) => s.id)).not.toContain('settings-sessions')
    expect(SETTING_SECTIONS.map((s) => s.title)).not.toContain('Sesje')
    expect(Object.keys(shared)).not.toContain('SessionsSection')
  })

  it('„według czasu”: Nowy Jork, Londyn, Polska, strefa z dawnej warstwy zostaje, „zwykły blok” na końcu; zmiana strefy zostawia dni i id sesji', () => {
    expect(zoneOptions(NY_ZONE).map((o) => o.label)).toEqual(['Nowy Jork', 'Londyn', 'Polska', 'zwykły blok (bez reguł sesji)'])
    expect(zoneOptions('Asia/Tokyo').map((o) => o.value)).toEqual([NY_ZONE, 'Europe/London', 'Europe/Warsaw', 'Asia/Tokyo', NO_ZONE])
    // A zone with its markets, the days and the session's id kept, fixed; „zwykły blok” – no field.
    const ny = { id: 'ny-sesja', session: { zone: NY_ZONE, markets: ['NYSE' as const, 'CME_FX' as const], days: MIXED, id: 'ny' } }
    expect(zonePatch(ny, 'Europe/London')).toEqual({ session: { zone: 'Europe/London', markets: ['UK'], days: MIXED, id: 'ny' }, fixed: true })
    expect(zonePatch(ny, 'Europe/Warsaw')).toEqual({ session: { zone: 'Europe/Warsaw', markets: [], days: MIXED, id: 'ny' }, fixed: true })
    expect(zonePatch({ id: 'b', session: null }, NY_ZONE)).toEqual({ session: { zone: NY_ZONE, markets: ['NYSE', 'CME_FX'], days: YES7 }, fixed: true })
    // A block whose id another session of the version has (T1416): a session's id of its own.
    const other = planBlock({ id: 'x', categoryId: 'sesja', startMin: 14 * 60, durationMin: 60, origin: 'template', session: { zone: NY_ZONE, markets: [], days: YES7, id: 'b' } })
    expect(zonePatch({ id: 'b', session: null }, 'Europe/Warsaw', [other])).toEqual({ session: { zone: 'Europe/Warsaw', markets: [], days: YES7, id: 'b-2' }, fixed: true })
    expect(zonePatch(ny, NO_ZONE)).toEqual({ session: null })
  })

  it('dni wpisu: kliknięcie zmienia tak → pytaj → nie → tak tylko w swoim dniu; przycisk mówi „pn: tak”', () => {
    const b = { session: { zone: NY_ZONE, markets: [], days: MIXED } }
    expect(dayPatch(b, 0).session!.days).toEqual(['ask', 'ask', 'yes', 'yes', 'yes', 'no', 'no'])
    expect(dayPatch(b, 1).session!.days).toEqual(['yes', 'no', 'yes', 'yes', 'yes', 'no', 'no'])
    expect(dayPatch(b, 5).session!.days).toEqual(['yes', 'ask', 'yes', 'yes', 'yes', 'yes', 'no'])
    expect([DAY_MARK.yes, DAY_MARK.ask, DAY_MARK.no]).toEqual(['✓', '?', '✗'])
    expect([DAY_WORD.yes, DAY_WORD.ask, DAY_WORD.no]).toEqual(['tak', 'pytaj rano', 'nie'])
  })

  it('kategoria sesji robi z bloku sesję (czas Nowego Jorku, stały, „tak” każdego dnia), inna kategoria ją zdejmuje; ta sama – bez zmian', () => {
    const plain = planBlock({ id: 'b', categoryId: 'inne', startMin: 20 * 60, durationMin: 60, origin: 'template' })
    expect(templateBlockPatch(plain, { categoryId: 'sesja', variantId: null }, cats)).toEqual({ categoryId: 'sesja', variantId: null, session: { zone: NY_ZONE, markets: ['NYSE', 'CME_FX'], days: YES7 }, fixed: true })
    const session = { ...plain, categoryId: 'sesja', session: { zone: 'Europe/Warsaw', markets: [], days: MIXED } }
    expect(templateBlockPatch(session, { categoryId: 'analiza', variantId: null }, cats)).toEqual({ categoryId: 'analiza', variantId: null, session: null })
    expect(templateBlockPatch(session, { durationMin: 90 }, cats)).toEqual({ durationMin: 90 })
    expect(templateBlockPatch(session, { categoryId: 'sesja' }, cats)).toEqual({ categoryId: 'sesja' })
  })

  it('oś „Szablonów”: sesja dnia to jej wpis w wersji (także wpis z innym id bloku), sesja dawnej warstwy – nie (przygaszona)', () => {
    const plan = [
      { id: 'd1', origin: 'template' as const, sourceId: 'an' },
      { id: 'd2', origin: 'session' as const, sourceId: 'ny' },
      { id: 'd3', origin: 'session' as const, sourceId: 'londyn' },
      { id: 'd4', origin: 'user' as const, sourceId: null },
      { id: 'd5', origin: 'session' as const, sourceId: 'gpw' }
    ]
    const entry = (id: string, session: NonNullable<ReturnType<typeof planBlock>['session']> | undefined) => planBlock({ id, categoryId: 'sesja', startMin: 14 * 60, durationMin: 60, origin: 'template', ...(session ? { session } : {}) })
    const version = [
      entry('an', undefined),
      entry('ny', { zone: NY_ZONE, markets: [], days: YES7 }),
      entry('gpw-sesja', { zone: 'Europe/Warsaw', markets: [], days: YES7, id: 'gpw' }),
      // A second entry of a session's id: the first one is the day's (T1416).
      entry('gpw-2', { zone: 'Europe/Warsaw', markets: [], days: YES7, id: 'gpw' })
    ]
    expect([...axisSources(plan, version)]).toEqual([
      ['d1', 'an'],
      ['d2', 'ny'],
      ['d5', 'gpw-sesja']
    ])
    // An entry called off for good (D1119) is no block of the axis of a later day (T6662); the axis has the version of its day without it.
    const off = version.map((b) => (b.id === 'ny' ? { ...b, until: '2026-10-22' } : b))
    expect([...axisSources(plan, off, '2026-10-22')].map(([, id]) => id)).toEqual(['an', 'gpw-sesja'])
    expect([...axisSources(plan, off, '2026-10-21')].map(([, id]) => id)).toEqual(['an', 'ny', 'gpw-sesja'])
  })

  it('oś „Szablonów” pokazuje każdy wpis w całości – także z „nie” i w dzień skrócony; w tygodniu zmiany czasu z przesunięciem pobudki (D372)', () => {
    const ny = planBlock({ id: 'ny', categoryId: 'sesja', startMin: 14 * 60, durationMin: 6 * 60, fixed: true, origin: 'template', session: { zone: NY_ZONE, markets: ['NYSE'], days: MIXED } })
    const an = planBlock({ id: 'an', categoryId: 'analiza', startMin: 9 * 60, durationMin: 60, origin: 'template' })
    const v: TemplateVersion = { from: '2026-10-19', blocks: [an, ny], budgetMin: null, maxMin: null }
    expect(axisVersion(v, '2026-10-24').blocks.map((b) => b.session?.days ?? null)).toEqual([null, ['yes', 'ask', 'yes', 'yes', 'yes', 'yes', 'yes']])
    expect(v.blocks[1]!.session!.days).toEqual(MIXED)
    // The sample day as the axis counts it: a Saturday („nie”), a day of the shift (27.10), the early close (27.11).
    const sample = (date: string) => {
      const t: Template = { id: 'zwykly', name: 'Dzień zwykły', dayType: 'zwykly', weekdays: [], archived: false, versions: [{ ...axisVersion(v, date), from: '2000-01-01' }] }
      const noLayer = { id: 'm', from: '2000-01-01', at: null, made: 1, patch: { sessions: [], dayTypes: Object.fromEntries(DAY_TYPES.map((x) => [x, { sessions: ['no', 'no', 'no', 'no', 'no', 'no', 'no'] }])) } }
      const s = createDay({ date, changes: [noLayer], templates: [t], lectures: [], series: [], dayFile: { schema: 1, date, dayType: 'zwykly', wakeMin: null, sessions: {}, blocks: [], cancelled: [], movedTo: {}, asked: {}, stepsDone: {} }, holidays: marketDay, at: null })
      return { wake: s.wakeMin, sessions: s.blocks.filter((b) => b.origin === 'session').map((b) => [b.sourceId, b.startMin, b.durationMin]) }
    }
    for (const d of ['2026-10-24', '2026-11-27']) expect(sample(d)).toEqual({ wake: 6 * 60, sessions: [['ny', 14 * 60, 6 * 60]] })
    // The week the USA keeps summer time and Europe not: the session an hour earlier, the wake with it (D372).
    expect(sample('2026-10-27')).toEqual({ wake: 5 * 60, sessions: [['ny', 13 * 60, 6 * 60]] })
    // Nothing of a session – the version as it is.
    const all = { ...v, blocks: [an] }
    expect(axisVersion(all, '2026-10-24')).toBe(all)
  })

  it('oś „Szablonów” liczy szablon tak, jak jest zapisany – bez warstwy przeniesienia (T1450)', () => {
    const changes = [{ id: 'sesje-w-szablonach', from: '2026-10-19', at: null, made: 1, patch: { sessions: [], movedLayer: { from: '2026-10-19', sessions: DEFAULT_SETTINGS.sessions, grid: {}, templates: ['zwykly'], made: { 'sesje-zjazd-zdalny': 'zjazd-zdalny' } } } }]
    expect(settingsOn(changes, '2026-10-21').movedLayer).not.toBeNull()
    expect(settingsOn(previewChanges(changes), '2026-10-21').movedLayer).toBeNull()
  })

  it('kreator: strefy Nowy Jork, Londyn, Polska i strefa spoza listy (np. Tokio w szkicu) jako dodatkowa opcja z jej nazwą', () => {
    expect(zoneChoices(NY_ZONE).map((o) => o.label)).toEqual(['Nowy Jork', 'Londyn', 'Polska'])
    expect(zoneChoices('Asia/Tokyo')).toEqual([
      { value: NY_ZONE, label: 'Nowy Jork' },
      { value: 'Europe/London', label: 'Londyn' },
      { value: 'Europe/Warsaw', label: 'Polska' },
      { value: 'Asia/Tokyo', label: 'Asia/Tokyo' }
    ])
  })
})
