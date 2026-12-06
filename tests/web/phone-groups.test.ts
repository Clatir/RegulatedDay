/**
 * D1020, D1023 (telefon): bloki, które na siebie nachodzą (jak je rysuje oś – `laneLayout` z najniższą wysokością kafelka), są jedną grupą –
 * blok z przodu pierwszy, potem pozostałe po starcie; blok z przodu to najwcześniejszy nie w tle (wszystkie w tle – najwcześniejszy); wiersze
 * grupy mieszczą się w jej wysokości na osi albo nie (wtedy kafelek z przodu i pasek z liczbą); pasek mini-osi wiersza – kiedy blok biegnie w czasie grupy.
 */
import { describe, expect, it } from 'vitest'
import {
  barOf,
  GROUP_GAP_PX,
  GROUP_HEAD_PX,
  GROUP_PAD_PX,
  GROUP_ROW_PX,
  GROUP_STRIP_PX,
  groupFits,
  groupHeadText,
  groupHeightPx,
  groupRowTopPx,
  groupSheetTitle,
  groupStripLabel,
  mostAtOnce,
  parallelSheetTitle,
  phoneGroups,
  type GroupSpan
} from '@renderer/features/plan/phoneGroups'
import { PPM_DENSE, PPM_NORMAL } from '@renderer/store/density'

const at = (id: string, startMin: number, endMin: number, background = false): GroupSpan => ({ id, startMin, endMin, background })
const H = (h: number, m = 0) => h * 60 + m

describe('D1020 – grupy telefonu z bloków, które na siebie nachodzą', () => {
  it('bloki jeden po drugim (także stykające się) nie tworzą grupy', () => {
    const g = phoneGroups([at('a', H(9), H(10)), at('b', H(10), H(11)), at('c', H(12), H(13))], { ppm: PPM_NORMAL })
    expect(g.groups).toEqual([])
    expect(g.byId.size).toBe(0)
  })

  it('jedna grupa na łańcuch nakładań; reszta dnia bez grupy; mapa po id wskazuje tę samą grupę', () => {
    const g = phoneGroups([at('a', H(9), H(10)), at('b', H(9, 30), H(11)), at('c', H(10, 30), H(11, 30)), at('d', H(12), H(13)), at('e', H(14), H(15)), at('f', H(14, 30), H(15, 30))], { ppm: PPM_NORMAL })
    expect(g.groups.map((x) => x.ids)).toEqual([
      ['a', 'b', 'c'],
      ['e', 'f']
    ])
    expect(g.groups[0]).toMatchObject({ startMin: H(9), endMin: H(11, 30) })
    expect(g.byId.get('c')).toBe(g.groups[0])
    expect(g.byId.get('f')).toBe(g.groups[1])
    expect(g.byId.has('d')).toBe(false)
  })

  it('najniższa wysokość kafelka (`minMin`) liczy się jak w `tileLanes`: krótki blok rysowany dłużej łączy się z grupą następnych; godziny grupy – prawdziwe', () => {
    const spans = [at('a', H(9), H(9, 5)), at('b', H(9, 10), H(10)), at('c', H(9, 30), H(9, 45), true)]
    expect(phoneGroups(spans, { ppm: PPM_NORMAL }).groups.map((x) => x.ids)).toEqual([['b', 'c']])
    const g = phoneGroups(spans, { ppm: PPM_NORMAL, minMin: 20 })
    expect(g.groups.map((x) => x.ids)).toEqual([['a', 'b', 'c']])
    expect(g.groups[0]).toMatchObject({ startMin: H(9), endMin: H(10), most: 2 })
  })

  it('T5641: bloki, które tylko rysowane nachodzą na siebie (żadne dwa naraz naprawdę) – nie grupa: 9:00–9:05 i 9:05–9:10 przy `minMin` 15', () => {
    const spans = [at('a', H(9), H(9, 5)), at('b', H(9, 5), H(9, 10), true)]
    expect(phoneGroups(spans, { ppm: PPM_NORMAL, minMin: 15 }).groups).toEqual([])
    expect(phoneGroups([at('a', H(9), H(9, 10)), at('b', H(9, 10), H(9, 20)), at('c', H(9, 15), H(9, 18))], { ppm: PPM_NORMAL, minMin: 15 }).groups[0]!.most).toBe(2)
    expect(mostAtOnce([at('a', H(9), H(9, 5)), at('b', H(9, 5), H(9, 10))])).toBe(1)
    expect(mostAtOnce([at('a', H(9), H(10)), at('b', H(9, 30), H(11)), at('c', H(9, 45), H(9, 50))])).toBe(3)
    expect(mostAtOnce([])).toBe(0)
  })

  it('T5646: blok bez długości (zaczęty i skończony w tej samej minucie) wewnątrz innego liczy się jak minuta – grupa „2 naraz”', () => {
    expect(mostAtOnce([at('a', H(9), H(10)), at('b', H(9, 30), H(9, 30))])).toBe(2)
    const g = phoneGroups([at('a', H(9), H(10)), at('b', H(9, 30), H(9, 30), true)], { ppm: PPM_NORMAL, minMin: 15 })
    expect(g.groups.map((x) => [x.ids, x.most])).toEqual([[['a', 'b'], 2]])
  })

  it('T5646: dwa bloki bez długości w jednej minucie i blok bez długości na starcie innego – nie „naraz”, nie grupa', () => {
    const twin = [at('a', H(9, 30), H(9, 30)), at('b', H(9, 30), H(9, 30), true)]
    expect(mostAtOnce(twin)).toBe(1)
    expect(phoneGroups(twin, { ppm: PPM_NORMAL, minMin: 15 }).groups).toEqual([])
    const atStart = [at('a', H(9), H(10)), at('b', H(9), H(9), true)]
    expect(mostAtOnce(atStart)).toBe(1)
    expect(phoneGroups(atStart, { ppm: PPM_NORMAL, minMin: 15 }).groups).toEqual([])
    // Two of no length strictly inside one block: each runs with it – „2 naraz”, not 3.
    expect(mostAtOnce([at('a', H(9), H(10)), at('b', H(9, 30), H(9, 30)), at('c', H(9, 30), H(9, 30))])).toBe(2)
  })

  it('wejście w dowolnej kolejności, bez zmiany tablicy wejściowej', () => {
    const spans = [at('b', H(9, 30), H(11)), at('a', H(9), H(10))]
    const g = phoneGroups(spans, { ppm: PPM_NORMAL })
    expect(g.groups[0]!.ids).toEqual(['a', 'b'])
    expect(spans.map((s) => s.id)).toEqual(['b', 'a'])
  })
})

