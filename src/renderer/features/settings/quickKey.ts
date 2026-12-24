/**
 * The field „Skrót szybkiego zapisu” of this computer's settings (D385, D402) without a DOM: a typed shortcut is validated
 * by `quickKeyFrom` before it is sent (the main process would only fall back to the default in silence), and the note under
 * the field says whether the shortcut works, is switched off, or is held by another program.
 */
import type { BarShortcuts, QuickShortcut } from '@shared/api'
import { BAR_KEY_LABEL } from '@shared/barKeyAct'
import type { Parsed } from '@shared/format'
import { keyOwner, quickKeyFrom, writesPolish, type BarKey, type KeyOwner, type MachinePrefs } from '@shared/machine'
import { QUICK_NAME } from '@shared/quickName'
import { SHORTCUTS } from '../../lib/shortcuts'

export const QUICK_KEY_HELP = 'Ctrl lub Alt (może być z Win albo Shift) i jeden klawisz – litera, cyfra, F1–F24 albo spacja, np. Win+Alt+N. Ctrl+Alt z literą, która pisze polski znak (to AltGr), nie da się ustawić. Windows może odmówić skrótu, który trzyma już inny program.'

/** A typed shortcut as it is saved (modifiers in order, the key upper case), or why it is refused. Polish „Spacja” is a Space. */
export function parseQuickKey(text: string): Parsed<string> {
  const key = quickKeyFrom(text.replace(/\bspacja\b/gi, 'Space').replace(/\bstrg\b/gi, 'Ctrl').replace(/\bwin(dows)?\b/gi, 'Super'))
  return key ? { ok: true, value: key } : { ok: false, message: 'Skrót musi mieć Ctrl lub Alt (może też Win albo Shift) i jeden klawisz: literę, cyfrę, F1–F24 albo spację – np. Win+Alt+N.' }
}

/** The shortcut as the field shows it (the Windows key as „Win”, Space as „Spacja”). */
export const quickKeyShown = (key: string): string => key.replace(/\bSuper\b/g, 'Win').replace(/\+Space$/, '+Spacja').replace(/^Space$/, 'Spacja')

/** What the settings say of the shortcut now: the note and whether it is a warning (held by another program). */
export function quickKeyNote(s: QuickShortcut | null, saved: string | null): { text: string; warn: boolean } {
  if (saved == null || s?.state === 'off') return { text: 'Wyłączony na tym komputerze – „+ Do Skrzynki” zostaje na pasku.', warn: false }
  if (s?.state === 'taken') return { text: 'Skrót zajęty przez inny program – wybierz inny albo zwolnij go w tamtym programie.', warn: true }
  return { text: 'Otwiera małe okienko „Do Skrzynki” na wierzchu – tylko wtedy, gdy go naciśniesz.', warn: false }
}

/** The name of one of the app's own global shortcuts, as its field names it (D1116). */
const OWNER_NAME = (o: KeyOwner): string => (o === 'quick' ? `„${QUICK_NAME}”` : `„${BAR_KEY_LABEL[o]}”`)

/** A shortcut of the app's windows (the list under F1): as a global one it would never reach them again. */
const windowKey = (key: string): boolean => /^Ctrl\+[1-9]$/.test(key) || SHORTCUTS.some(([keys]) => keys.split(' / ').includes(key))

/**
 * Why a shortcut that is well typed cannot be this one (D1116), null – it can: Ctrl+Alt with a letter that writes a Polish character, the keys of another global
 * shortcut of the app, the keys of a shortcut of its windows. One rule for „Do Skrzynki” and the buttons of the bar; `self` – the shortcut being set.
 */
export function ownKeyRefusal(key: string, self: KeyOwner, p: Pick<MachinePrefs, 'quickOn' | 'quickKey' | 'barKeys'>): string | null {
  if (writesPolish(key)) return 'Ctrl+Alt z tą literą to AltGr – pisze polski znak i zniknąłby on ze wszystkich programów. Dodaj Win albo wybierz inny klawisz.'
  const owner = keyOwner(p, key, self)
  if (owner) return `Ten skrót ma już ${OWNER_NAME(owner)} – wybierz inny.`
  return windowKey(key) ? 'Ten skrót działa już w oknie aplikacji (lista pod F1) – wybierz inny.' : null
}

/** A typed shortcut of a button of the bar (D1116): an empty field – none (null). */
export function parseBarKey(text: string): Parsed<string | null> {
  return text.trim() ? parseQuickKey(text) : { ok: true, value: null }
}

/** What the settings say under a shortcut of the bar (D1116): only why a set one does not work. */
export function barKeyNote(s: BarShortcuts[BarKey] | undefined): string | null {
  if (s?.state === 'taken') return 'Skrót zajęty przez inny program – wybierz inny albo zwolnij go w tamtym programie.'
  return s?.state === 'own' && s.by ? `Nie działa: ten skrót ma już ${OWNER_NAME(s.by)} – wybierz inny.` : null
}

export const BAR_KEYS_HELP =
  'Klikają przyciski paska z każdego programu, także gdy pasek jest zasłonięty. Puste pole – bez skrótu. „Główna akcja” to „Skończyłem” trwającego bloku, bez niego „Start” albo „Wznów”; w prośbie „Koniec”, po pracy „Rytuał”. Koszt potwierdza ten sam skrót jeszcze raz. „Cofnij” stoi potem na pasku, a gdy go nie widać – w panelu ikony; co się stało, mówi też dymek ikony.'
