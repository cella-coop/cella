// A motion's Close motion shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture.md, "Immediate
// intent"). Camille puts two motions to the assembly, six of its members
// consenting to each; once their deadline has passed, she presses Close
// motion on the first while its posts are held back, and Thomas, also
// seated, closes it first, settled directly. Let through, her predicted
// close is refused by the guard that keeps a closed motion closed
// (`motion.stays_closed`), which never reaches the log; but Thomas's
// close, settled while hers flew, was read then too, so once hers ends
// the page draws that settled close, confirmed, never the stale open it
// predicted over (7545c480c): the log has the last word, and the screen
// never hides what it already decided. On the second motion, closed by
// no one else, her Close motion predicts it closed at once, on the
// coop's day the page read, the browser's clock pinned a month apart,
// Close motion and the stances gone and the header pending, before
// anything reaches the server; and it names no state, passed or rejected
// being the server's to count, its outcome counted as its close stands.
// Let through, it settles: the header idle again, the motion closed on
// that same day and passed, as the server counted it, with no mark. The
// browser predicts by motion's own evolve; the guard decides on the
// server. Run by `cella test e2e closing`.
// covers: motion membership-motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { propose } from '@cella/org-graft-membership-motion/api'
import * as motionApi from '@cella/org-motion/api'
import { type Deps, single } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const close = single(motionApi.close)
const vote = single(motionApi.vote)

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
// A second motion for each browser, consented to the same way, left for
// another member of the assembly to close first: Close motion's refusal,
// the guard's to decide, never the browser's.
const doomed = new Map<string, string>()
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
    const { motion: other } = settled(await propose({ circle: 'ag', title: `Repaint the fence, ${engine}`, procedure: 'consent', deadline, body: 'In blue.', actions: [] }, as(camille))) as { motion: string }
    for (const m of supporters) {
      settled(await vote({ motion: other, member: m, stance: 'consent' }, as(m)))
    }
    doomed.set(engine, other)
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
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[]; answers: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await context.clock.setFixedTime(browserDay)
  await signIn(context, base, actor)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write the page sends, as it leaves the browser,
  // and each post's answer as the server gave it, which names the write
  // it answers.
  const posts: string[] = []
  const answers: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/write$/.test(new URL(r.url()).pathname)) {
      posts.push(decodeURIComponent(r.url()))
    }
  })
  page.on('response', async (r) => {
    if (r.request().method() === 'POST') {
      answers.push(await r.text().catch((e: Error) => `unread: ${e.message}`))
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
  return { page, release, errors, posts, answers }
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
// Until `some` of `list` passes, or two seconds pass.
const untilSome = async (list: string[], some: (s: string) => boolean) => {
  for (let i = 0; i < 20 && !list.some(some); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.some(some)
}
const coopDay = /\bClosed\b.*(\b24\b.*\bOct|\bOct\b.*\b24\b)/

// Thomas closing a doomed motion first, one write at a time, as the
// browsers close theirs side by side over one connection.
let closing: Promise<unknown> = Promise.resolve()
const closedFirst = (motion: string): Promise<void> => {
  const made = closing.then(async () => settled(await close({ motion }, as(at('thomas')))))
  closing = made.catch(() => {})
  return made.then(() => undefined)
}

eachBrowser((engine, launch) => {
  test(`${engine}: Close motion shows the motion closed at once, on the coop's day, naming no state until the server counts it passed; refused by one closed first, it draws that settled close`, async () => {
    const id = motions.get(engine) ?? ''
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Close motion predicted on a second motion, Thomas closing it
      // first, settled directly before her held post is let through: the
      // guard's `stays_closed` refuses it, writing nothing, the browser
      // never judging who may close a motion, the guard's alone to decide.
      const doomedId = doomed.get(engine) ?? ''
      const his = await opened(browser, contexts, dev.base, camille, doomedId)
      assert.match(await head(his.page), /\bopen\b/, `${engine}: open as read`)
      const beforeClose = await logged(doomedId)
      await form(his.page, 'close').locator('button[type="submit"]').click()
      await form(his.page, 'close').waitFor({ state: 'detached', timeout: 2_000 })
      await waiting(his.page).waitFor({ state: 'attached', timeout: 2_000 })
      const doomedPredicted = await head(his.page)
      assert.match(doomedPredicted, coopDay, `${engine}: closed at once on the coop's day predicted: ${doomedPredicted}`)
      assert.equal(await closedOn(doomedId), null, `${engine}: before the server has it`)
      assert.ok(await until(his.posts), `${engine}: the close's post left the browser`)
      await closedFirst(doomedId)
      assert.equal(await closedOn(doomedId), clock, `${engine}: closed by another member first`)
      assert.equal(await logged(doomedId), beforeClose + 1, `${engine}: Thomas's close settled, one more entry`)
      // Every draw of the header from here on, as the page makes it.
      await his.page.evaluate(() => {
        const draws: string[] = []
        Object.assign(window, { draws })
        const read = () => (document.querySelector('[data-panel="vote"] .head')?.textContent ?? '').replace(/\s+/g, ' ').trim()
        new MutationObserver(() => {
          const now = read()
          if (draws.at(-1) !== now) {
            draws.push(now)
          }
        }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true })
      })
      his.release()
      // Her close is refused by the guard, which wrote nothing more: only
      // Thomas's settled close joined the log.
      assert.ok(await untilSome(his.answers, (a) => new RegExp(`${doomedId} closed on ${clock}`).test(a)), `${engine}: the post answered was the close, refused by the guard that keeps a closed motion closed: ${his.answers.join(' | ')}`)
      assert.equal(his.posts.length, 1, `${engine}: no further post left the browser`)
      assert.equal(await logged(doomedId), beforeClose + 1, `${engine}: her refused close wrote nothing; only Thomas's settled`)
      // Thomas's close was read while hers flew, so once hers ends the
      // page draws that settled close, confirmed, never the stale open
      // it predicted over (7545c480c): the screen never hides what the
      // log already decided. A refusal never draws the read it predicted
      // over: the page keeps drawing her close until the record, read
      // again at once, lands, so the motion is never drawn open after
      // the refusal; once the settled close is drawn, no later draw
      // leaves it. Every draw from the release on is watched, through
      // the settle and a second past it.
      const seen: string[] = []
      let doomedStood = await head(his.page)
      seen.push(doomedStood)
      for (let i = 0; i < 50 && !/\bpassed\b/.test(doomedStood); i++) {
        await new Promise((done) => setTimeout(done, 100))
        doomedStood = await head(his.page)
        seen.push(doomedStood)
      }
      for (let i = 0; i < 10; i++) {
        await new Promise((done) => setTimeout(done, 100))
        seen.push(await head(his.page))
      }
      const draws = await his.page.evaluate(() => (window as unknown as { draws: string[] }).draws)
      assert.ok(![...draws, ...seen].some((s) => /\bopen\b/.test(s)), `${engine}: never drawn open after the refusal: ${draws.join(' | ')}`)
      const settledAt = seen.findIndex((s) => /\bpassed\b/.test(s))
      assert.ok(settledAt >= 0 && seen.slice(settledAt).every((s) => /\bpassed\b/.test(s)), `${engine}: once the settled close is drawn, never drawn otherwise: ${seen.join(' | ')}`)
      assert.match(seen.at(-1) ?? '', /\bpassed\b/, `${engine}: still the settled close a second on: ${seen.at(-1)}`)
      assert.match(doomedStood, coopDay, `${engine}: drawn closed on the coop's day Thomas closed it, ${clock}: ${doomedStood}`)
      assert.match(doomedStood, /\bpassed\b/, `${engine}: the server counted it passed: ${doomedStood}`)
      assert.equal(await form(his.page, 'close').count(), 0, `${engine}: closed, by Thomas, the close form is gone`)
      assert.equal(await form(his.page, 'vote').count(), 0, `${engine}: closed, no stance is taken`)
      assert.equal(await his.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: the mark is superseded once the settled close is read`)
      assert.deepEqual(his.errors, [], `${engine}: Camille's page threw nothing`)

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
      // The record read again once the write stands: its state drawn as
      // the server counted it. Tightening this to a single read right
      // after `waiting` detaches (as 7545c480c would suggest) flaked here
      // in practice: the vote tally's own re-render lags the header by a
      // beat, so the old bounded wait stays.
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
