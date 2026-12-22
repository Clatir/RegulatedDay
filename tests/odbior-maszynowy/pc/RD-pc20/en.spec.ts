/**
 * RD-pc20 – 1.42.0-EN.1 (the drop on the lanes across a block = its tile's numbers; a gap costs nothing; a block of 2 h costs its number once).
 */
import { expect, test, type Page } from '@playwright/test'
import { paths } from '../../../../src/shared/data/paths'
import { addDays } from '../../../../src/shared/time/zone'
import { launch, withMainLog } from '../../../e2e/app'
import { seedAwake } from '../../../e2e/seedAwake'
import { hm, NO_SESSIONS, shot, tmp, write } from './helpers'

type Pools = [number, number, number, number]
async function sampleAt(page: Page, y: number): Promise<{ text: string; v: Pools }> {
  const track = page.getByTestId('energy-track')
  const tb = (await track.boundingBox())!
  await page.mouse.move(tb.x + tb.width / 2, y)
  const hover = page.getByTestId('energy-hover')
  await expect(hover).toBeVisible()
  const text = (await hover.textContent()) ?? ''
  const m = text.match(/głowa (−?\d+) · emocje (−?\d+) · bodźce (−?\d+) · ciało (−?\d+)/)
  if (!m) throw new Error(`dymek: ${text}`)
  const n = (s: string) => Number(s.replace('−', '-'))
  return { text, v: [n(m[1]!), n(m[2]!), n(m[3]!), n(m[4]!)] }
}

test('1.42.0-EN.1 spadek każdej puli przez blok = liczba z kafelka; luka nic nie kosztuje; blok 2 h – ta sama liczba raz', async () => {
  const dataDir = tmp('en1')
  const { today } = seedAwake(dataDir, [])
  const d1 = addDays(today, 1)
  const blocks = [
    { id: 'b1', categoryId: 'inne', startMin: hm(10), durationMin: 60, fixed: false, costs: { head: 10, emotions: 0, senses: 5, body: 0 }, name: 'Pierwszy' },
    { id: 'b2', categoryId: 'inne', startMin: hm(12), durationMin: 60, fixed: false, costs: { head: 5, emotions: 5, senses: 0, body: 0 }, name: 'Drugi' },
    { id: 'b3', categoryId: 'regeneracja', startMin: hm(14), durationMin: 60, fixed: false, costs: { head: -10, emotions: 0, senses: 0, body: 0 }, name: 'Regeneracja' },
    { id: 'b4', categoryId: 'analiza', startMin: hm(16), durationMin: 120, fixed: false, costs: { head: 10, emotions: 0, senses: 0, body: 0 }, name: 'Dwie godziny' }
  ]
  write(dataDir, paths.day(d1), { schema: 1, date: d1, dayType: 'zwykly', wakeMin: 8 * 60, sessions: NO_SESSIONS, blocks })
  const { app, page, userData, errors } = await launch({ env: { RD_DATA_DIR: dataDir } })
  try {
    await withMainLog(userData, async () => {
      await page.setViewportSize({ width: 1400, height: 1000 }).catch(() => undefined)
      await expect(page.getByTestId('today')).toBeVisible({ timeout: 30_000 })
      await page.evaluate(() => window.rd.setPrefs({ energyLanes: true }))
      await page.getByTestId('day-next').click()
      await expect(page.getByTestId('block-b4')).toBeVisible({ timeout: 30_000 })
      const out: Record<string, unknown> = {}
      const drops: Record<string, Pools> = {}
      let prevEnd: Pools | null = null
      for (const b of blocks) {
        const tile = page.getByTestId(`block-${b.id}`)
        await tile.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        const box = (await tile.boundingBox())!
        const s = await sampleAt(page, box.y + 0.5)
        const e = await sampleAt(page, box.y + box.height - 0.5)
        const cost = (await page.getByTestId(`block-${b.id}-cost`).textContent()) ?? ''
        drops[b.id] = [0, 1, 2, 3].map((i) => s.v[i]! - e.v[i]!) as Pools
        out[b.id] = { start: s.text, end: e.text, tile: cost }
        if (prevEnd) out[`luka-przed-${b.id}`] = [0, 1, 2, 3].map((i) => prevEnd![i]! - s.v[i]!)
        prevEnd = e.v
        if (b.id === 'b1') await shot(page, '1.42.0-EN.1-1-pas-pierwszy-blok')
      }
      test.info().annotations.push({ type: 'pomiary', description: JSON.stringify(out) })
      test.info().annotations.push({ type: 'spadki', description: JSON.stringify(drops) })
      // Tolerance 1 – the hover's minute at the tile's edge.
      const near = (a: Pools, b: Pools) => a.every((x, i) => Math.abs(x - b[i]!) <= 1)
      expect(near(drops.b1!, [10, 0, 5, 0])).toBe(true)
      expect(near(drops.b2!, [5, 5, 0, 0])).toBe(true)
      expect(near(drops.b4!, [10, 0, 0, 0])).toBe(true)
      // The regeneration −10 (unless cut at 100).
      test.info().annotations.push({ type: 'regeneracja', description: JSON.stringify(drops.b3) })
      for (const k of ['luka-przed-b2', 'luka-przed-b3', 'luka-przed-b4']) expect((out[k] as number[]).every((x) => Math.abs(x) <= 1)).toBe(true)
      await shot(page, '1.42.0-EN.1-2-pasy')
    })
    expect(errors).toEqual([])
  } finally {
    await app.close()
  }
})
