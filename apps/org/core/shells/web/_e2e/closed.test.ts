// A period's Close the month shows its result at once, in every browser,
// on a seeded Lanterne through the dev server (architecture/code.md,
// "Immediate intent"). Julien, as finance, presses Close the month on the
// earliest month still open while the page's posts are held back: its
// State reads closed and its Closed on the coop's day the page read at
// once, the browser's clock pinned a month apart, Close the month gone
// and the header pending, before anything reaches the server. Let
// through, it settles: the header idle again, the period closed on that
// same day, with no mark. The months close in order, so the browsers
// take them one after another, each the earliest still open. The browser
// predicts by account's own evolve; the guard decides on the server. Run
// by `cella test e2e closed`.
// covers: account

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

const julien = 'julien@lanterne.example'

const su = new pg.Client()
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const closedOn = async (month: string) => (await one<{ closed: string | null }>("SELECT to_char(closed, 'YYYY-MM-DD') AS closed FROM account.period WHERE month = $1", [month])).closed
// The earliest month the books hold open, the one a close may take next.
const earliest = async () => (await one<{ month: string }>("SELECT min(month) AS month FROM account.period WHERE closed IS NULL AND month < '2027'")).month
const logged = async () => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE op = 'account:period:close'")).n

// The server's day, after Lanterne's open months of 2026 have ended, and
// the browser's pinned a month later, so the prediction is told apart
// from what the browser's own day would give, whenever the test runs.
const clock = '2027-01-05'
const browserDay = new Date('2027-02-05T12:00:00Z')

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${clock}'`)
})

after(async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await su.end()
})

// One close at a time: a month closes only after the one before it, so
// each browser waits for the one before to settle and takes the next.
let turn: Promise<unknown> = Promise.resolve()
const inTurn = async <T>(run: () => Promise<T>): Promise<T> => {
  const mine = turn.then(run)
  turn = mine.catch(() => {})
  return mine
}

// The period's page as `actor` sees it, every post it makes held back
// until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, month: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[] }> {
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
  await page.goto(`${base}/periods/${month}`)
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
// What the period's State and Closed on properties say.
const property = async (page: Page, label: string) => (await page.locator(`[title="${label}"]`).first().textContent({ timeout: 2_000 }).catch(() => null))?.replace(/\s+/g, ' ').trim() ?? null
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}
const coopDay = /\b5\b.*\bJan|\bJan\b.*\b5\b/

eachBrowser((engine, launch) => {
  test(`${engine}: Close the month shows the period closed at once, on the coop's day; settled, the server's period stands`, async () => {
    await inTurn(async () => {
      const month = await earliest()
      assert.ok(month, `${engine}: a month of 2026 is still open`)
      const browser = await launch()
      const dev = await serve()
      const contexts: BrowserContext[] = []
      try {
        const his = await opened(browser, contexts, dev.base, julien, month)
        assert.match((await property(his.page, 'State')) ?? '', /\bopen\b/, `${engine}: ${month} open as read`)
        const before = await logged()
        await form(his.page, 'close').locator('button[type="submit"]').click()
        await form(his.page, 'close').waitFor({ state: 'detached', timeout: 2_000 })
        // Pending, though it draws nothing now Close the month is gone.
        await waiting(his.page).waitFor({ state: 'attached', timeout: 2_000 })
        assert.match((await property(his.page, 'State')) ?? '', /\bclosed\b/, `${engine}: ${month} reads closed at once`)
        const predicted = await property(his.page, 'Closed on')
        assert.match(predicted ?? '', coopDay, `${engine}: ${month} reads closed on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
        assert.equal(await closedOn(month), null, `${engine}: before the server has it`)
        assert.equal(await logged(), before, `${engine}: nothing reached the log yet`)
        assert.ok(await until(his.posts), `${engine}: the close's post left the browser`)
        assert.equal(his.posts.length, 1, `${engine}: one post, the close's: ${his.posts.join(' | ')}`)
        his.release()
        for (let i = 0; i < 100 && (await closedOn(month)) !== clock; i++) {
          await new Promise((done) => setTimeout(done, 100))
        }
        assert.equal(await closedOn(month), clock, `${engine}: the write settled on the coop's day`)
        await waiting(his.page).waitFor({ state: 'detached', timeout: 20_000 })
        assert.match((await property(his.page, 'State')) ?? '', /\bclosed\b/, `${engine}: settled, ${month} closed`)
        assert.equal(await property(his.page, 'Closed on'), predicted, `${engine}: settled, closed on the same day, ${clock}`)
        assert.equal(await form(his.page, 'close').count(), 0, `${engine}: the server's period stands where the prediction was`)
        assert.equal(await his.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
        assert.deepEqual(his.errors, [], `${engine}: Julien's page threw nothing`)
      } finally {
        for (const c of contexts) {
          await c.close()
        }
        await dev.stop()
        await browser.close()
      }
    })
  })
})