describe('D1023 – kolejność i blok z przodu', () => {
  it('blok z przodu pierwszy, potem pozostałe po starcie (remis – po końcu, potem po id)', () => {
    const g = phoneGroups([at('tlo1', H(8), H(12), true), at('praca', H(9), H(11)), at('z', H(9, 30), H(10), true), at('y', H(9, 30), H(10), true), at('x', H(9, 30), H(9, 45), true)], { ppm: PPM_NORMAL })
    expect(g.groups[0]).toMatchObject({ front: 'praca', frontLabel: true, ids: ['praca', 'tlo1', 'x', 'y', 'z'] })
  })

  it('wszystkie w tle – z przodu najwcześniejszy, bez napisu „z przodu”', () => {
    const g = phoneGroups([at('b', H(9, 15), H(10), true), at('a', H(9), H(10), true)], { ppm: PPM_NORMAL })
    expect(g.groups[0]).toMatchObject({ front: 'a', frontLabel: false, ids: ['a', 'b'] })
  })

  it('kolizja dwóch bloków nie w tle – z przodu wcześniejszy (remis startu – krótszy, potem id), bez napisu „z przodu” (nic nie jest w tle)', () => {
    expect(phoneGroups([at('late', H(9, 30), H(11)), at('early', H(9), H(10))], { ppm: PPM_NORMAL }).groups[0]).toMatchObject({ front: 'early', frontLabel: false, ids: ['early', 'late'] })
    expect(phoneGroups([at('long', H(9), H(11)), at('short', H(9), H(10))], { ppm: PPM_NORMAL }).groups[0]).toMatchObject({ front: 'short', ids: ['short', 'long'] })
    expect(phoneGroups([at('q', H(9), H(10)), at('p', H(9), H(10))], { ppm: PPM_NORMAL }).groups[0]).toMatchObject({ front: 'p', ids: ['p', 'q'] })
  })

  it('blok w tle przed blokiem z przodu – z przodu i tak blok nie w tle', () => {
    const g = phoneGroups([at('pranie', H(8), H(9, 30), true), at('praca', H(9), H(10))], { ppm: PPM_NORMAL })
    expect(g.groups[0]).toMatchObject({ front: 'praca', frontLabel: true, ids: ['praca', 'pranie'] })
  })
})

