/**
 * D1083 – one switch „Zaczyna i kończy się sam”, written with its mirror (T6251): every file and event that holds a block's own value or a
 * subcategory's gets `autoStart` and `autoEnd` with the same value – a version of 1.64–1.68 reads both, so it sees „tak” / „nie” as this one does;
 * null clears a legacy `autoEnd` too. A file left without a change of the switch keeps what it had (read by `selfRunFrom`, T6250).
 */
import { describe, expect, it } from 'vitest'
import { blockJson } from '@shared/data/dayEdits'
import { templateJson } from '@shared/model/defaults'
import { planBlock, planBlockFrom, selfRunFrom, selfRunJson, sessionBlockFields, templateFrom } from '@shared/model/plan'
import { seriesFrom, seriesJson, type SeriesBlock } from '@shared/model/series'
import { newSeries } from '@shared/engine/series'

const block = (o: Partial<Parameters<typeof planBlock>[0]> = {}) => planBlock({ id: 'b', categoryId: 'inne', startMin: 600, durationMin: 30, ...o })

describe('T6251 – lustro `autoEnd` przy zapisie', () => {
  it('selfRunJson: ta sama wartość w obu polach; null czyści oba; brak – nic', () => {
    expect(selfRunJson(true)).toEqual({ autoStart: true, autoEnd: true })
    expect(selfRunJson(false)).toEqual({ autoStart: false, autoEnd: false })
    expect(selfRunJson(null)).toEqual({ autoStart: null, autoEnd: null })
    expect(selfRunJson(undefined)).toEqual({})
  })

  it('plik dnia (blockJson): nowy blok z wartością – oba pola; bez wartości – żadne', () => {
    expect(blockJson(block({ autoStart: true }))).toMatchObject({ autoStart: true, autoEnd: true })
    expect(blockJson(block({ autoStart: false }))).toMatchObject({ autoStart: false, autoEnd: false })
    const none = blockJson(block())
    expect('autoStart' in none || 'autoEnd' in none).toBe(false)
  })

  it('plik dnia (blockJson): zmiana przełącznika pisze oba pola i zdejmuje stare „Kończy się sam”; bez zmiany plik zostaje', () => {
    const raw = { id: 'b', categoryId: 'inne', startMin: 600, durationMin: 30, fixed: false, origin: 'user', autoStart: false, autoEnd: true }
    const read = planBlockFrom(raw)!
    expect(read.autoStart).toBe(false)
    // Unchanged – the file as it was (its legacy pair stays).
    expect(blockJson(read, raw)).toMatchObject({ autoStart: false, autoEnd: true })
    // „tak”, then „jak podkategoria”.
    expect(blockJson({ ...read, autoStart: true }, raw)).toMatchObject({ autoStart: true, autoEnd: true })
    expect(blockJson({ ...read, autoStart: null }, raw)).toMatchObject({ autoStart: null, autoEnd: null })
    // A legacy „Kończy się sam: nie” alone, now „tak”.
    const legacy = { id: 'b', categoryId: 'inne', startMin: 600, durationMin: 30, fixed: false, origin: 'user', autoEnd: false }
    expect(blockJson({ ...planBlockFrom(legacy)!, autoStart: true }, legacy)).toMatchObject({ autoStart: true, autoEnd: true })
    // Another field changed – the switch stays as the file has it.
    expect(blockJson({ ...planBlockFrom(legacy)!, durationMin: 45 }, legacy)).not.toHaveProperty('autoStart')
  })

  it('szablon (templateJson): blok wersji z wartością – oba pola; „jak podkategoria” czyści oba', () => {
    const raw = {
      schema: 1,
      id: 't',
      name: 'Dzień',
      dayType: 'zwykly',
      weekdays: [],
      archived: false,
      versions: { '2026-01-01': { budgetMin: 540, maxMin: 1140, blocks: [{ id: 'a', categoryId: 'inne', startMin: 540, durationMin: 60, fixed: false, origin: 'template', autoStart: true, autoEnd: false }] } }
    }
    const t = templateFrom(raw)!
    const on = (o: boolean | null) => {
      const v = t.versions[0]!
      const out = templateJson({ ...t, versions: [{ ...v, blocks: v.blocks.map((b) => ({ ...b, autoStart: o })) }] }, raw) as { versions: Record<string, { blocks: Record<string, unknown>[] }> }
      return out.versions['2026-01-01']!.blocks[0]!
    }
    expect(on(true)).toMatchObject({ autoStart: true, autoEnd: true })
    expect(on(false)).toMatchObject({ autoStart: false, autoEnd: false })
    expect(on(null)).toMatchObject({ autoStart: null, autoEnd: null })
  })

  it('seria (seriesJson): blok serii z wartością – oba pola; odczyt z powrotem – ta sama wartość', () => {
    const b: SeriesBlock = { categoryId: 'inne', variantId: null, startMin: 1020, durationMin: 60, fixed: false, background: null, costs: null, bgCostPct: null, note: '', name: null, routine: null, steps: [], autoStart: false }
    const s = newSeries('x', b, '2026-11-12', { kind: 'weekly', every: 1, days: [4], anchor: '' }, 'ask', { until: null, count: null })
    const raw = seriesJson(s) as { versions: Record<string, { block: Record<string, unknown> }> }
    expect(raw.versions['2026-11-12']!.block).toMatchObject({ autoStart: false, autoEnd: false })
    expect(seriesFrom(raw)!.versions[0]!.block.autoStart).toBe(false)
    // „jak podkategoria” over a file with a legacy pair.
    const cleared = seriesJson({ ...s, versions: [{ ...s.versions[0]!, block: { ...b, autoStart: null } }] }, raw) as typeof raw
    expect(cleared.versions['2026-11-12']!.block).toMatchObject({ autoStart: null, autoEnd: null })
  })

  it('wpis sesji szablonu w migawce dnia (sessionBlockFields): z wartością – oba pola; bez – żadne', () => {
    expect(sessionBlockFields(block({ categoryId: 'sesja', autoStart: false }))).toMatchObject({ autoStart: false, autoEnd: false })
    const none = sessionBlockFields(block({ categoryId: 'sesja' })) as unknown as Record<string, unknown>
    expect('autoStart' in none || 'autoEnd' in none).toBe(false)
  })

  it('odczyt (selfRunFrom): `autoStart` wygrywa; samo `autoEnd: false` – „nie”; samo `autoEnd: true` – brak', () => {
    expect(selfRunFrom({ autoStart: true, autoEnd: false })).toEqual({ autoStart: true })
    expect(selfRunFrom({ autoStart: false, autoEnd: true })).toEqual({ autoStart: false })
    expect(selfRunFrom({ autoEnd: false })).toEqual({ autoStart: false })
    expect(selfRunFrom({ autoEnd: true })).toEqual({})
    expect(selfRunFrom({ autoStart: null, autoEnd: null })).toEqual({})
    expect(selfRunFrom({ autoStart: 'tak' })).toEqual({})
  })
})
