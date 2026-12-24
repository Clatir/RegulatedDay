/**
 * A setting changed from Ctrl K (D1124): „bufor 10” or „wyłącz dźwięk” and Enter. Which settings can be changed so – the switches and the single
 * numbers, never a list nor a table (the day types, the week, the look's choices) – what the typed words mean, and the rows the palette shows
 * for them. Pure: the values come in, the writes are `quickApply.ts`. A row of a change is an action of its own (`kind: 'action'`) – Enter on
 * the setting itself still opens it. A value out of the field's range, or one the setting has, gives a row that only leads to the field.
 */
import { FEATURES, FEATURE_INFO, type FeatureId } from '@shared/model/features'
import { NUMBER_FIELDS, TOGGLE_FIELDS, parseField, settingValueText, shownField, type NumberField } from '@shared/model/fields'
import { MODULES, MODULE_NAMES, type GeneralSettings, type ModuleId } from '@shared/model/rd'
import type { RulesSettings } from '@shared/model/settings'
import type { MachinePrefs } from '@shared/machine'
import { fold, matchesQuery, queryWords, type SearchRecord } from '@shared/search'
import { barChosen } from '@shared/widget'
import { STATIONARY } from '../../lib/sameWords'
import { barSwitchOf } from './BarSwitch'
import { SETTING_FIELDS } from './settingsIndex'

/** Where a setting lives – and so from when it works and how it is written. */
export type QuickWrite =
  | { kind: 'dated'; path: readonly string[] }
  | { kind: 'general'; key: string }
  | { kind: 'module'; module: ModuleId }
  | { kind: 'feature'; feature: FeatureId }
  | { kind: 'pref'; patch: (on: boolean, prefs: MachinePrefs) => Partial<MachinePrefs> }
  | { kind: 'autostart' }
  | { kind: 'nightInstall' }

export interface QuickSetting {
  /** Its own key. */
  key: string
  /** The test id of its row on the settings' page (where the row of no change leads). */
  field: string
  title: string
  /** Words only searched. */
  keys?: string
  /** A number; without it a switch. */
  number?: NumberField
  write: QuickWrite
  /** A switch's two states, and the words of the change to each (default „włączone” / „wyłączone”, „Włącz „X”” / „Wyłącz „X””). */
  states?: readonly [on: string, off: string]
  say?: readonly [on: string, off: string]
  /** Words that switch it on / off besides „włącz” / „wyłącz” (`only` – instead of them: „wyłącz” of a thing hidden says neither state). */
  words?: { on: readonly string[]; off: readonly string[]; only?: true }
}

const datedOrGeneral = (scope: 'dated' | 'general' | undefined, path: readonly string[]): QuickWrite => (scope === 'general' ? { kind: 'general', key: path[0]! } : { kind: 'dated', path })

const pref = (key: string, field: string, title: string, patch: (on: boolean, prefs: MachinePrefs) => Partial<MachinePrefs>, extra: Partial<QuickSetting> = {}): QuickSetting => ({
  key: `pref.${key}`,
  field,
  title,
  write: { kind: 'pref', patch },
  ...extra
})

const simple = (key: 'barBackWithMain' | 'barPulse' | 'sessionMode' | 'classMode' | 'sound' | 'animations' | 'energyLanes' | 'stationaryClasses' | 'quickOn' | 'hideFromCapture') => (on: boolean) => ({ [key]: on })

const notice = (kind: keyof MachinePrefs['notices'], title: string): QuickSetting =>
  pref(`notices.${kind}`, 'field-notices', `Powiadomienia: ${title}`, (on, prefs) => ({ notices: { ...prefs.notices, [kind]: on } }))

/** „Pasek pulpitu”: its state is also its „×” (`barChosen`), so its words and its „Cofnij” are its own. */
export const BAR_KEY = 'pref.desktopBar'