describe('D1020 – wiersze mieszczą się w wysokości grupy na osi', () => {
  it('stałe: wiersz ≥ 44 px (pole dotyku), pasek obok kafelka 36 px', () => {
    expect(GROUP_ROW_PX).toBeGreaterThanOrEqual(44)
    expect(GROUP_STRIP_PX).toBe(36)
    expect(groupHeightPx(2)).toBe(GROUP_PAD_PX + GROUP_HEAD_PX + 2 * GROUP_ROW_PX + GROUP_GAP_PX)
    expect(groupHeightPx(3)).toBe(GROUP_PAD_PX + GROUP_HEAD_PX + 3 * GROUP_ROW_PX + 2 * GROUP_GAP_PX)
  })

  it('próg: „Zwykła” (1,1 px/min) – dwa wiersze od 102 min, trzy od 144 min; „Gęsta” (44 px/h) – dwa od 153 min', () => {
    const g = (n: number, min: number) => ({ ids: Array.from({ length: n }, (_, k) => `b${k}`), startMin: H(9), endMin: H(9) + min })
    expect(groupFits(g(2, 102), { ppm: PPM_NORMAL })).toBe(true)
    expect(groupFits(g(2, 101), { ppm: PPM_NORMAL })).toBe(false)
    expect(groupFits(g(3, 144), { ppm: PPM_NORMAL })).toBe(true)
    expect(groupFits(g(3, 143), { ppm: PPM_NORMAL })).toBe(false)
    expect(groupFits(g(2, 153), { ppm: PPM_DENSE })).toBe(true)
    expect(groupFits(g(2, 152), { ppm: PPM_DENSE })).toBe(false)
  })

  it('dokładnie na granicy mieści się (bez błędu zaokrągleń); własne wymiary zastępują stałe', () => {
    // 60 min × 44/60 px = 44 px: a head of 0, one row of 44, no pad – exactly.
    expect(groupFits({ ids: ['a'], startMin: 0, endMin: 60 }, { ppm: PPM_DENSE, headPx: 0, rowPx: 44, gapPx: 0, padPx: 0 })).toBe(true)
    expect(groupFits({ ids: ['a'], startMin: 0, endMin: 60 }, { ppm: PPM_DENSE, headPx: 1, rowPx: 44, gapPx: 0, padPx: 0 })).toBe(false)
  })

  it('`fits` grupy liczone z `ppm` – ta sama grupa mieści się w „Zwykłej”, nie w „Gęstej”', () => {
    const spans = [at('a', H(9), H(10, 50)), at('b', H(9, 30), H(10), true)]
    expect(phoneGroups(spans, { ppm: PPM_NORMAL }).groups[0]!.fits).toBe(true)
    expect(phoneGroups(spans, { ppm: PPM_DENSE }).groups[0]!.fits).toBe(false)
  })
})

describe('D1020 – pasek mini-osi wiersza', () => {
  const group = { startMin: H(9), endMin: H(11) }
  it('cały czas grupy – 0 % i 100 %; środek – jego część', () => {
    expect(barOf({ startMin: H(9), endMin: H(11) }, group)).toEqual({ leftPct: 0, widthPct: 100 })
    expect(barOf({ startMin: H(9, 30), endMin: H(10) }, group)).toEqual({ leftPct: 25, widthPct: 25 })
    expect(barOf({ startMin: H(10), endMin: H(11) }, group)).toEqual({ leftPct: 50, widthPct: 50 })
  })

  it('poza czasem grupy – przycięty do niej; grupa bez długości – cała szerokość', () => {
    expect(barOf({ startMin: H(8), endMin: H(9, 30) }, group)).toEqual({ leftPct: 0, widthPct: 25 })
    expect(barOf({ startMin: H(10, 30), endMin: H(12) }, group)).toEqual({ leftPct: 75, widthPct: 25 })
    expect(barOf({ startMin: H(9), endMin: H(9) }, { startMin: H(9), endMin: H(9) })).toEqual({ leftPct: 0, widthPct: 100 })
  })
})

