// A payslip's Approve shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture/code.md, "Immediate
// intent"). Each browser's month is prepared from its workers' approved
// time; Camille, the manager, opens her payslip of it and presses Approve
// while the page's posts are held back: the run reads approved at once,
// its approval in the activity on the coop's day the page read, its clock
// set apart from the browser's, Pay in Approve's place and the header
// pending, before anything reaches the server. Let through, it settles:
// the header idle again, the run approved on the coop's day, its approval
// reading as predicted, with no mark. The browser predicts by payslip's
// own evolve; the guard decides on the server. Run by `cella test e2e
// payrun`.
// covers: payslip

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { generateRun } from '@cella/org-graft-payslip-timesheet/api'
import * as timesheetApi from '@cella/org-timesheet/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Timesheet's commands, each called with one item, answering its write's outcome.
const generate = single(generateRun)
const approveTime = single(timesheetApi.approvePeriod)
const logTime = single(timesheetApi.logEntry)
const submitTime = single(timesheetApi.submitPeriod)

const camille = 'camille@lanterne.example'
const julien = 'julien@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? out.reason ?? '' : '')
const approvedOn = async (month: string) => (await one<{ approved: string | null }>("SELECT to_char(approved, 'YYYY-MM-DD') AS approved FROM payslip.run WHERE month = $1", [month])).approved
// The log's entries about the run: the browsers write side by side.
const logged = async (month: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE op LIKE 'payslip:run:%' AND form->>'month' = $1", [month])).n

// The server's day, and the browser's pinned a month earlier, so the
// prediction is told apart from what the browser's own day would give,
// whenever the test runs.
const clock = '2027-01-04'
const browserDay = new Date('2026-12-04T12:00:00Z')

// Each browser's run, a month of its own, as the browsers write side by
// side.
const months: Record<string, string> = { chromium: '2026-10', firefox: '2026-11', webkit: '2026-12' }

// A month's run prepared from its workers' approved time: each worker
// salaried on its first day logs an hour where they logged none, submits
// each month of theirs and has it approved, Camille's by Julien, the others' by Camille; then
// Julien prepares the run.
async function prepared(month: string) {
  const workers = (await all<{ member: string }>(`SELECT member FROM payslip.salary WHERE "from" <= $1 AND (until IS NULL OR until >= $1) GROUP BY member ORDER BY member`, [`${month}-01`])).map((r) => r.member)
  for (const m of workers) {
    if (!(await all('SELECT 1 FROM timesheet.period WHERE member = $1 AND month = $2', [m, month])).length) {
      const hour = await logTime({ member: m, day: `${month}-03`, minutes: 60, billable: false }, as(m))
      assert.equal(hour.state, 'settled', reason(hour))
    }
    for (const { circle, submitted } of await all<{ circle: string; submitted: string | null }>('SELECT circle, submitted FROM timesheet.period WHERE member = $1 AND month = $2', [m, month])) {
      if (!submitted) {
        const sent = await submitTime({ member: m, month, circle }, as(m))
        assert.equal(sent.state, 'settled', reason(sent))
      }
      const approved = await approveTime({ member: m, month, circle }, as(m === camille ? julien : camille))
      assert.equal(approved.state, 'settled', reason(approved))
    }
  }
  const run = await generate({ month }, as(julien))
  assert.equal(run.state, 'settled', reason(run))
}

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${clock}'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  for (const month of Object.values(months)) {
    await prepared(month)
  }
})

after(async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await app.end()
  await su.end()
})

// The payslip's page as `actor` sees it, every post it makes held back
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
  await page.goto(`${base}/payslips/${encodeURIComponent(id)}`)
  await hydrated(page)
  await page.locator('form[data-write="approve"] button[type="submit"]').waitFor()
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
// Where the run stands, as the payslip's Run property says after its label.
const stands = async (page: Page) => (await page.locator('[title="Run"]').first().textContent({ timeout: 2_000 }).catch(() => null))?.replace(/^\s*Run:\s*/, '').trim() ?? null
// When the activity says the run was approved, relative to the browser's day.
const approval = async (page: Page) =>
  (await page.locator('.activity li').filter({ hasText: /approved/ }).locator('time').first().textContent({ timeout: 2_000 }).catch(() => null))?.trim() ?? null
// The day the activity says the run was approved on, as its time names it.
const approvedDay = async (page: Page) =>
  (await page.locator('.activity li').filter({ hasText: /approved/ }).locator('time').first().getAttribute('datetime', { timeout: 2_000 }).catch(() => null))?.slice(0, 10) ?? null
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}

eachBrowser((engine, launch) => {
  test(`${engine}: Approve shows the run approved at once, on the coop's day; settled, the server's run stands`, async () => {
    const month = months[engine]
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const hers = await opened(browser, contexts, dev.base, camille, `${month}~${camille}`)
      assert.equal(await stands(hers.page), 'prepared', `${engine}: the ${month} run is prepared`)
      assert.equal(await approval(hers.page), null, `${engine}: no approval yet`)
      const before = await logged(month)
      await form(hers.page, 'approve').locator('button[type="submit"]').click()
      await form(hers.page, 'approve').waitFor({ state: 'detached', timeout: 2_000 })
      await form(hers.page, 'pay').waitFor({ timeout: 2_000 })
      await waiting(hers.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.equal(await stands(hers.page), 'approved', `${engine}: the run reads approved at once`)
      const predicted = await approval(hers.page)
      assert.ok(predicted, `${engine}: the activity has its approval at once`)
      assert.equal(await approvedDay(hers.page), clock, `${engine}: approved at once on the coop's day the page read, not the browser's`)
      assert.equal(await approvedOn(month), null, `${engine}: before the server has it`)
      assert.equal(await logged(month), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(hers.posts), `${engine}: the approval's post left the browser`)
      assert.equal(hers.posts.length, 1, `${engine}: one post, the approval's: ${hers.posts.join(' | ')}`)
      hers.release()
      for (let i = 0; i < 100 && (await approvedOn(month)) !== clock; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await approvedOn(month), clock, `${engine}: the write settled on the coop's day`)
      await waiting(hers.page).waitFor({ state: 'detached', timeout: 20_000 })
      // The settled run is drawn as it left the record once the header
      // goes idle again, with no flick back to the read before it
      // (7545c480c); a bounded wait for the re-read to reach the page is
      // still needed, but not a run of them.
      let stood = await stands(hers.page)
      for (let i = 0; i < 50 && stood !== 'approved'; i++) {
        await new Promise((done) => setTimeout(done, 100))
        stood = await stands(hers.page)
      }
      assert.equal(stood, 'approved', `${engine}: settled, the run approved`)
      assert.equal(await approval(hers.page), predicted, `${engine}: settled, approved on the day predicted, the coop's ${clock}, not the browser's`)
      assert.equal(await approvedDay(hers.page), clock, `${engine}: settled, approved on the coop's day`)
      assert.equal(await form(hers.page, 'approve').count(), 0, `${engine}: the server's run stands where the prediction was`)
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