/** The switches of this computer (all work at once). */
const PREFS: readonly QuickSetting[] = [
  // „Pokaż pasek” is the app's own word for it (`SHOW_BAR_TEXT`).
  pref('desktopBar', 'field-bar', 'Pasek pulpitu', (on) => ({ desktopBar: on }), { keys: 'widget', states: ['włączony', 'wyłączony'], words: { on: ['pokaż'], off: ['ukryj'] } }),
  pref('barBackWithMain', 'field-bar-back', 'Pasek wraca z oknem głównym', simple('barBackWithMain')),
  pref('barPulse', 'field-bar-pulse', 'Pulsowanie paska', simple('barPulse')),
  pref('sessionMode', 'field-modes', 'Tryb sesji', simple('sessionMode'), { keys: 'zwarty przygaszony' }),
  pref('classMode', 'field-modes', 'Tryb zajęć', simple('classMode'), { keys: 'zwarty przygaszony' }),
  notice('start5', '5 min przed sesją, zajęciami i dojazdem'),
  notice('hardEnd', 'twardy koniec projektów'),
  notice('reserve', 'energia na poziomie rezerwy'),
  notice('reminders', 'przypomnienia: plan poranny i rytuał'),
  pref('sound', 'field-sound', 'Dźwięk', simple('sound')),
  pref('quickOn', 'field-quick-key', 'Skrót „Do Skrzynki”', simple('quickOn'), { keys: 'klawisz' }),
  pref('hideFromCapture', 'field-hide-capture', 'Na nagraniach ekranu', simple('hideFromCapture'), {
    keys: 'udostępnianie',
    states: ['ukryte', 'widoczne'],
    say: ['Ukryj na nagraniach ekranu', 'Pokazuj na nagraniach ekranu'],
    words: { on: ['ukryj', 'ukryte'], off: ['pokaż', 'pokazuj', 'widoczne'], only: true }
  }),
  pref('animations', 'field-animations', 'Animacje', simple('animations')),
  pref('energyLanes', 'field-energy-lanes', 'Pasy energii przy osi', simple('energyLanes')),
  pref('stationaryClasses', 'field-stationary', STATIONARY.label, simple('stationaryClasses'), {
    states: [STATIONARY.yes, STATIONARY.no],
    say: [`${STATIONARY.label}: ${STATIONARY.yes}`, `${STATIONARY.label}: ${STATIONARY.no}`]
  })
]

/** What this computer and the data folder allow now. */
export interface QuickScope {
  /** The data folder is open: the shared settings can be written. */
  dataOpen: boolean
  /** This identity may have a Run entry („Uruchamiaj z Windows”). */
  autostart: boolean
  /** The state of „Instalacja w nocy” is known. */
  nightInstall: boolean
}

/** Every setting that can be changed from Ctrl K, in the order of the settings' page. */
export function quickSettings(scope: QuickScope): QuickSetting[] {
  const shared: QuickSetting[] = !scope.dataOpen
    ? []
    : [
        ...MODULES.map((m): QuickSetting => ({ key: `module.${m}`, field: `field-module-${m}`, title: MODULE_NAMES[m], keys: m === 'water' ? 'moduł woda' : 'moduł', write: { kind: 'module', module: m }, say: [`Włącz moduł „${MODULE_NAMES[m]}”`, `Wyłącz moduł „${MODULE_NAMES[m]}”`] })),
        // D1130: a function of „Czego nie używasz?” – „ukryj macierz” says the same as „wyłącz macierz”.
        ...FEATURES.map((id): QuickSetting => ({ key: `feature.${id}`, field: `field-feature-${id}`, title: FEATURE_INFO[id].name, write: { kind: 'feature', feature: id }, words: { on: ['pokaż'], off: ['ukryj'] } })),
        ...NUMBER_FIELDS.filter((f) => f.group !== 'dayTypes' && shownField(f)).map((f): QuickSetting => ({ key: f.key, field: `field-${f.key}`, title: f.label, number: f, write: datedOrGeneral(f.scope, f.path) })),
        ...TOGGLE_FIELDS.map((f): QuickSetting => ({ key: f.key, field: `field-${f.key}`, title: f.label, write: datedOrGeneral(f.scope, f.path) }))
      ]
  const machine: QuickSetting[] = [
    ...PREFS,
    ...(scope.autostart ? [{ key: 'autostart', field: 'field-autostart', title: 'Uruchamiaj z Windows', keys: 'autostart', write: { kind: 'autostart' } } as const] : []),
    ...(scope.nightInstall
      ? [{ key: 'nightInstall', field: 'field-night-install', title: 'Instalacja w nocy', keys: 'aktualizacja', write: { kind: 'nightInstall' }, states: ['włączona', 'wyłączona'] } as const]
      : [])
  ]
  const at = new Map(SETTING_FIELDS.map((f, i) => [f.id, i]))
  // Page order: the listed fields and the generated ones are two runs of the index – each keeps its own.
  return [...shared, ...machine].sort((a, b) => (at.get(a.field) ?? 0) - (at.get(b.field) ?? 0))
}

