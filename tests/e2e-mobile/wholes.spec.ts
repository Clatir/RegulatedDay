// The helper of the wholes (D1031) on a plain page of the phone's width: a text that wraps in a `[data-whole]` or `.num` is
// found, one that stays on a line is not, and a page wider than the window is told. The screens' own check – streams of the views.
import { expect, test } from '@playwright/test'
import { brokenWholes, hasHorizontalScroll } from '../helpers/wholes'
import { whole } from '../../src/shared/nowrap'

const NOWRAP_CSS = '.num,[data-whole]{white-space:nowrap}.num{font-variant-numeric:tabular-nums}'
const LONG = 'Bodźce 36 o 17:30: 15, po pracy 15, 13:30–15:00 (1 h 30 min) oraz 40 min'

test.use({ viewport: { width: 390, height: 800 } })

test('a whole that wraps is found, one that stays on a line is not', async ({ page }) => {
  await page.setContent(`<style>body{margin:0;font:16px/1.4 sans-serif}p{width:120px}</style>
    <p id="wrap"><span data-whole>${LONG}</span></p>`)
  const broken = await brokenWholes(page)
  expect(broken).toEqual([LONG])

  await page.setContent(`<style>body{margin:0;font:16px/1.4 sans-serif}p{width:120px}${NOWRAP_CSS}</style>
    <p><span data-whole>${whole('40 min')}</span> <span class="num">${whole('o 17:30: 15')}</span> <span data-whole>${whole('13:30–15:00')}</span></p>`)
  expect(await brokenWholes(page)).toEqual([])
})

test('a text of `whole` breaks only between its wholes', async ({ page }) => {
  // No CSS of the wholes here: the no-break spaces and joiners alone hold the pieces. `wrapped` – whether `whole` was applied.
  const wholes = ['Bodźce 36', 'o 17:30: 15,', 'po pracy 15,', '13:30–15:00', '(1 h 30 min)', 'oraz', '40 min']
  const lineBreaks = async (html: string) => {
    await page.setContent(`<style>body{margin:0;font:16px/1.4 sans-serif}p{width:150px}</style><p>${html}</p>`)
    return page.evaluate((expected) => {
      const text = document.querySelector('p')!.firstChild as Text
      const range = document.createRange()
      const top = (i: number) => {
        range.setStart(text, i)
        range.setEnd(text, i + 1)
        return Math.round(range.getBoundingClientRect().top)
      }
      // The text as the eye reads it (no-break space = space, joiner = nothing), each character with its place in the node.
      let norm = ''
      const at: number[] = []
      for (let i = 0; i < text.length; i++) {
        if (text.data[i] === '⁠') continue
        norm += text.data[i] === ' ' ? ' ' : text.data[i]
        at.push(i)
      }
      const lines = new Set<number>()
      for (let i = 0; i < text.length; i++) lines.add(top(i))
      const split: string[] = []
      for (const w of expected) {
        const from = norm.indexOf(w)
        const tops = new Set<number>()
        for (let k = from; k < from + w.length; k++) tops.add(top(at[k]!))
        if (from < 0 || tops.size > 1) split.push(w)
      }
      return { split, lineCount: lines.size }
    }, wholes)
  }
  const glued = await lineBreaks(whole(LONG))
  expect(glued.lineCount).toBeGreaterThan(1)
  expect(glued.split).toEqual([])
  // The same text without `whole` does break inside some of them – the check can fail.
  expect((await lineBreaks(LONG)).split.length).toBeGreaterThan(0)
})

test('a sideways scroll is told', async ({ page }) => {
  await page.setContent('<meta name="viewport" content="width=device-width"><body style="margin:0"><div style="width:600px;height:10px">wide</div></body>')
  expect(await hasHorizontalScroll(page)).toBe(true)
  await page.setContent('<meta name="viewport" content="width=device-width"><body style="margin:0"><div style="width:300px;height:10px">fits</div></body>')
  expect(await hasHorizontalScroll(page)).toBe(false)
})
