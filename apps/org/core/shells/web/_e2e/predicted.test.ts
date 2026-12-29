// An expense's form shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture/code.md, "Immediate
// intent"). Sofia claims a small expense for Brand, a draft. Hugo, who
// is not its member, presses its Submit while the page's posts are held
// back: the expense reads submitted at once, Approve and Refuse in its
// header, before anything reaches the server; he presses Approve on it, a
// verdict, which predicts nothing: its button pending behind the
// submission, the expense never drawn approved. Let through, its rule
// refuses the submission, a member submitting only their own; the
// approval made on it is never sent, and the page returns to the draft,
// Submit carrying a mark whose tooltip gives the rule's reason.
// Sofia then presses Submit, held back the same way: submitted at once
// on the coop's day the page read, its clock set apart from the
// browser's, the header pending, the record drawn as unconfirmed and
// said to be saving, nothing yet in the log; let through, it settles,
// the header idle again, the record confirmed and said saved once its
// read lands, and its Claim still saying that day, with no mark; Hugo's
// refusal is never said saved. The browser predicts by expense's own
// evolve; the server decides by it and its guard. Run by `cella test e2e
// predicted`.
// covers: expense

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as expenseApi from '@cella/org-expense/api'
import { type Deps, single } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Expense's commands, each called with one item, answering its write's outcome.
const capture = single(expenseApi.capture)

const hugo = 'hugo@lanterne.example'
const sofia = 'sofia@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const status = async (id: string) => (await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [id])).status
// The log's entries about the expense: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'expense' = $1", [id])).n

// The server's day, which the browser's is not, so what the server
// settles is told apart from what the browser predicted.
const clock = '2026-10-24'

before(async () => {
  await su.connect()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${clock}'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await app.end()
  await su.end()
})

// Sofia's claim for Brand, a draft, by its id: one claim at a time, as
// the browsers run side by side over one connection.
let claiming: Promise<unknown> = Promise.resolve()
const drafted = (label: string): Promise<string> => {
  const made = claiming.then(() => draft(label))
  claiming = made.catch(() => {})
  return made
}
async function draft(label: string): Promise<string> {
  const c = await capture({ member: sofia, day: '2026-10-23', label, category: '606', net: 10_00, vat: 2_00, receipt: null, circle: 'brand' }, as(sofia))
  assert.equal(c.state, 'settled', `${label} is claimed`)
  return c.state === 'settled' ? c.value.expense : ''
}

