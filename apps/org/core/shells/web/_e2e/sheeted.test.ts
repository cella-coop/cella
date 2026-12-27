// A timesheet's forms show their result at once on an entry's page, in
// every browser, on a seeded Lanterne through the dev server
// (architecture/code.md, "Immediate intent"). A worker opens an entry of their
// open October and presses Submit while the page's posts are held back:
// the month reads submitted at once, Approve in Submit's place, before
// anything reaches the server; let through, it settles, with no mark.
// Camille, the manager, then presses Approve, held the same way: approved
// at once, Approve gone, nothing yet in the log; let through, it settles
// on the coop's day, by her. The browser predicts by timesheet's own
// evolve; the guard decides on the server, and a refusal returning the
// record is the kit's, held by `predicted`.
// Run by `cella test e2e sheeted`.
// covers: timesheet

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'

// A worker per engine, each with one open October in Web, as the
// browsers run side by side; Camille approves each as manager.
const workers: Record<string, string> = {
  chromium: 'yusuf@lanterne.example',
  firefox: 'amina@lanterne.example',
  webkit: 'lea@lanterne.example',
}
const camille = 'camille@lanterne.example'

const su = new pg.Client()
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The worker's October in Web, as the server holds it.
const month = (member: string) =>
  one<{ submitted: string | null; approved: string | null; approver: string | null }>(
    "SELECT to_char(submitted, 'YYYY-MM-DD') AS submitted, to_char(approved, 'YYYY-MM-DD') AS approved, approver FROM timesheet.period WHERE member = $1 AND month = '2026-10' AND circle = 'web'",
    [member],
  )
// The log's writes on the worker's months.
const logged = async (member: string) =>
  (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'member' = $1 AND op LIKE 'timesheet:period:%'", [member])).n

// The server's day: October is over, so its months may be approved.
// The browser's is pinned six weeks later, so a date the page predicts
// is told apart from the browser's own day whenever the test runs.
const clock = '2026-11-03'
const browserDay = new Date('2026-12-15T12:00:00Z')
// How the page draws the coop's day.
const coopDay = /\b3\b.*\bNov|\bNov\b.*\b3\b/

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${clock}'`)
})

after(async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await su.end()
})

// The entry's page as `actor` sees it, every post it makes held back
// until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string, write: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[]; answers: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await context.clock.setFixedTime(browserDay)
  await signIn(context, base, actor)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write, as it leaves the browser, and each
  // post's answer as the server gave it.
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
  await page.goto(`${base}/timesheets/${id}`)
  await hydrated(page)
  await form(page, write).locator('button[type="submit"]').waitFor()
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
// The month's panel: its standing and a figure of it, as drawn.
const panel = (page: Page) => page.locator('aside[data-panel^="timesheet"]')
const standing = (page: Page, state: string) => panel(page).getByText(state, { exact: true }).waitFor({ timeout: 2_000 })
const figure = async (page: Page, label: string) =>
  ((await panel(page).locator('.stat').filter({ has: page.locator('dt', { hasText: new RegExp(`^${label}$`) }) }).locator('dd').textContent({ timeout: 2_000 })) ?? '').trim()
const press = (page: Page, write: string) => form(page, write).locator('button[type="submit"]').click()
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const mark = (page: Page) => page.getByRole('button', { name: /^Why .* was not done$/ })
// Until `some` of `list` passes, or two seconds pass.
const until = async (list: string[], some: (s: string) => boolean) => {
  for (let i = 0; i < 20 && !list.some(some); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.some(some)
}
const settled = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 200 && !(await check()); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return check()
}

eachBrowser((engine, launch) => {
  test(`${engine}: Submit and Approve show the month at once; both settle where the prediction was`, async () => {
    const worker = workers[engine]
    const { id } = await one<{ id: string }>("SELECT id::text AS id FROM timesheet.entry WHERE member = $1 AND circle = 'web' AND timesheet.month_of(day) = '2026-10' ORDER BY day LIMIT 1", [worker])
    assert.deepEqual(await month(worker), { submitted: null, approved: null, approver: null }, `${engine}: ${worker}'s October is open`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Submitted at once; settled once let through.
      const own = await opened(browser, contexts, dev.base, worker, id, 'submit')
      const before = await logged(worker)
      await press(own.page, 'submit')
      await form(own.page, 'approve').waitFor({ timeout: 2_000 })
      assert.equal(await form(own.page, 'submit').count(), 0, `${engine}: Submit gives way to Approve at once`)
      await standing(own.page, 'submitted')
      assert.match(await figure(own.page, 'Submitted'), coopDay, `${engine}: the month reads submitted at once, on the coop's day the page read`)
      assert.equal(await logged(worker), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(own.posts, () => true), `${engine}: the submission's post left the browser`)
      assert.equal((await month(worker)).submitted, null, `${engine}: before the server has it`)
      await waiting(own.page).waitFor({ timeout: 2_000 })
      own.release()
      assert.ok(await settled(async () => (await month(worker)).submitted !== null), `${engine}: the submission settled`)
      assert.equal((await month(worker)).submitted, clock)
      await waiting(own.page).waitFor({ state: 'detached', timeout: 20_000 })
      await form(own.page, 'approve').waitFor()
      assert.equal(await mark(own.page).count(), 0, `${engine}: no mark`)
      assert.deepEqual(own.errors, [], `${engine}: the worker's page threw nothing`)

      // Camille's approval: approved at once; settled once let through.
      const hers = await opened(browser, contexts, dev.base, camille, id, 'approve')
      const submitted = await logged(worker)
      await press(hers.page, 'approve')
      await form(hers.page, 'approve').waitFor({ state: 'detached', timeout: 2_000 })
      await standing(hers.page, 'approved')
      assert.match(await figure(hers.page, 'Approved'), coopDay, `${engine}: the month reads approved at once, on the coop's day the page read`)
      assert.equal(await logged(worker), submitted, `${engine}: nothing reached the log yet`)
      assert.equal((await month(worker)).approved, null, `${engine}: before the server has it`)
      hers.release()
      assert.ok(await settled(async () => (await month(worker)).approved !== null), `${engine}: the approval settled`)
      assert.deepEqual(await month(worker), { submitted: clock, approved: clock, approver: camille }, `${engine}: approved on the coop's day, by Camille`)
      await waiting(hers.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await form(hers.page, 'approve').count(), 0, `${engine}: the server's month stands where the prediction was`)
      assert.equal(await form(hers.page, 'submit').count(), 0)
      assert.equal(await mark(hers.page).count(), 0, `${engine}: no mark`)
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
