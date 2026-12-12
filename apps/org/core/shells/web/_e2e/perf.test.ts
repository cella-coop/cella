// The page-load scenario, in Chromium alone, on a seeded Lanterne through
// the built shell: each of Lanterne's main routes, the sign-in signed
// out and the others as Camille, loads within its budget in perf.json,
// the median of five loads each in a fresh context, after one load of
// every route that warms the server; a route over its budget fails it,
// naming the route, the measure and the budget. The budget's
// negative test runs this scenario again, as `cella test perf` runs it,
// on the record's page alone: held back past its budget, as a slower
// read on the server would hold it, the run fails, naming the route and
// its budget; with nothing holding it back, the same run passes. A load
// whose script fails to come, by the network or by its answer, fails,
// naming the script, never measured as a fast one. Its resource-timing
// buffer is made large enough for a heavy route's scripts, and a load that
// filled it all the same fails rather than counting less.
// `PERF_ONLY` names the one route such a run measures, and `PERF_HOLD`,
// as `<route>:<ms>`, the route it holds back and by how long. `PERF_REPORT` names a file
// the measures are written to, as JSON. Run by `cella test perf`, which
// is `cella test e2e perf`. Under `cella test e2e --since` it measures only
// the routes of the collections of the slices the diff reaches, and the
// budget's own tests run on a whole walk alone (`walk.ts`).

// alone: it measures time, which the other scenarios' load would take from it
// walks: collections

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium, type Browser } from 'playwright-core'
import { serve, signIn } from './browser.ts'
import { load, measure, over, routes, type Budget, type Cookie, type Load } from './perf.ts'
import * as walk from './walk.ts'

const budgets = JSON.parse(readFileSync(new URL('./perf.json', import.meta.url), 'utf8')) as Record<string, Budget>
const camille = 'camille@lanterne.example'

let browser: Browser
let served: Awaited<ReturnType<typeof serve>>
let cookies: Cookie[]
const cookiesOf = (route: string) => (route === 'sign-in' ? [] : cookies)
const only = process.env.PERF_ONLY
if (only && !Object.hasOwn(routes, only)) throw new Error(`PERF_ONLY names ${only}, no main route; the routes are ${Object.keys(routes).join(', ')}`)
const measured = Object.entries(routes).filter(([route, path]) => (!only || route === only) && walk.page(path))
const [held, holding] = (process.env.PERF_HOLD ?? ':0').split(':')

before(async () => {
  served = await serve()
  browser = await chromium.launch()
  const context = await browser.newContext()
  await signIn(context, served.base, camille)
  cookies = await context.cookies()
  await context.close()
  // One load of each route first, so the server's connections and caches
  // are warm, as a server serving its coop keeps them.
  for (const [route, path] of measured) await load(browser, served.base, path, cookiesOf(route))
})

after(async () => {
  await browser?.close()
  await served?.stop()
})

test('every main route has a budget, and every budget a route', () => {
  assert.deepEqual(Object.keys(budgets).sort(), Object.keys(routes).sort())
})

test("each main route loads within its budget", async () => {
  const loads: Record<string, Load> = {}
  const breaches: string[] = []
  for (const [route, path] of measured) {
    loads[route] = await measure(browser, served.base, path, cookiesOf(route), 5, { document: route === held ? Number(holding) : 0 })
    breaches.push(...over(route, loads[route], budgets[route]))
  }
  for (const [route, m] of Object.entries(loads)) console.log(`# ${route}: ${JSON.stringify(m)}`)
  if (process.env.PERF_REPORT) writeFileSync(process.env.PERF_REPORT, JSON.stringify(loads, null, 2))
  assert.deepEqual(breaches, [])
})

// This scenario run again in a child, as `cella test perf` runs it, on
// the record's page alone, or on `only`, held back `hold` milliseconds: its exit code
// and what it printed.
const again = (hold: number, only = 'record') => {
  // A run of its own, never a test of this one's, which node:test would
  // refuse to run.
  const env: NodeJS.ProcessEnv = { ...process.env, PERF_ONLY: only, PERF_HOLD: `record:${hold}`, PERF_REPORT: '' }
  delete env.NODE_TEST_CONTEXT
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', fileURLToPath(import.meta.url)], {
    env,
    encoding: 'utf8',
    timeout: 300_000,
  })
  return { status: run.status, out: run.stdout + run.stderr }
}

test('a route held back past its budget fails the run, naming the route and its budget, and the run passes once nothing holds it back', { skip: !!process.env.PERF_ONLY || !walk.whole }, () => {
  const budget = budgets.record.ready
  const slowed = again(budget + 500)
  assert.notEqual(slowed.status, 0, slowed.out)
  assert.match(slowed.out, new RegExp(`record: ready \\d+ over its budget of ${budget}`), slowed.out)
  const freed = again(0)
  assert.equal(freed.status, 0, freed.out)
})

test('a run naming no main route to measure fails, never passing having measured nothing', { skip: !!process.env.PERF_ONLY || !walk.whole }, () => {
  for (const only of ['recrod', 'constructor', 'toString']) {
    const run = again(0, only)
    assert.notEqual(run.status, 0, run.out)
    assert.match(run.out, new RegExp(`PERF_ONLY names ${only}, no main route`), run.out)
  }
})

test("a route's script is counted whole however slowly its modules come, one its page imports as it mounts too", { skip: !!process.env.PERF_ONLY || !walk.whole }, async () => {
  const prompt = await measure(browser, served.base, routes.record, cookies, 1)
  const slow = await measure(browser, served.base, routes.record, cookies, 1, { scripts: 300 })
  assert.equal(slow.js, prompt.js)
})

test('a load whose script fails to come fails, naming the script, never measured as a fast one', { skip: !!process.env.PERF_ONLY || !walk.whole }, async () => {
  await assert.rejects(load(browser, served.base, routes.record, cookies, { drop: 'network' }), /\/projects\/halles-shop failed to fetch \S+\/_app\/\S+: /)
  await assert.rejects(load(browser, served.base, routes.record, cookies, { drop: 'server' }), /\/projects\/halles-shop failed to fetch \S+\/_app\/\S+: answered 500/)
})

test("a load keeps every script's timing, and one whose timings overflow fails rather than counting less", { skip: !!process.env.PERF_ONLY || !walk.whole }, async () => {
  await assert.rejects(load(browser, served.base, routes.record, cookies, { entries: 2 }), /\/projects\/halles-shop filled its resource-timing buffer/)
  const whole = await load(browser, served.base, routes.record, cookies)
  assert.ok(whole.js > 0)
})
