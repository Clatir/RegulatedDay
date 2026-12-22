/**
 * Property tests – „Zaczyna i kończy się sam” (D1083, replacing D1041/D1043; spec „Bloki”, rules `samoczynne.md`): one switch – the block's own
 * „tak / nie”, else its subcategory's, else as before 1.64 (a fixed block both, a session only its end, a flexible one neither); „tak” – start
 * and end, „nie” – neither. In the file the value goes with its mirror `autoEnd` (T6251) and reads back the same; a saved „only the end” is „nie”.
 */
import * as fc from 'fast-check'
import { describe, expect, it } from 'vitest'
import { autoOf, categoryAutoDefaults } from '@shared/engine/blocks'
import { blockJson } from '@shared/data/dayEdits'
import { selfRunOf, type CategoryRules } from '@shared/model/categories'
import { planBlock, planBlockFrom, selfRunFrom, selfRunJson } from '@shared/model/plan'

const RUN = { seed: Number(process.env.FC_SEED ?? 20261221), numRuns: 500 }

const own = fc.constantFrom<boolean | null | undefined>(true, false, null, undefined)
const kind = fc.constantFrom<CategoryRules['kind']>('session', 'lecture', 'remoteClass', 'commute', 'meal', 'routine', 'request', 'regen', 'project', 'other')
const rules = fc.option(fc.record({ kind, autoStart: own }), { nil: undefined }).map((r) => (r ? ({ kind: r.kind, ...(r.autoStart !== undefined ? { autoStart: r.autoStart } : {}) } as Pick<CategoryRules, 'kind' | 'autoStart'>) : undefined))

/** The spec's table (D1083): own value, else the subcategory's, else „domyślnie”. */
function spec(fixed: boolean, ownValue: boolean | null | undefined, r: Pick<CategoryRules, 'kind' | 'autoStart'> | undefined): { start: boolean; end: boolean } {
  if (typeof ownValue === 'boolean') return { start: ownValue, end: ownValue }
  if (typeof r?.autoStart === 'boolean') return { start: r.autoStart, end: r.autoStart }
  if (r?.kind === 'session') return { start: false, end: true }
  return fixed ? { start: true, end: true } : { start: false, end: false }
}

describe('„Zaczyna i kończy się sam” (D1083) – własności', () => {
  it('wartość w mocy = tabela specyfikacji; „tak” i „nie” zawsze razem (start = koniec), tylko domyślna sesji – sam koniec', async () => {
    await fc.assert(
      fc.property(fc.boolean(), own, rules, (fixed, o, r) => {
        const b = { fixed, ...(o !== undefined ? { autoStart: o } : {}) }
        const got = selfRunOf(b, r)
        const want = spec(fixed, o, r)
        expect({ start: got.start, end: got.end }).toEqual(want)
        expect(got.startOff).toBe(got.endOff)
        expect(got.startOff).toBe((typeof o === 'boolean' ? o : r?.autoStart) === false)
        if (got.start !== got.end) {
          // The one place of „only the end”: the default of a session.
          expect(typeof o === 'boolean' || typeof r?.autoStart === 'boolean').toBe(false)
          expect(r?.kind).toBe('session')
          expect(got).toMatchObject({ start: false, end: true })
        }
        expect(autoOf(b, r)).toEqual({ ...want, own: typeof o === 'boolean' })
      }),
      RUN
    )
  })

  it('domyślne podkategorii (Kategorie, okno podkategorii) = wartość bloku tej podkategorii bez własnej', async () => {
    await fc.assert(
      fc.property(fc.boolean(), rules, (fixed, r) => {
        const sessionFixed = fixed || r?.kind === 'session'
        expect(categoryAutoDefaults(r, fixed)).toEqual(spec(sessionFixed, undefined, r))
      }),
      RUN
    )
  })

  it('zapis → odczyt (T6251): wartość z lustrem `autoEnd` wraca ta sama; null czyści – „jak podkategoria”', async () => {
    await fc.assert(
      fc.property(fc.constantFrom<boolean | null>(true, false, null), fc.constantFrom('inne', 'sesja', 'posilek'), fc.boolean(), (v, cat, fixed) => {
        const json = selfRunJson(v)
        expect(json).toEqual({ autoStart: v, autoEnd: v })
        expect(selfRunFrom(JSON.parse(JSON.stringify(json)) as object)).toEqual(typeof v === 'boolean' ? { autoStart: v } : {})
        const b = planBlock({ id: 'a', categoryId: cat, startMin: 600, durationMin: 30, fixed, ...(v != null ? { autoStart: v } : {}) })
        const back = planBlockFrom(JSON.parse(JSON.stringify(blockJson(b))), 'user')!
        expect(back.autoStart).toBe(v ?? undefined)
      }),
      RUN
    )
  })

  it('pliki starszych wersji (1.64–1.68): `autoStart` logiczne wygrywa; zapisane „tylko koniec” (start nie, koniec tak) to „nie”', async () => {
    const field = fc.constantFrom<unknown>(true, false, null, undefined, 'tak', 0)
    await fc.assert(
      fc.property(field, field, (s, e) => {
        const v = { ...(s !== undefined ? { autoStart: s } : {}), ...(e !== undefined ? { autoEnd: e } : {}) }
        const got = selfRunFrom(v)
        if (typeof s === 'boolean') expect(got).toEqual({ autoStart: s })
        if (s === false && e === true) expect(got).toEqual({ autoStart: false })
        if (typeof s !== 'boolean' && e === false) expect(got).toEqual({ autoStart: false })
      }),
      RUN
    )
  })
})
