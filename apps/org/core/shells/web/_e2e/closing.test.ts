// A motion's Close motion shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture.md, "Immediate
// intent"). Camille puts a motion to the assembly, six of its members
// consent to it, and once its deadline has passed she presses Close motion
// on its page while the page's posts are held back: its Vote panel reads
// it closed at once, on the coop's day the page read, the browser's clock
// pinned a month apart, Close motion and the stances gone and the header
// pending, before anything reaches the server; and it names no state,
// passed or rejected being the server's to count, its outcome counted as
// its close stands. Let through, it settles: the header idle again, the
// motion closed on that same day and passed, as the server counted it,
// with no mark. The browser predicts by motion's own evolve; the guard
// decides on the server. Run by `cella test e2e closing`.
// covers: motion membership-motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { propose } from '@cella/org-graft-membership-motion/api'
import { vote } from '@cella/org-motion/api'
import type { Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

const at = (m: string) => `${m}@lanterne.example`
const camille = at('camille')
const supporters = ['camille', 'thomas', 'lea', 'julien', 'malik', 'amina'].map(at)

const su = new pg.Client()
let app: pg.Client | undefined
const as = (actor: string): Deps => ({ db: reader(app as pg.Client, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const closedOn = async (id: string) => (await one<{ closed: string | null }>("SELECT to_char(closed, 'YYYY-MM-DD') AS closed FROM motion.motion WHERE id = $1", [id])).closed
// The log's entries about the motion: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'motion' = $1", [id])).n
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', out.reason ?? '')
  return out.value as T
}

// The day the motions are put, their deadline, and the server's day they
// are closed on; the browser's pinned a month later, so the prediction is
// told apart from what the browser's own day would give, whenever the
// test runs.
const put = '2026-10-10'
const deadline = '2026-10-20'
const clock = '2026-10-24'
const browserDay = new Date('2026-11-24T12:00:00Z')

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

// A motion for each browser, put by Camille and consented to by six of the
// assembly's ten, its deadline passed by the day it is closed.
const motions = new Map<string, string>()
const engines = ['chromium', 'firefox', 'webkit']

before(async () => {
  await su.connect()
  await on(put)
  for (const engine of engines) {
    const { motion } = settled(await propose({ circle: 'ag', title: `Paint the workshop, ${engine}`, procedure: 'consent', deadline, body: 'In green.', actions: [] }, as(camille))) as { motion: string }
    for (const m of supporters) {
      settled(await vote({ motion, member: m, stance: 'consent' }, as(m)))
    }
    motions.set(engine, motion)
  }
  await on(clock)
})

after(async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await app?.end()
  await su.end()
})

// The motion's page as `actor` sees it, every post it makes held back
// until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await context.clock.setFixedTime(browserDay)
  await signIn(context, base, actor)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write the page sends, as it leaves the browser.
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/write$/.test(new URL(r.url()).pathname)) {
      posts.push(decodeURIComponent(r.url()))
    }
  })
  await page.goto(`${base}/motions/${id}`)
  await hydrated(page)
  await page.locator('form[data-write="close"] button[type="submit"]').waitFor()
  let release = () => {}
  const held = new Promise<void>((done) => (release = done))
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') {
      await held
    }
    await route.continue()
  })
  return { page, release, errors, posts }
}

const form = (page: Page, write: string) => page.locator(`form[data-write="${write}"]`)
// The Vote panel's head, its state and its day, and its outcome.
const head = async (page: Page) => ((await page.locator('[data-panel="vote"] .head').textContent({ timeout: 2_000 })) ?? '').replace(/\s+/g, ' ').trim()
const panel = async (page: Page) => ((await page.locator('[data-panel="vote"]').textContent({ timeout: 2_000 })) ?? '').replace(/\s+/g, ' ').trim()
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}
const coopDay = /\bClosed\b.*(\b24\b.*\bOct|\bOct\b.*\b24\b)/

eachBrowser((engine, launch) => {
  test(`${engine}: Close motion shows the motion closed at once, on the coop's day, naming no state until the server counts it passed`, async () => {
    const id = motions.get(engine) ?? ''
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const hers = await opened(browser, contexts, dev.base, camille, id)
      assert.match(await head(hers.page), /\bopen\b/, `${engine}: open as read`)
      const before = await logged(id)
      await form(hers.page, 'close').locator('button[type="submit"]').click()
      await form(hers.page, 'close').waitFor({ state: 'detached', timeout: 2_000 })
      await waiting(hers.page).waitFor({ state: 'attached', timeout: 2_000 })
      const predicted = await head(hers.page)
      assert.match(predicted, coopDay, `${engine}: the motion reads closed on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      assert.doesNotMatch(predicted, /\b(open|passed|rejected)\b/, `${engine}: no state before the server counts it: ${predicted}`)
      assert.match(await panel(hers.page), /counted as its close stands/, `${engine}: its outcome left to the count`)
      assert.equal(await form(hers.page, 'vote').count(), 0, `${engine}: no stance is taken on a motion shown closed`)
      assert.equal(await closedOn(id), null, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(hers.posts), `${engine}: the close's post left the browser`)
      assert.equal(hers.posts.length, 1, `${engine}: one post, the close's: ${hers.posts.join(' | ')}`)
      hers.release()
      for (let i = 0; i < 100 && (await closedOn(id)) !== clock; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await closedOn(id), clock, `${engine}: the write settled on the coop's day`)
      await waiting(hers.page).waitFor({ state: 'detached', timeout: 20_000 })
      // The record read again once the write stands: its state drawn as the
      // server counted it.
      let stood = await head(hers.page)
      for (let i = 0; i < 100 && !/\bpassed\b/.test(stood); i++) {
        await new Promise((done) => setTimeout(done, 100))
        stood = await head(hers.page)
      }
      assert.match(stood, coopDay, `${engine}: settled, closed on the same day, ${clock}: ${stood}`)
      assert.match(stood, /\bpassed\b/, `${engine}: the server counted it passed: ${stood}`)
      assert.doesNotMatch(await panel(hers.page), /counted as its close stands/, `${engine}: its outcome counted`)
      assert.equal(await form(hers.page, 'close').count(), 0, `${engine}: the server's motion stands where the prediction was`)
      assert.equal(await hers.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(hers.errors, [], `${engine}: Camille's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
