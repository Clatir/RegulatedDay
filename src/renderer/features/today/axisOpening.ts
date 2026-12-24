/**
 * The axis of „Dziś” put at its hour when the page opens (D563, P6): today's „teraz” a third of the way down, another day from an hour before
 * its wake – never past the top of a card that asks you something (the morning plan not approved, a late wake, unclosed days, the ritual:
 * \`data-prompt-card\`). Put again at each day chosen, not when the logical day turns over under an open page (\`placed\` – the day it was put for,
 * kept above the view that is mounted anew with each day). Followed while the content over the axis changes (a strip of events, a card that comes
 * late) until you act. A card brought into view (the ritual, the check-in – \`showCard\`) ends it and is followed in its stead: kept at the top while the
 * content still changes (a view mounted anew from another screen reads late – the morning plan and the ritual grow after the scroll), until you act.
 */
import { useCallback, useLayoutEffect, useRef, type MutableRefObject, type RefObject } from 'react'
import { contentTop, followAxis, scrollAxis } from '../../lib/axisScroll'
import { stickyHeadPx } from '../../lib/stickyHead'
import { usePpm } from '../../store/density'

/**
 * The day the axis was put for (the chosen date, null – today) and where the page stood when its view was last taken down; undefined – not put
 * yet, or taken down before you acted (the next view puts it anew).
 */
export type PlacedDay = MutableRefObject<{ chosen: string | null; top: number } | undefined>

/**
 * What `useAxisOpening` returns: with a card – the axis' following ended, the card's top at the top of the view and kept there while the content changes
 * (SNT6.3: the browser's scroll anchoring, back once the axis' following ends, kept a strip under the card in place and pushed the card over the view);
 * without – the following ended, nothing scrolled. `part` – a selector in the card: that part's top once it is there (read later than the card), the
 * card's until then (D1096: the ritual's sprawy).
 */
export type ShowCard = (card?: HTMLElement | null, part?: string) => void

/** Puts the axis in `box` for `chosen`; returns what brings a card into view in its stead (`ShowCard`). */
export function useAxisOpening(box: RefObject<HTMLElement | null>, chosen: string | null, placed: PlacedDay): ShowCard {
  const following = useRef<(() => boolean) | null>(null)
  // The following of a card brought into view – ended with the next card, another day chosen, or the view taken down.
  const card = useRef<(() => boolean) | null>(null)
  // The hour's height of this window's axis (D898: the phone's „Gęsta” – 44 px); read when the axis is put, never a reason to put it again.
  const scale = usePpm()
  const ppm = useRef(scale)
  ppm.current = scale
  useLayoutEffect(() => {
    const el = box.current
    const content = el?.firstElementChild
    if (!el || !(content instanceof HTMLElement)) return
    const was = placed.current
    if (was && was.chosen === chosen) {
      // The same day's view mounted anew after you had acted (the logical day turned over, the folder was away and back): not an opening –
      // the page stands where it stood.
      el.scrollTop = was.top
      return () => {
        placed.current = { chosen, top: el.scrollTop }
      }
    }
    placed.current = { chosen, top: 0 }
    const apply = () => {
      const axis = el.querySelector<HTMLElement>('[data-testid="timeline-axis"]')
      if (!axis) return
      const at = (id: string) => {
        const line = el.querySelector<HTMLElement>(`[data-testid="marker-${id}"]`)
        return line ? contentTop(line, el) : null
      }
      const card = el.querySelector<HTMLElement>('[data-prompt-card]')
      // T5850: the sticky bands B+ of a computer cover the top of the view – „teraz” a third of the way down the part under them, the hour before the wake right under them.
      scrollAxis(el, { axisTop: contentTop(axis, el), nowY: at('teraz'), wakeY: at('pobudka'), hourPx: 60 * ppm.current, maxTop: card ? contentTop(card, el) : null, reserved: stickyHeadPx(el) })
    }
    apply()
    const stop = followAxis(el, content, apply)
    following.current = stop
    return () => {
      // Taken down before you acted (also the effect run twice in development): the next view opens the axis anew; else it remembers the page.
      placed.current = stop() ? undefined : { chosen, top: el.scrollTop }
      if (following.current === stop) following.current = null
    }
  }, [box, chosen, placed])
  useLayoutEffect(
    () => () => {
      card.current?.()
      card.current = null
    },
    [chosen]
  )
  return useCallback(
    (target?: HTMLElement | null, part?: string) => {
      following.current?.()
      card.current?.()
      card.current = null
      if (!target) return
      const put = () => ((part ? target.querySelector(part) : null) ?? target).scrollIntoView({ block: 'start' })
      put()
      const el = box.current
      const content = el?.firstElementChild
      if (el && content instanceof HTMLElement) card.current = followAxis(el, content, put)
    },
    [box]
  )
}
