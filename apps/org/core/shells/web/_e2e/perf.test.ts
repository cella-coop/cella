// The page-load scenario, in Chromium alone, on a seeded Lanterne through
// the built shell: each of Lanterne's main routes, the sign-in signed
// out and the others as Camille, loads within its budget in perf.json,
// the median of five loads each in a fresh context, after one load of
// every route that warms the server; a route over its budget fails it,
// naming the route, the measure and the budget. A route slowed on
// purpose, its document held back past its budget as a slower read
// would hold it, fails it so, and the same route passes once nothing
// holds it back: the budget's negative test. `PERF_REPORT` names a file
// the measures are written to, as JSON. Run by `cella test perf`, which
// is `cella test e2e perf`.

// alone: it measures time, which the other scenarios' load would take from it
// covers: all

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { chromium, type Browser } from 'playwright-core'
import { serve, signIn } from './browser.ts'
import { load, measure, over, routes, type Budget, type Cookie, type Load } from './perf.ts'

const budgets = JSON.parse(readFileSync(new URL('./perf.json', import.meta.url), 'utf8')) as Record<string, Budget>
const camille = 'camille@lanterne.example'

let browser: Browser
let served: Awaited<ReturnType<typeof serve>>
let cookies: Cookie[]
const cookiesOf = (route: string) => (route === 'sign-in' ? [] : cookies)

before(async () => {
  served = await serve()
  browser = await chromium.launch()
  const context = await browser.newContext()
  await signIn(context, served.base, camille)
  cookies = await context.cookies()
  await context.close()
  // One load of each route first, so the server's connections and caches
  // are warm, as a server serving its coop keeps them.
  for (const [route, path] of Object.entries(routes)) await load(browser, served.base, path, cookiesOf(route))
})

after(async () => {
  await browser?.close()
  await served?.stop()
})

test('every main route has a budget, and every budget a route', () => {
  assert.deepEqual(Object.keys(budgets).sort(), Object.keys(routes).sort())
})

test("each main route loads within its budget", async () => {
  const measured: Record<string, Load> = {}
  const breaches: string[] = []
  for (const [route, path] of Object.entries(routes)) {
    measured[route] = await measure(browser, served.base, path, cookiesOf(route))
    breaches.push(...over(route, measured[route], budgets[route]))
  }
  for (const [route, m] of Object.entries(measured)) console.log(`# ${route}: ${JSON.stringify(m)}`)
  if (process.env.PERF_REPORT) writeFileSync(process.env.PERF_REPORT, JSON.stringify(measured, null, 2))
  assert.deepEqual(breaches, [])
})

test('a route held back past its budget fails it, naming the route and its budget, and passes once nothing holds it back', async () => {
  const budget = budgets.record
  const slowed = await measure(browser, served.base, routes.record, cookies, 3, budget.ready + 500)
  assert.ok(
    over('record', slowed, budget).includes(`record: ready ${slowed.ready} over its budget of ${budget.ready}`),
    `held back ${budget.ready + 500} ms, record was ready at ${slowed.ready} ms`,
  )
  const freed = await measure(browser, served.base, routes.record, cookies, 3)
  assert.deepEqual(over('record', freed, budget), [])
})
