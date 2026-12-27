// An expense draft is edited in place from its page, in every browser,
// on a seeded Lanterne through the dev server (expense's index.md,
// "Lifecycle" and "Shell"). Sofia claims a small expense for Brand, a
// draft. Its page draws her its Draft, a form of the claim's fields
// filled with what the draft holds; Hugo, not its claimant, finds none.
// She types a new label and new amounts and presses Change draft while the
// page's posts are held back: the page's title and its Claim read them at
// once, nothing yet in the log. Let through, the edit settles, the header
// idle again with no mark, the server's draft holding the label and the
// amounts she typed, still a draft. Read again, the page shows them and
// its Draft holds them. Once she submits it, the page draws no Draft. The
// browser predicts by expense's own evolve; the server decides by it and
// its guard. Run by `cella test e2e edited`.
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
const submit = single(expenseApi.submit)

const hugo = 'hugo@lanterne.example'
const sofia = 'sofia@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The draft as the server holds it: its label, its amounts in minor units
// and its status.
const held = async (id: string) =>
  await one<{ label: string; net: string; vat: string | null; status: string }>(
    'SELECT label, cella.minor(net)::text AS net, cella.minor(vat)::text AS vat, status FROM expense.expense WHERE id = $1',
    [id],
  )
// The log's entries about the expense: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'expense' = $1", [id])).n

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

// Sofia's claim for Brand, a draft of 10,00 € and 2,00 € of VAT, by its
// id: one claim at a time, as the browsers run side by side over one
// connection.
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
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await signIn(context, base, actor)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  const posts: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/write$/.test(new URL(r.url()).pathname)) {
      posts.push(decodeURIComponent(r.url()))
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
  return { page, release, errors, posts }
}

const form = (page: Page, write: string) => page.locator(`form[data-write="${write}"]`)
const field = (page: Page, label: string) => form(page, 'update').getByLabel(label, { exact: false }).first()
const title = async (page: Page) => ((await page.locator('h1').first().textContent()) ?? '').trim()
// The Claim panel's total, 48,00 € the French way.
const claimed = (page: Page) => page.getByText(/48,00\s€/).first()
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}
const settled = async <T>(read: () => Promise<T>, done: (v: T) => boolean) => {
  for (let i = 0; i < 100 && !done(await read()); i++) {
    await new Promise((r) => setTimeout(r, 100))
  }
  return read()
}

eachBrowser((engine, launch) => {
  test(`${engine}: a draft's claimant edits it in place, the page showing the edit at once; settled, the server's draft holds it and a submitted claim draws no Draft`, async () => {
    const id = await drafted(`Proofs, ${engine}`)
    const label = `Proofs and cutting dies, ${engine}`
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Hugo, not its claimant, finds no Draft.
      const his = await opened(browser, contexts, dev.base, hugo, id)
      assert.equal(await form(his.page, 'update').count(), 0, `${engine}: no Draft for anyone but its claimant`)

      // Sofia's Draft holds what the draft holds.
      const hers = await opened(browser, contexts, dev.base, sofia, id)
      await form(hers.page, 'update').waitFor({ timeout: 5_000 })
      assert.equal(await field(hers.page, 'What for').inputValue(), `Proofs, ${engine}`, `${engine}: the Draft is filled with the draft's label`)
      assert.equal(await field(hers.page, 'Amount before VAT').inputValue(), '10.00', `${engine}: and its amount`)

      // Edited and saved while its post is held back: shown at once.
      const before = await logged(id)
      await field(hers.page, 'What for').fill(label)
      await field(hers.page, 'Amount before VAT').fill('40')
      await field(hers.page, 'Deductible VAT').fill('8,00')
      await hers.page.getByRole('button', { name: 'Change draft' }).click()
      await claimed(hers.page).waitFor({ timeout: 2_000 })
      assert.equal(await title(hers.page), label, `${engine}: the title reads the label typed at once`)
      await waiting(hers.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(hers.posts), `${engine}: the edit's post left the browser`)
      assert.equal(hers.posts.length, 1, `${engine}: one post, the edit's: ${hers.posts.join(' | ')}`)

      // Let through, it settles as shown, the draft still a draft.
      hers.release()
      const stood = await settled(() => held(id), (h) => h.net === '4000')
      assert.deepEqual(stood, { label, net: '4000', vat: '800', status: 'draft' }, `${engine}: the server's draft holds the edit`)
      await waiting(hers.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await title(hers.page), label, `${engine}: settled, the same title`)
      assert.ok(await claimed(hers.page).isVisible(), `${engine}: settled, the same total`)
      assert.equal(await hers.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark on Change draft`)
      assert.deepEqual(hers.errors, [], `${engine}: the page threw nothing`)

      // Read again, the edit stands, and the Draft holds it.
      const again = await opened(browser, contexts, dev.base, sofia, id)
      assert.equal(await title(again.page), label, `${engine}: read again, the label stands`)
      assert.ok(await claimed(again.page).isVisible(), `${engine}: and the total`)
      assert.equal(await field(again.page, 'Amount before VAT').inputValue(), '40.00', `${engine}: the Draft holds the amount`)
      again.release()

      // Submitted, the claim draws no Draft.
      const s = await submit({ expense: id }, as(sofia))
      assert.equal(s.state, 'settled', `${engine}: the draft is submitted`)
      const page = await contexts[1].newPage()
      await page.goto(`${dev.base}/expenses/${id}`)
      await hydrated(page)
      await page.getByText(/^Submitted on /).first().waitFor({ timeout: 5_000 })
      assert.equal(await form(page, 'update').count(), 0, `${engine}: a submitted claim draws no Draft`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
