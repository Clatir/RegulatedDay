/**
 * The shared settings (spec „Macierz ustawień”, „Moduły”): the date changes apply from (by default tomorrow; „od dziś”
 * with a snapshot of today), the modules (at once), the day types and the week, sleep (sessions are entries of the
 * templates since D511 – „Szablony”), the boundary, energy, reminders, the questions of the day, the breaks, water and solitude
 * (the ways of regeneration are variants in „Kategorie”, D510). The
 * fields show the values in force from the chosen date; a minimum of regeneration that would not fit before the bedtime
 * (the same function as the hard end) is a warning – saving is still possible.
 */
import { useMemo } from 'react'
import { DAY_TYPE_FIELDS, FIELD_GROUP_NAMES, NUMBER_FIELDS, TOGGLE_FIELDS, shownField, type FieldGroup } from '@shared/model/fields'
import { FEATURES, FEATURES_NOTE, FEATURES_TITLE, FEATURE_INFO, featureLabel } from '@shared/model/features'
import { newId } from '@shared/model/ids'
import { MODULES, MODULE_NAMES } from '@shared/model/rd'
import { DAY_TYPES, DAY_TYPE_NAMES, RANGES, settingsOn, type DayTypeId, type RulesSettings } from '@shared/model/settings'
import { placeLogical } from '@shared/time/day'
import { addDays } from '@shared/time/zone'
import { useCompact } from '../../components/compact'
import { Choice, DateField, TextField } from '../../components/fields'
import { HelpMark } from '../../components/HelpMark'
import { moduleToggleLabel } from '../../lib/sameWords'
import { withoutAway } from '../../lib/awayWords'
import { FIELD_HINTS } from '../../lib/fieldHints'
import { FIELD_TERMS } from '../help/glossary'
import { Field, NowTag, Section, Segmented, Toggle } from '../../components/ui'
import { useData } from '../../store/data'
import { countDay } from '../../store/day'
import { toast } from '../../store/ui'
import { SettingNumber } from './SettingNumber'
import { fieldGroupWhen } from './settingsLayout'
import { saveGeneral, saveSettings, setFeature, setFromDate, setModule, useSettingsFrom, type FromMode } from './settingsStore'

const WEEKDAY_NAMES = ['poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela']

/**
 * The settings in force from the chosen date, and the function that saves a change of them (today's type is read only
 * when a change „od dziś” is saved – no section counts the day by itself, A7-08).
 */
export function useShared(): { s: RulesSettings; today: string; save: (patch: Record<string, unknown>) => Promise<boolean> } {
  const rd = useData((x) => x.rd)
  const today = useData((x) => x.view?.today ?? '')
  const mode = useSettingsFrom((x) => x.mode)
  const date = useSettingsFrom((x) => x.date)
  const s = useMemo(() => {
    const f = mode === 'today' ? { from: today, at: Date.now() } : mode === 'date' && date && date > today ? { from: date, at: null } : { from: addDays(today, 1), at: null }
    return settingsOn(rd.settings, f.from, f.at)
  }, [rd.settings, today, mode, date])
  return { s, today, save: saveSettings }
}

export function FromBar() {
  const mode = useSettingsFrom((x) => x.mode)
  const date = useSettingsFrom((x) => x.date)
  const today = useData((x) => x.view?.today ?? '')
  return (
    <div className="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-panel px-4 py-2.5" data-testid="settings-from">
      <span className="text-[12.5px]">Zmiany ustawień działają</span>
      <Segmented<FromMode>
        value={mode}
        options={[
          { value: 'tomorrow', label: 'od jutra' },
          { value: 'today', label: 'od dziś' },
          { value: 'date', label: 'od daty' }
        ]}
        onChange={(m) => useSettingsFrom.setState({ mode: m, date: m === 'date' ? (date ?? addDays(today, 2)) : date })}
        aria-label="Od kiedy"
        data-testid="settings-from-mode"
      />
      {mode === 'date' && (
        <DateField
          today={today}
          value={date}
          onCommit={(d) => void (setFromDate(d, today) || toast('Data zmian musi być po dzisiejszej – na dziś wybierz „od dziś”.', 'error'))}
          shellClassName="w-[120px]"
          aria-label="Od daty"
          data-testid="settings-from-date"
        />
      )}
      <span className="text-[12px] text-muted">
        {mode === 'today' ? 'Reszta dzisiejszego dnia liczy się według nowych wartości; minuty już sklasyfikowane się nie zmieniają.' : 'Dni wcześniejsze się nie zmieniają. Sekcje ze znacznikiem „od razu” działają bez daty.'}
      </span>
    </div>
  )
}

