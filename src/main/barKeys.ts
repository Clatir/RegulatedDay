/**
 * The global shortcuts of the bar's buttons on this computer (D1116, by the pattern of „Do Skrzynki” – `windows/quickWindow.ts`): „Główna akcja”, „Dalej” and
 * „Przedłuż +15”, none at the start, set in the settings of this computer. The app takes the keys, never the bar (D229, D564): a pressed one is a click of the button on
 * view (`WidgetEngine.key`) – no window comes up, no notification. One another program holds is `taken` and tried again now and then; one with the keys of another
 * shortcut of the app („Do Skrzynki” first, then the bar's in their order) is `own` and not registered.
 */
import { globalShortcut } from 'electron'
import type { BarShortcuts } from '@shared/api'
import { BAR_KEY_LABEL } from '@shared/barKeyAct'
import { BAR_KEYS, type BarKey, type KeyOwner, type MachinePrefs } from '@shared/machine'

type Keys = Pick<MachinePrefs, 'quickOn' | 'quickKey' | 'barKeys'>

/** A change of the settings that concerns these shortcuts – the keys of „Do Skrzynki” too (the same combination is one's or the other's). */
export const touchesBarKeys = (patch: unknown): boolean => !!patch && typeof patch === 'object' && ('barKeys' in patch || 'quickKey' in patch || 'quickOn' in patch)

/**
 * Windows repeats a shortcut held down: the first repeat up to a second after the press (the longest delay of its keyboard settings), the next ones up to half a second
 * apart. None of them is a press of its own – a key held a moment too long would end the block and begin the next one.
 */
export const HELD_FIRST_MS = 1_100
export const HELD_NEXT_MS = 550

export interface BarKeysDeps {
  /** A shortcut pressed. */
  press: (key: BarKey) => void
  /** The states changed (the settings say them). */
  changed: (s: BarShortcuts) => void
  log: (msg: string) => void
  /** Electron's global shortcuts (a fake in the tests). */
  shortcuts?: Pick<typeof globalShortcut, 'register' | 'unregister'>
  /** The monotonic clock (ms). */
  mono?: () => number
}

/** Whose the keys of `k` are already: „Do Skrzynki” (while it is on), then the bar's before it. */
const keyBefore = (p: Keys, k: BarKey, key: string): KeyOwner | null => (p.quickOn && p.quickKey === key ? 'quick' : (BAR_KEYS.slice(0, BAR_KEYS.indexOf(k)).find((x) => p.barKeys[x] === key) ?? null))

/** None set – before the first settings, and after the quit. */
export const NO_BAR_KEYS: BarShortcuts = { main: { key: null, state: 'off' }, next: { key: null, state: 'off' }, extend: { key: null, state: 'off' } }

export class BarKeys {
  private states: BarShortcuts = NO_BAR_KEYS
  private keys: Keys | null = null
  /** The last press taken and the last call of each shortcut (mono) – a held key (`HELD_FIRST_MS`). */
  private readonly pressed = new Map<BarKey, { taken: number; last: number }>()
  private lastError: string | null = null
  private stopped = false

  constructor(private readonly d: BarKeysDeps) {}

  private get shortcuts(): Pick<typeof globalShortcut, 'register' | 'unregister'> {
    return this.d.shortcuts ?? globalShortcut
  }

  /** The shortcuts now, for the settings. */
  get now(): BarShortcuts {
    return this.states
  }

  /**
   * This computer's settings: what changed is given back to Windows first, then `between` („Do Skrzynki” takes its own keys – maybe one a button of the bar had, or
   * leaves one it wants), then the rest is registered – one Windows refused before too.
   */
  apply(p: Keys, between: () => void = () => undefined): void {
    if (this.stopped) return between()
    this.keys = p
    const next: BarShortcuts = { ...this.states }
    for (const k of BAR_KEYS) {
      const was = this.states[k]
      const key = p.barKeys[k]
      const by = key ? keyBefore(p, k, key) : null
      if (was.key === key && !by && was.state !== 'own') continue
      if (was.state === 'on') this.shortcuts.unregister(was.key!)
      // „taken” until Windows gives it below.
      next[k] = { key, state: !key ? 'off' : by ? 'own' : 'taken', ...(by ? { by } : {}) }
    }
    between()
    for (const k of BAR_KEYS) if (next[k].state === 'taken' && this.register(k, next[k].key!)) next[k] = { key: next[k].key, state: 'on' }
    this.told(next)
  }

  /** The ones Windows refused, registered again – the other program may have let them go. */
  retry(): BarShortcuts {
    if (this.keys && BAR_KEYS.some((k) => this.states[k].state === 'taken')) this.apply(this.keys)
    return this.states
  }

  private register(k: BarKey, key: string): boolean {
    try {
      return this.shortcuts.register(key, () => this.onPress(k))
    } catch (e) {
      // Said once, not at every retry.
      const error = `skrót ${key}: ${e instanceof Error ? e.message : String(e)}`
      if (error !== this.lastError) this.d.log(error)
      this.lastError = error
      return false
    }
  }

  private onPress(k: BarKey): void {
    const at = (this.d.mono ?? (() => performance.now()))()
    const was = this.pressed.get(k)
    const held = !!was && (at - was.taken < HELD_FIRST_MS || at - was.last < HELD_NEXT_MS)
    this.pressed.set(k, { taken: held ? was.taken : at, last: at })
    if (!held) this.d.press(k)
  }

  /** Said once per change: a retry that finds it still taken writes no line and tells no window. */
  private told(next: BarShortcuts): void {
    const same = (k: BarKey) => next[k].key === this.states[k].key && next[k].state === this.states[k].state && next[k].by === this.states[k].by
    const changed = BAR_KEYS.filter((k) => !same(k))
    this.states = next
    if (!changed.length) return
    for (const k of changed) {
      const { key, state } = next[k]
      this.d.log(`skrót paska „${BAR_KEY_LABEL[k]}”${state === 'on' ? `: ${key}` : state === 'taken' ? ` ${key} zajęty przez inny program` : state === 'own' ? ` ${key} to już inny skrót aplikacji` : ' bez klawiszy'}`)
    }
    this.d.changed(next)
  }

  /** Given back to Windows (the quit); nothing is registered again. */
  stop(): void {
    this.stopped = true
    for (const k of BAR_KEYS) if (this.states[k].state === 'on') this.shortcuts.unregister(this.states[k].key!)
    this.states = NO_BAR_KEYS
  }
}
