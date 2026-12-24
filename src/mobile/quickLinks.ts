/**
 * D1128: the links „add to Skrzynka” (`shared/quickLink.ts`) on their way into the folder. A link is written to the phone's values the moment it
 * comes – before the folder is open (a cold start, the connecting screens) or a save fails – and goes from there only once saved. The same
 * link handed over again at once (the system's second delivery) is one, while what it made still stands. Each carries the id of its sprawa,
 * so a save cut off before the link left the list is not made twice, and the moment it came – its words of dates are of that moment.
 */
import type { QuickAddResult } from '@shared/api'
import { newId } from '@shared/model/ids'
import { quickLinkFrom } from '@shared/quickLink'
import { QUICK_NOTHING_TEXT } from '@shared/quickSaid'
import type { KeyValue } from './host/host'
import { createHash } from './node/crypto'

const KEY = 'rd.phone.links'
/** The same link within it is the system's repeat; later it is the same words said again – added. */
export const LINK_TWICE_MS = 10_000
/** Links waiting at most (the oldest go) – nothing can fill the phone's values. */
export const LINKS_WAITING_MAX = 20

export interface WaitingLink {
  /** The id its sprawa gets. */
  id: string
  text: string
  cut: boolean
  /** When it came (ms): „@jutro” of a link that waited over the night is still the day after it was said. */
  at: number
}

interface Box {
  waiting: WaitingLink[]
  /** The latest link: its hash (never its words – they stay in the folder alone), when it came, its sprawa's id (null – it had no text). */
  last: { hash: string; at: number; id: string | null } | null
}

export interface QuickLinksDeps {
  kv: KeyValue
  /** The link can be saved now (the folder open, the app in front). */
  ready(link: WaitingLink): boolean
  save(link: WaitingLink): Promise<QuickAddResult>
  /** The save's outcome said: `result` null – not saved, it waits for another try. */
  saved(link: WaitingLink, result: QuickAddResult | null): void
  /** The sprawa a link made is still there (not taken back meanwhile) – also when it cannot be told now. */
  stands(id: string): Promise<boolean>
  /** A link with nothing to add; `link` – one that was on the list (words of dates alone). */
  empty(link?: WaitingLink): void
}

export interface QuickLinks {
  /** An address the system handed over – any other than the app's link is none of its business. */
  receive(url: string): Promise<void>
  /** The folder may be open now: the waiting links saved, in the order they came. */
  flush(): Promise<void>
  /** How many wait (as known in memory). */
  waiting(): number
  /** Signed out: nothing of the links stays on the phone. */
  clear(): Promise<void>
}

const linkOf = (v: unknown): v is WaitingLink => {
  const l = v as Partial<WaitingLink> | null
  return !!l && typeof l.id === 'string' && typeof l.text === 'string' && typeof l.at === 'number'
}
const hashOf = (url: string): string => createHash('sha1').update(url).digest('hex')

export function quickLinks(d: QuickLinksDeps): QuickLinks {
  let box: Box | null = null
  // One thing at a time: a link never read and written over by another.
  let turn: Promise<void> = Promise.resolve()
  const next = (step: () => Promise<void>): Promise<void> => (turn = turn.then(step).catch((e: unknown) => console.warn('link „Do Skrzynki”', e)))

  const read = async (): Promise<Box> => {
    if (box) return box
    let waiting: WaitingLink[] = []
    let last: Box['last'] = null
    try {
      const kept = JSON.parse((await d.kv.get(KEY)) ?? 'null') as Partial<Box> | null
      waiting = Array.isArray(kept?.waiting) ? kept.waiting.filter(linkOf) : []
      last = kept?.last && typeof kept.last.hash === 'string' && typeof kept.last.at === 'number' ? kept.last : null
    } catch (e) {
      console.warn('czekające linki nieczytelne', e)
    }
    return (box = { waiting, last })
  }
  const keep = async (b: Box): Promise<void> => {
    await d.kv.set(KEY, JSON.stringify(b)).catch((e: unknown) => console.warn('czekający link nie zapisał się w pamięci telefonu', e))
  }

  const drain = async (): Promise<void> => {
    const b = await read()
    while (b.waiting.length && d.ready(b.waiting[0]!)) {
      const link = b.waiting[0]!
      let result: QuickAddResult | null = null
      try {
        result = await d.save(link)
      } catch (e) {
        console.warn('link „Do Skrzynki” nie zapisał się', e)
      }
      // Words alone („@jutro”) leave no title: nothing a later try would add.
      const nothing = !!result && !result.ok && result.error === QUICK_NOTHING_TEXT
      if (!nothing && !result?.ok) return d.saved(link, null)
      b.waiting.shift()
      await keep(b)
      if (nothing) d.empty(link)
      else d.saved(link, result)
    }
  }

  /** What the latest link made is there or on its way – the same link again is only the system's repeat. */
  const lastStands = async (b: Box, id: string | null): Promise<boolean> => id == null || b.waiting.some((l) => l.id === id) || (await d.stands(id))

  return {
    receive: (url) =>
      next(async () => {
        const link = quickLinkFrom(url)
        if (!link) return
        const at = Date.now()
        const b = await read()
        const hash = hashOf(url)
        if (b.last && b.last.hash === hash && Math.abs(at - b.last.at) < LINK_TWICE_MS && (await lastStands(b, b.last.id))) return
        const id = link.text ? newId() : null
        b.last = { hash, at, id }
        if (id) b.waiting = [...b.waiting, { id, ...link, at }].slice(-LINKS_WAITING_MAX)
        await keep(b)
        if (!link.text) return d.empty()
        await drain()
      }),
    flush: () => next(drain),
    waiting: () => box?.waiting.length ?? 0,
    clear: () =>
      next(async () => {
        box = { waiting: [], last: null }
        await d.kv.remove(KEY)
      })
  }
}