describe('D1020 – teksty grupy', () => {
  it('nagłówek „N naraz · od–do” i tytuł arkusza „Równolegle z „…””', () => {
    expect(groupHeadText({ most: 3, startMin: H(9), endMin: H(10, 30) })).toBe('3 naraz · 09:00–10:30')
    expect(groupHeadText({ most: 2, startMin: H(23), endMin: H(25) })).toBe('2 naraz · 23:00–01:00 +1')
    expect(parallelSheetTitle('Praca')).toBe('Równolegle z „Praca”')
    expect(groupStripLabel(1)).toBe('1 blok w tle – pokaż')
    expect(groupStripLabel(2)).toBe('2 bloki w tle – pokaż')
    expect(groupStripLabel(5)).toBe('5 bloków w tle – pokaż')
    // T5642: none of the others in the background – neutral; some – counted apart.
    expect(groupStripLabel(2, 0)).toBe('+2 równolegle – pokaż')
    expect(groupStripLabel(1, 0)).toBe('+1 równolegle – pokaż')
    expect(groupStripLabel(3, 1)).toBe('+3 równolegle, 1 w tle – pokaż')
    expect(groupStripLabel(2, 2)).toBe('2 bloki w tle – pokaż')
  })

  it('„N naraz” – najwięcej bloków naraz, nie liczba bloków grupy: łańcuch a 9–10, b 9:30–11, c 10:30–11:30 to „2 naraz”; wierszy i tak trzy', () => {
    const g = phoneGroups([at('a', H(9), H(10)), at('b', H(9, 30), H(11)), at('c', H(10, 30), H(11, 30))], { ppm: PPM_NORMAL }).groups[0]!
    expect(g.ids).toEqual(['a', 'b', 'c'])
    expect(g.most).toBe(2)
    expect(groupHeadText(g)).toBe('2 naraz · 09:00–11:30')
    // `fits` counts the rows: three rows need 158 px – 150 min × 1,1 = 165.
    expect(g.fits).toBe(true)
    expect(phoneGroups([at('a', H(9), H(10)), at('b', H(9, 30), H(10)), at('c', H(9, 45), H(10))], { ppm: PPM_NORMAL }).groups[0]!.most).toBe(3)
  })

  it('tytuł arkusza: każdy blok nachodzi na blok z przodu – „Równolegle z „…””; któryś nie – nagłówek grupy', () => {
    const chain = phoneGroups([at('a', H(9), H(10)), at('b', H(9, 30), H(11), true), at('c', H(10, 30), H(11, 30), true)], { ppm: PPM_NORMAL }).groups[0]!
    expect(chain.aroundFront).toBe(false)
    expect(groupSheetTitle(chain, 'A')).toBe('2 naraz · 09:00–11:30')
    const star = phoneGroups([at('a', H(9), H(11)), at('b', H(9, 30), H(10), true), at('c', H(10, 30), H(11, 30), true)], { ppm: PPM_NORMAL }).groups[0]!
    expect(star.aroundFront).toBe(true)
    expect(groupSheetTitle(star, 'A')).toBe('Równolegle z „A”')
  })
})

describe('D1020 – miejsce wierszy w kafelku grupy', () => {
  it('pierwszy wiersz pod marginesem i nagłówkiem, kolejne co wiersz i odstęp; ostatni kończy się nad dolnym marginesem', () => {
    expect(groupRowTopPx(0)).toBe(3 + GROUP_HEAD_PX)
    expect(groupRowTopPx(2)).toBe(3 + GROUP_HEAD_PX + 2 * (GROUP_ROW_PX + GROUP_GAP_PX))
    expect(groupRowTopPx(2) + GROUP_ROW_PX + (GROUP_PAD_PX - 3)).toBe(groupHeightPx(3))
  })
})