export function ModulesSection() {
  const g = useData((x) => x.rd.general)
  return (
    <Section title="Moduły" data-testid="settings-modules" tag={<NowTag />} rows>
      <p className="text-[12px] text-muted">Plan, timer, granica, czas wolny i rytuał działają zawsze. Włączenie albo wyłączenie modułu działa od razu, a jego nagrody z dnia zmiany nie liczą się w żadną stronę.</p>
      {MODULES.map((m) => (
        <Field key={m} label={MODULE_NAMES[m]} hint={withoutAway(FIELD_HINTS[`field-module-${m}`] ?? '', g.features) || undefined} data-testid={`field-module-${m}`} labelWidth={200}>
          <Toggle checked={g.modules[m]} onChange={(v) => void setModule(m, v)} label={moduleToggleLabel(g.modules[m])} aria-label={MODULE_NAMES[m]} data-testid={`module-${m}`} />
        </Field>
      ))}
      <FeatureList />
    </Section>
  )
}

/** „Czego nie używasz?” (D1130): a tick is a function you see, taken off – it is gone from every place (`featureOn`). At once, on every device. */
function FeatureList() {
  const on = useData((x) => x.rd.general.features)
  return (
    <div role="group" aria-label={FEATURES_TITLE} data-testid="settings-features">
      <h3 className="text-[13px] font-medium text-fg">{FEATURES_TITLE}</h3>
      <div className="mt-1.5 flex flex-col gap-2 phone:gap-0">
        {FEATURES.map((id) => (
          <label key={id} className="flex w-fit items-start gap-2 phone:w-full phone:min-h-[44px] phone:gap-1" data-testid={`field-feature-${id}`}>
            <input type="checkbox" className="mt-[3px] phone:mt-0" checked={on[id]} onChange={(e) => void setFeature(id, e.target.checked)} aria-label={featureLabel(id)} aria-describedby={`feature-gone-${id}`} data-testid={`feature-${id}`} />
            <span className="min-w-0 phone:py-1.5">
              <span className="block text-[13px] leading-snug">{featureLabel(id)}</span>
              <span id={`feature-gone-${id}`} className="block text-[12px] leading-snug text-muted" data-hint="">
                {FEATURE_INFO[id].gone}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-muted">{FEATURES_NOTE}</p>
    </div>
  )
}

export function DayTypesSection() {
  const { s, today, save } = useShared()
  const { templates, lectures, rd } = useData()
  // Each type's day from tomorrow: does the minimum fit before the bedtime (the same function as the hard end)?
  const warnings = useMemo(() => {
    const d = addDays(today, 1)
    return DAY_TYPES.filter((t) => {
      if (t === 'wolne') return false
      const m = countDay(d, { date: d, dayFile: { schema: 1, date: d, dayType: t }, nextFile: null, prevFile: null, events: [], complete: true, unknown: false, away: false }, { changes: rd.settings, templates, lectures, series: [], routines: [] }, placeLogical(d, 4 * 60), false)
      return m.state.hardEnd.unreachable || (m.state.forecastWorkEnd != null && m.state.hardEnd.at < m.state.forecastWorkEnd)
    })
  }, [today, rd.settings, templates, lectures])
  // The phone (TEL5, T4257): a card to a type – a table of six columns is wider than the screen.
  const compact = useCompact()
  return (
    <Section title="Typy dni" data-testid="settings-daytypes">
      {compact ? (
        <div className="flex flex-col gap-3" data-testid="daytype-cards">
          {DAY_TYPES.map((t, ti) => (
            <div key={t} className="flex flex-col gap-1 rounded-lg border border-line p-3" data-testid={`daytype-card-${t}`}>
              <h3 className="text-[13px] font-medium">{DAY_TYPE_NAMES[t]}</h3>
              {DAY_TYPE_FIELDS.map((f) => (
                <div key={f.key} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 text-[12.5px] text-muted" data-testid={ti === 0 ? `field-daytype-${f.key}` : undefined} data-hint={ti === 0 ? FIELD_HINTS[`field-daytype-${f.key}`] : undefined}>
                    {f.label}
                    {FIELD_TERMS[`field-daytype-${f.key}`] && <HelpMark term={FIELD_TERMS[`field-daytype-${f.key}`]!} />}
                  </span>
                  <SettingNumber
                    field={{ kind: f.kind, range: RANGES[f.key as keyof typeof RANGES] as readonly [number, number], label: `${DAY_TYPE_NAMES[t]}: ${f.label}` }}
                    value={s.dayTypes[t][f.key as 'budgetMin']}
                    onCommit={(v) => save({ dayTypes: { [t]: { [f.key]: v } } })}
                    className="w-[110px] shrink-0"
                    errorPlacement="below"
                    data-testid={`setting-${t}-${f.key}`}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
      <div className="grid items-center gap-x-2 gap-y-1.5" style={{ gridTemplateColumns: `150px repeat(${DAY_TYPE_FIELDS.length}, minmax(0, 1fr))` }}>
        <span />
        {DAY_TYPE_FIELDS.map((f) => (
          <span key={f.key} className="text-[11.5px] text-muted" data-testid={`field-daytype-${f.key}`} data-hint={FIELD_HINTS[`field-daytype-${f.key}`]} title={FIELD_HINTS[`field-daytype-${f.key}`]}>
            {f.label}
            {FIELD_TERMS[`field-daytype-${f.key}`] && <HelpMark term={FIELD_TERMS[`field-daytype-${f.key}`]!} />}
          </span>
        ))}
        {DAY_TYPES.map((t) => (
          <div key={t} className="contents">
            <span className="text-[12.5px]">{DAY_TYPE_NAMES[t]}</span>
            {DAY_TYPE_FIELDS.map((f) => (
              <SettingNumber
                key={f.key}
                field={{ kind: f.kind, range: RANGES[f.key as keyof typeof RANGES] as readonly [number, number], label: `${DAY_TYPE_NAMES[t]}: ${f.label}` }}
                value={s.dayTypes[t][f.key as 'budgetMin']}
                onCommit={(v) => save({ dayTypes: { [t]: { [f.key]: v } } })}
                className="w-full"
                errorPlacement="below"
                data-testid={`setting-${t}-${f.key}`}
              />
            ))}
          </div>
        ))}
      </div>
      )}
      {warnings.length > 0 && (
        <p className="rounded-lg border border-rose/40 bg-rose-soft px-3 py-2 text-[12.5px]" data-testid="settings-min-warning">
          Minimum regeneracji nie zmieści się przed porą snu w typie: {warnings.map((t) => DAY_TYPE_NAMES[t].toLowerCase()).join(', ')} (przy obecnym planie). Możesz to zapisać – plan pokaże ostrzeżenie.
        </p>
      )}
      <Field label="Tydzień" stack data-testid="field-week" hint="Typ, który dzień tygodnia ma, gdy w kalendarzu nie ustawisz innego.">
        <div className={compact ? 'grid grid-cols-2 gap-x-2 gap-y-1.5' : 'grid grid-cols-4 gap-x-2 gap-y-1.5'}>
          {WEEKDAY_NAMES.map((n, i) => (
            <label key={n} className="flex flex-col gap-0.5 text-[11.5px] text-muted">
              {n}
              <Choice value={s.weekTypes[i]!} options={DAY_TYPES.map((t) => ({ value: t, label: DAY_TYPE_NAMES[t] }))} onChange={(t) => save({ weekTypes: s.weekTypes.map((x, j) => (j === i ? t : x)) })} aria-label={`Typ: ${n}`} data-testid={`setting-week-${i}`} />
            </label>
          ))}
        </div>
      </Field>
    </Section>
  )
}

/** A group of number fields (dated or working at once). */
export function FieldsSection({ group }: { group: FieldGroup }) {
  const { s, save } = useShared()
  const general = useData((x) => x.rd.general)
  const fields = NUMBER_FIELDS.filter((f) => f.group === group && shownField(f))
  // D1130: no word of a function put away.
  const hintOf = (hint: string | undefined) => (hint ? withoutAway(hint, general.features) : undefined)
  return (
    <Section title={FIELD_GROUP_NAMES[group]} tag={fieldGroupWhen(group) === 'now' ? <NowTag /> : undefined} data-testid={`settings-${group}`} rows>
      {fields.map((f) => {
        const value = (f.scope === 'dated' ? f.path.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], s) : general[f.path[0] as keyof typeof general]) as number
        return (
          <Field key={f.key} label={f.label} hint={hintOf(f.hint)} labelWidth={260} data-testid={`field-${f.key}`}>
            <SettingNumber
              field={f}
              value={value}
              onCommit={(v) => (f.scope === 'dated' ? save(f.path.reduceRight<unknown>((inner, k) => ({ [k]: inner }), v) as Record<string, unknown>) : void saveGeneral({ [f.path[0]!]: v }))}
              data-testid={`setting-${f.key}`}
            />
          </Field>
        )
      })}
      {TOGGLE_FIELDS.filter((f) => f.group === group).map((f) => {
        // A switch of the shared settings that work at once (N6: „Podpowiedzi długości z historii”) – rd.json „general”, no date.
        const atOnce = f.scope === 'general'
        const on = (atOnce ? (general as unknown as Record<string, unknown>)[f.path[0]!] : f.path.reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], s)) === true
        const change = (v: boolean) => void (atOnce ? saveGeneral({ [f.path[0]!]: v }) : save(f.path.reduceRight<unknown>((inner, k) => ({ [k]: inner }), v) as Record<string, unknown>))
        return (
          <Field key={f.key} label={f.label} hint={hintOf(f.hint)} labelWidth={260} data-testid={`field-${f.key}`}>
            <Toggle checked={on} onChange={change} label={on ? 'włączone' : 'wyłączone'} data-testid={`setting-${f.key}`} />
          </Field>
        )
      })}
    </Section>
  )
}