/** The values the settings have: `today` – now, `tomorrow` – with what is planned from tomorrow (the dated ones are changed from then). */
export interface QuickValues {
  today: RulesSettings
  tomorrow: RulesSettings
  general: GeneralSettings
  prefs: MachinePrefs
  barClosed: boolean
  autostart: boolean
  nightInstall: boolean
}

export type QuickValue = number | boolean

export const atPath = (root: unknown, path: readonly string[]): QuickValue => path.reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k], root) as QuickValue

export function quickValue(s: QuickSetting, v: QuickValues, day: 'today' | 'tomorrow' = 'today'): QuickValue {
  const w = s.write
  switch (w.kind) {
    case 'dated':
      return atPath(v[day], w.path)
    case 'general':
      return atPath(v.general, [w.key])
    case 'module':
      return v.general.modules[w.module]
    case 'feature':
      return v.general.features[w.feature]
    case 'pref': {
      // The bar hidden by its „×” is not on the screen: switching it on brings it back (as its switch of the settings).
      if (s.key === BAR_KEY) return barChosen(v.prefs.desktopBar, v.barClosed)
      const [name] = Object.keys(w.patch(true, v.prefs)) as Array<keyof MachinePrefs>
      if (name === 'notices') return v.prefs.notices[s.key.slice('pref.notices.'.length) as keyof MachinePrefs['notices']]
      return v.prefs[name!] as boolean
    }
    case 'autostart':
      return v.autostart
    case 'nightInstall':
      return v.nightInstall
  }
}

/** A value as the settings show it („10 min”, „20 %”, „włączone”). */
export function quickValueText(s: QuickSetting, value: QuickValue): string {
  if (s.number) return settingValueText(s.number, value as number)
  const [on, off] = s.states ?? ['włączone', 'wyłączone']
  return value ? on : off
}

/** The state the setting has now, in the words of its field: the bar hidden by its „×” is „schowany”, not „wyłączony” (`barSwitchOf`). */
const nowText = (s: QuickSetting, v: QuickValues): string => (s.key === BAR_KEY ? barSwitchOf(v.prefs.desktopBar, v.barClosed).label : quickValueText(s, quickValue(s, v)))

/** What the words of Ctrl K ask for: the name of a setting and a value of a number or the state of a switch. */
export type QuickQuery = { name: string; value: string } | { name: string; word: string }

/** A number at the end of the words: „10”, „10 min”, „1:30”, „1h30”, „2 h”, „20 %”, „3 dni”. */
const VALUE = /^(.*?\S)\s+(\d{1,4}(?::\d{2})?(?:\s*(?:h(?:\s*\d{1,2}(?:\s*(?:min|m))?)?|min|m|%|dni|dzień|dzien))?)$/i

const SWITCH_WORDS = { on: ['włącz', 'włączone', 'włączona', 'włączony', 'on'], off: ['wyłącz', 'wyłączone', 'wyłączona', 'wyłączony', 'off'] }
const EXTRA_WORDS = ['ukryj', 'ukryte', 'pokaż', 'pokazuj', 'widoczne']
const plain = (text: string) => fold(text).text

/** The typed words read as a change; null – only a search (no value and no „włącz” / „wyłącz”). */
export function quickQueries(query: string): QuickQuery[] {
  const text = query.trim().replace(/\s+/g, ' ')
  const out: QuickQuery[] = []
  const number = VALUE.exec(text)
  if (number) out.push({ name: number[1]!, value: number[2]! })
  const words = text.split(' ')
  const known = [...SWITCH_WORDS.on, ...SWITCH_WORDS.off, ...EXTRA_WORDS].map(plain)
  if (words.length > 1) {
    // The switch's word first („włącz dźwięk”) or last („dźwięk wyłącz”).
    if (known.includes(plain(words[0]!))) out.push({ name: words.slice(1).join(' '), word: plain(words[0]!) })
    else if (known.includes(plain(words.at(-1)!))) out.push({ name: words.slice(0, -1).join(' '), word: plain(words.at(-1)!) })
  }
  return out
}

