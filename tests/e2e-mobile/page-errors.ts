// adapted from FI tests/e2e-mobile/page-errors.ts @ 8ebcf98
// Every E2E of the phone fails on an error its page did not handle (`pageerror` – an exception thrown,
// a promise rejected with no one to take it), as the computer's E2E do (`tests/e2e/app.ts`): a failure in the background (a first copy
// run with `void`, a render no assertion looks at) never ends green. Every spec takes `test` and `expect` from here – checked by
// `tests/unit/e2e-mobile-errors.test.ts`.
import { expect, test as base } from '@playwright/test'

/**
 * WebKit reports a request the page's own reload or navigation cut short („Fetch API cannot load … due to access control checks”, the
 * initiator's stack attached) as a page error, though the app's code took the failure (`NetworkError`) – noise of the engine, not an
 * error of the app: left out (FI: first CI run of T688). Its words are WebKit's own (Chromium says „Failed to fetch”), so the text alone
 * tells it – looked for in the whole report, the message and its stack (the second CI run: the browser's name and the message alone
 * did not catch it).
 */
const WEBKIT_CUT_LOAD = /Fetch API cannot load \S+ due to access control checks/

/** A page error that is WebKit's noise of a request cut short – never counted as the app's error. */
export const engineNoise = (e: Error): boolean => WEBKIT_CUT_LOAD.test(`${String(e)}\n${e.message}\n${e.stack ?? ''}`)

export const test = base.extend<{ pageErrors: string[] }>({
  // Collected from the page's start; the test fails at its end when any came (a test may look at them earlier – `pageErrors`).
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('pageerror', (e) => {
        if (engineNoise(e)) return
        errors.push(e.stack || `${e.name}: ${e.message}`)
      })
      await use(errors)
      expect(errors, 'nieobsłużone błędy strony (pageerror)').toEqual([])
    },
    { auto: true }
  ]
})

export { expect }
