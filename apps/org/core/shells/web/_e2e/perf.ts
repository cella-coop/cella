// How fast Lanterne's main routes load in Chromium, and whether they keep
// within their budgets in perf.json: `cella test perf` runs perf.test.ts,
// which measures with this and judges with `over`. A load is measured in
// a fresh context, so every script is fetched as a first visit fetches
// it; what it reports per route is the median of its runs, each beside a
// load of the reference (`beside`).

import type { Browser, Page, Request } from 'playwright-core'

// The main routes, each the page a person reaches: its path, and for a
// signed-in route the member it is loaded as.
export const routes: Record<string, string> = {
  'sign-in': '/sign-in',
  home: '/inbox',
  list: '/projects',
  record: '/projects/halles-shop',
  settings: '/settings/features/web',
}

// The page each route's `ready` is judged against: the ink specimen, a
// page of the shell that reads nothing, drawn signed in by the same
// server and browser in the same shell as the routes, and served by the
// dev server (`CELLA_DEV`), as the scenario's built shell is. What the
// box's load costs it, it costs every route.
export const reference = '/specimens/ink'

// One load of a route: when its first byte came, when it first painted,
// its largest paint, when it was ready, in milliseconds from when it was
// asked for, the script it fetched, in bytes as they run, however they
// were sent, and how many fetches its page's script asked for before it
// was ready.
export type Load = {
  ttfb: number
  paint: number
  lcp: number
  ready: number
  js: number
  reads: number
}

// What a route's budget holds it to: `ready`, in milliseconds, is when the
// root layout marks the page hydrated (`html[data-hydrated]`), every
// component of the route drawn and listening; `js`, in bytes, is the
// script it fetches, as it runs; `reads` the fetches its page's script
// asks for before it is ready, a read or a module's own.
export type Budget = { ready: number; js: number; reads: number }

// Records, in the page, when the root layout marked it hydrated, its
// largest paint so far, and when its script asked for each fetch, as it
// asked, never as it was answered, so a read still on its way when the
// page is measured counts; a record page's presence post, which says
// where the page is and reads nothing, is no read and is not counted.
// Its resource-timing buffer holds `entries`,
// past the browser's 250, so each script of a heavy route is counted;
// one that filled it all the same is marked full, its entries no measure.
const watch = (entries: number) => {
  const w = window as unknown as { __ready?: number; __lcp?: number; __fetches: number[]; __full?: boolean }
  w.__fetches = []
  performance.setResourceTimingBufferSize(entries)
  performance.addEventListener('resourcetimingbufferfull', () => (w.__full = true))
  const fetching = window.fetch
  const presence = /\/presence\/(here|point|caret)$/
  window.fetch = function (...args: Parameters<typeof fetch>) {
    const [input, init] = args
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
    if (!(method === 'POST' && presence.test(new URL(url, location.href).pathname))) w.__fetches.push(performance.now())
    return fetching.apply(this, args)
  }
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) w.__lcp = e.startTime
  }).observe({ type: 'largest-contentful-paint', buffered: true })
  const seen = () => {
    if (w.__ready === undefined && document.documentElement?.hasAttribute('data-hydrated')) w.__ready = performance.now()
    return w.__ready !== undefined
  }
  const start = () => {
    if (seen()) return
    const o = new MutationObserver(() => seen() && o.disconnect())
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-hydrated'] })
  }
  if (document.documentElement) start()
  else document.addEventListener('readystatechange', start, { once: true })
}

const read = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __ready: number; __lcp?: number; __fetches: number[]; __full?: boolean }
    const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming
    const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
    const res = performance.getEntriesByType('resource') as PerformanceResourceTiming[]
    const js = res.filter((r) => /\.m?js(\?|$)/.test(new URL(r.name).pathname)).reduce((s, r) => s + r.decodedBodySize, 0)
    const reads = w.__fetches.filter((t) => t < w.__ready).length
    return { ttfb: nav.responseStart, paint, lcp: w.__lcp ?? paint, ready: w.__ready, js, reads, full: !!w.__full }
  })

// What a load holds back, in milliseconds: its document, as a slower
// read on the server would, and each script it fetches, as a slower
// network would; `drop` fails every script it fetches, as a network
// that drops them would (`network`) or a server answering 500 would
// (`server`); `entries` is its resource-timing buffer, as a browser
// keeping fewer would hold it.
export type Hold = { document?: number; scripts?: number; drop?: 'network' | 'server'; entries?: number }

const wait = (ms: number) => new Promise((d) => setTimeout(d, ms))

