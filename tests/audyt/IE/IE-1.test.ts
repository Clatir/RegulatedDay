/** IE-1: recordTitle names every collection of ID_COLLECTIONS – a series file (D381) is not „Rekord”. */
import { describe, expect, it } from 'vitest'
import { ID_COLLECTIONS, paths } from '@shared/data/paths'
import { recordTitle } from '@renderer/app/Questions'

describe('IE-1', () => {
  it('IE-1: plik serii nazwany jak seria, nie „Rekord”', () => {
    expect(recordTitle(paths.record('series', 's1'))).not.toBe('Rekord')
  })
  it('IE-1: każda kolekcja z ID_COLLECTIONS ma własną nazwę', () => {
    const unnamed = (Object.keys(ID_COLLECTIONS) as Array<keyof typeof ID_COLLECTIONS>).filter((k) => recordTitle(paths.record(k, 'x1')) === 'Rekord')
    expect(unnamed).toEqual([])
  })
})