/** The state a word asks of this switch; null – the word is not its. */
function stateOf(s: QuickSetting, word: string): boolean | null {
  const common = s.words?.only ? { on: [], off: [] } : SWITCH_WORDS
  if ([...common.on, ...(s.words?.on ?? [])].map(plain).includes(word)) return true
  if ([...common.off, ...(s.words?.off ?? [])].map(plain).includes(word)) return false
  return null
}

/** The number typed for this field: null – its unit is another field's kind („10 min” is no percent); else parsed within the field's range. */
function numberOf(f: NumberField, text: string) {
  let t = text
  if (f.kind === 'integer') {
    const unit = /\s*(%|dni|dzień|dzien)$/i.exec(t)
    if (unit) {
      if (!f.unit || (unit[1] === '%') !== (f.unit === '%')) return null
      t = t.slice(0, unit.index)
    }
    if (!/^\d+$/.test(t)) return null
  } else if (/(%|dni|dzień|dzien)$/i.test(t)) return null
  return parseField(f, t)
}

export interface QuickMatch {
  setting: QuickSetting
  /** The value asked for, or why the field refuses it. */
  value: { ok: true; value: QuickValue } | { ok: false; message: string }
}

/** A name shorter than this names too many settings to change one by it. */
const NAME_MIN = 3

/** The settings the words ask to change: by their names – the titles first, the words only searched when no title answers. */
export function quickMatches(query: string, settings: readonly QuickSetting[]): QuickMatch[] {
  for (const q of quickQueries(query)) {
    const words = queryWords(q.name)
    if (words.join('').length < NAME_MIN) continue
    const able = settings.flatMap((setting): QuickMatch[] => {
      if ('value' in q) {
        const parsed = setting.number ? numberOf(setting.number, q.value) : null
        return parsed ? [{ setting, value: parsed }] : []
      }
      const on = setting.number ? null : stateOf(setting, q.word)
      return on == null ? [] : [{ setting, value: { ok: true, value: on } }]
    })
    const titled = able.filter((m) => matchesQuery(words, { title: m.setting.title }))
    const hits = titled.length ? titled : able.filter((m) => matchesQuery(words, { title: m.setting.title, keys: m.setting.keys }))
    if (hits.length) return hits
  }
  return []
}

/** One row of the palette for a match: the change (`change` – the setting and its new value) or only the way to the field. */
export interface QuickRow {
  record: SearchRecord
  change?: { setting: QuickSetting; value: QuickValue }
}

/** The ids of the rows of a change start so (kind `action`, beside the actions on a block, D1081). */
const CHANGE_ID = 'set:'

export function quickRows(matches: readonly QuickMatch[], values: QuickValues): QuickRow[] {
  return matches.map(({ setting: s, value }): QuickRow => {
    const lead = (title: string, hint: string): QuickRow => ({ record: { kind: 'setting', id: s.field, title, hint } })
    if (!value.ok) return lead(`„${s.title}” – ${value.message.replace(/\.$/, '')}`, 'w ustawieniach')
    const dated = s.write.kind === 'dated'
    const now = quickValue(s, values)
    const next = dated ? quickValue(s, values, 'tomorrow') : now
    if (next === value.value) return lead(`„${s.title}” – ${next === now ? `już ${nowText(s, values)}` : `od jutra już ${quickValueText(s, next)}`}`, 'w ustawieniach')
    const title = s.number ? `Ustaw „${s.title}”: ${quickValueText(s, value.value)}` : (s.say?.[value.value ? 0 : 1] ?? `${value.value ? 'Włącz' : 'Wyłącz'} „${s.title}”`)
    const hint = `${dated ? 'od jutra' : 'od razu'} · teraz ${nowText(s, values)}`
    return { record: { kind: 'action', id: `${CHANGE_ID}${s.key}`, title, hint }, change: { setting: s, value: value.value } }
  })
}