// Loads `path` once in a fresh context of `browser`, signed in with
// `cookies` if any, holding back what `hold` says. Its script is counted
// once every script the page asked for has come, a module a component
// imports as it mounts too, however long it takes.
export async function load(browser: Browser, base: string, path: string, cookies: Cookie[] = [], hold: Hold = {}): Promise<Load> {
  const context = await browser.newContext()
  try {
    await context.addCookies(cookies)
    await context.addInitScript(watch, hold.entries ?? 10_000)
    const page = await context.newPage()
    if (hold.document) {
      await page.route(base + path, async (r) => {
        await wait(hold.document ?? 0)
        await r.continue()
      })
    }
    if (hold.scripts) {
      await page.route(`${base}/_app/**`, async (r) => {
        if (r.request().resourceType() === 'script') await wait(hold.scripts ?? 0)
        await r.continue()
      })
    }
    if (hold.drop) {
      await page.route(`${base}/_app/**`, (r) =>
        r.request().resourceType() !== 'script' ? r.continue() : hold.drop === 'server' ? r.fulfill({ status: 500, body: '' }) : r.abort('failed'),
      )
    }
    // A script that failed to come, by the network or by its answer,
    // fails the load at once: a page missing a module is no fast load.
    let failed: string | null = null
    let fail: (e: Error) => void = () => {}
    const failing = new Promise<never>((_, no) => (fail = no))
    failing.catch(() => {})
    const broke = (r: Request, why: string) => {
      if (r.resourceType() !== 'script' || failed) return
      failed = `${path} failed to fetch ${r.url()}: ${why}`
      fail(new Error(failed))
    }
    const scripts = new Set<Request>()
    page.on('request', (r) => r.resourceType() === 'script' && scripts.add(r))
    page.on('requestfinished', (r) => scripts.delete(r))
    page.on('requestfailed', (r) => {
      scripts.delete(r)
      broke(r, r.failure()?.errorText ?? 'failed')
    })
    page.on('response', (r) => r.status() >= 400 && broke(r.request(), `answered ${r.status()}`))
    const response = await Promise.race([page.goto(base + path), failing])
    // A route measured is the route loaded and drawn, never the sign-in a
    // session that ended sends it to, nor an error a read threw, which a
    // page's boundary draws (`data-failed`) as fast as it fails.
    const landed = new URL(page.url()).pathname
    if (landed !== path) throw new Error(`${path} loaded ${landed} instead`)
    if (response?.status() !== 200) throw new Error(`${path} answered ${response?.status()}`)
    await Promise.race([page.locator('html[data-hydrated]').waitFor({ timeout: 30_000 }), failing])
    if (await page.locator('[data-failed]').count()) throw new Error(`${path} drew an error: ${await page.locator('[data-failed]').first().innerText()}`)
    await Promise.race([page.waitForLoadState('load'), failing])
    // Every script asked for has come, and none more is asked for in the
    // moment after, as a module that came may import another.
    for (let quiet = 0, waited = 0; quiet < 3; waited += 50) {
      if (waited > 30_000) throw new Error(`${path} still fetching ${[...scripts].map((r) => r.url()).join(', ')}`)
      if (failed) throw new Error(failed)
      quiet = scripts.size ? 0 : quiet + 1
      await wait(50)
    }
    if (failed) throw new Error(failed)
    const { full, ...measured } = await read(page)
    if (full) throw new Error(`${path} filled its resource-timing buffer, so its script was not all counted`)
    return measured
  } finally {
    await context.close()
  }
}

export type Cookie = Parameters<import('playwright-core').BrowserContext['addCookies']>[0][number]

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s[Math.floor(s.length / 2)]
}

// Each field's median over `all`, apart.
const medians = (all: Load[]): Load => {
  const field = (k: keyof Load) => Math.round(median(all.map((l) => l[k])))
  return { ttfb: field('ttfb'), paint: field('paint'), lcp: field('lcp'), ready: field('ready'), js: field('js'), reads: field('reads') }
}

// The median of `runs` loads of `path`, each field apart.
export async function measure(browser: Browser, base: string, path: string, cookies: Cookie[], runs = 5, hold: Hold = {}): Promise<Load> {
  const all: Load[] = []
  for (let i = 0; i < runs; i++) all.push(await load(browser, base, path, cookies, hold))
  return medians(all)
}

// The median of `runs` loads of `path`, each straight after a load of the
// reference signed in with `signed`, and the reference's median `ready`
// beside them: each pair shares whatever load the box carries at that
// moment. `hold` says what a load of `path` holds back, given the
// reference's `ready` just before it.
export async function beside(
  browser: Browser,
  base: string,
  path: string,
  cookies: Cookie[],
  signed: Cookie[],
  runs = 5,
  hold: (ready: number) => Hold = () => ({}),
): Promise<{ load: Load; reference: number }> {
  const all: Load[] = []
  const readies: number[] = []
  for (let i = 0; i < runs; i++) {
    const { ready } = await load(browser, base, reference, signed)
    readies.push(ready)
    all.push(await load(browser, base, path, cookies, hold(ready)))
  }
  return { load: medians(all), reference: Math.round(median(readies)) }
}

// How much slower the reference loads now, its `ready` `now`, than when
// the budgets were set, `then`; never below 1, so a quiet box holds a
// route to its budget as it stands.
export const factor = (now: number, then: number) => Math.max(1, now / then)

// Each way `load` goes past `budget`, named by its route, measure and
// budget; none when it keeps within it. `ready` is judged against its
// budget scaled by the reference's `factor`, the reference's `ready`
// beside the route, `now`, against its `ready` when the budgets were set,
// `then`, so a load that slows the reference as much as the route fails
// neither, and its refusal names the reference and the factor too; `js`
// and `reads`, which the box's load moves neither, exactly.
export function over(route: string, load: Load, budget: Budget, reference: { now: number; then: number }): string[] {
  const by = factor(reference.now, reference.then)
  const ready = Math.round(budget.ready * by)
  return [
    ...(load.ready > ready
      ? [`${route}: ready ${load.ready} over its budget of ${budget.ready} × ${by.toFixed(2)} = ${ready}, the reference ready at ${reference.now} against its ${reference.then}`]
      : []),
    ...(['js', 'reads'] as const).filter((k) => load[k] > budget[k]).map((k) => `${route}: ${k} ${load[k]} over its budget of ${budget[k]}`),
  ]
}