// The expense's page as `actor` sees it, every post it makes held back
// until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[]; answers: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await signIn(context, base, actor)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write the page sends (the shell's `write`,
  // not its presence's), by its address, as it leaves the browser;
  // and each post's answer as the server gave it, which names the write
  // it answers. A multipart body is not exposed by every engine (WebKit's
  // reads empty), an answer is.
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
  await page.goto(`${base}/expenses/${id}`)
  await hydrated(page)
  await page.locator('form[data-write="submit"] button[type="submit"]').waitFor()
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
// What the Claim panel says of the submission: "Submitted on <day>, …".
const submittedOn = async (page: Page) => (await page.getByText(/^Submitted on /).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim() ?? null
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
// The record drawn as its write predicts it, not yet read back, past 100 ms.
const unconfirmed = (page: Page) => page.locator('[data-unconfirmed][aria-busy="true"]')
// The record read back: nothing drawn as unconfirmed, paced or not.
const confirmed = (page: Page) => page.locator('[data-unconfirmed]').first().waitFor({ state: 'detached', timeout: 20_000 })
// What the page says of it to a screen reader.
const said = async (page: Page) => ((await page.getByRole('status').filter({ hasText: /^(Saving…|Saved)$/ }).first().textContent({ timeout: 2_000 }).catch(() => null)) ?? '').trim()
// Until `some` of `list` passes, or two seconds pass: the events that
// fill it come apart from the page's own drawing.
const until = async (list: string[], some: (s: string) => boolean) => {
  for (let i = 0; i < 20 && !list.some(some); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.some(some)
}

eachBrowser((engine, launch) => {
  test(`${engine}: Submit shows the expense submitted at once; refused, it returns to the draft saying why; settled, the server's expense stands`, async () => {
    const id = await drafted(`Proofs, ${engine}`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Hugo, not its member: submitted at once, refused once let through.
      const his = await opened(browser, contexts, dev.base, hugo, id)
      const before = await logged(id)
      await form(his.page, 'submit').locator('button[type="submit"]').click()
      await form(his.page, 'approve').waitFor({ timeout: 2_000 })
      await form(his.page, 'refuse').waitFor({ timeout: 2_000 })
      assert.equal(await form(his.page, 'submit').count(), 0, `${engine}: Submit gives way to the next writes at once`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(his.posts, () => true), `${engine}: the submission's post left the browser`)
      assert.equal(his.posts.length, 1, `${engine}: one post, the submission's, while it is held: ${his.posts.join(' | ')}`)
      // Approve, a verdict, pressed on the submission predicted: it waits
      // behind it, its button pending, predicting no approval.
      await form(his.page, 'approve').locator('button[type="submit"]').click()
      await form(his.page, 'approve').locator('button[type="submit"][aria-busy="true"]').waitFor({ timeout: 2_000 })
      assert.equal(await form(his.page, 'reimburse').count(), 0, `${engine}: no approval is predicted, so no Reimburse is drawn`)
      assert.equal(await form(his.page, 'approve').count(), 1, `${engine}: Approve stays, pending`)
      assert.equal(await status(id), 'draft')
      his.release()
      const mark = form(his.page, 'submit').getByRole('button', { name: 'Why Submit was not done' })
      await mark.waitFor({ timeout: 20_000 })
      assert.equal(await form(his.page, 'approve').count(), 0, `${engine}: refused, the draft is shown again`)
      assert.equal(await form(his.page, 'reimburse').count(), 0, `${engine}: the approval made on it went with it`)
      const tip = his.page.locator(`[id="${await mark.getAttribute('aria-describedby')}"]`)
      assert.equal(await tip.getAttribute('role'), 'tooltip')
      await mark.focus()
      await tip.waitFor({ timeout: 2_000 })
      assert.match((await tip.textContent()) ?? '', new RegExp(`^Not done: ${id} is another member's expense, and a member claims, edits and submits only their own\. Sign in as the member who spent it\.$`), `${engine}: the rule's reason`)
      assert.equal(await status(id), 'draft')
      assert.equal(await logged(id), before, `${engine}: the refusal wrote nothing, and the approval behind it was never sent`)
      assert.ok(await until(his.answers, (a) => /is another member's expense/.test(a)), `${engine}: the post answered was the submission, refused by its rule: ${his.answers.join(' | ')}`)
      assert.equal(his.posts.length, 1, `${engine}: no post of the approval left the browser`)
      await confirmed(his.page)
      assert.notEqual(await said(his.page), 'Saved', `${engine}: a refusal is never said saved`)
      assert.deepEqual(his.errors, [], `${engine}: Hugo's page threw nothing`)

      // Sofia, its member: submitted at once, settled once let through.
      const hers = await opened(browser, contexts, dev.base, sofia, id)
      await form(hers.page, 'submit').locator('button[type="submit"]').click()
      await form(hers.page, 'approve').waitFor({ timeout: 2_000 })
      assert.equal(await form(hers.page, 'submit').count(), 0, `${engine}: submitted at once`)
      assert.equal(await status(id), 'draft', `${engine}: before the server has it`)
      await waiting(hers.page).waitFor({ timeout: 2_000 })
      await unconfirmed(hers.page).first().waitFor({ timeout: 2_000 })
      assert.equal(await said(hers.page), 'Saving…', `${engine}: the prediction is said to be saving, never as what the log holds`)
      const predicted = await submittedOn(hers.page)
      assert.match(predicted ?? '', /\b24\b.*\bOct|\bOct\b.*\b24\b/, `${engine}: the Claim says it was submitted on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      hers.release()
      for (let i = 0; i < 100 && (await status(id)) !== 'submitted'; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await status(id), 'submitted', `${engine}: the write settled`)
      await waiting(hers.page).waitFor({ state: 'detached', timeout: 20_000 })
      await confirmed(hers.page)
      assert.equal(await said(hers.page), 'Saved', `${engine}: once the read the write brought lands, it is said saved`)
      assert.equal(await submittedOn(hers.page), predicted, `${engine}: settled, submitted on the same day, ${clock}`)
      await form(hers.page, 'approve').waitFor()
      assert.equal(await form(hers.page, 'submit').count(), 0, `${engine}: the server's expense stands where the prediction was`)
      assert.equal(await hers.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(hers.errors, [], `${engine}: Sofia's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
