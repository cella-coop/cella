// An invoice's Mark sent shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture/code.md, "Immediate
// intent"). Julien issues an invoice, and on its page presses Mark sent
// while the page's posts are held back: the invoice reads sent at once,
// on the coop's day the page read, its clock set apart from the
// browser's, Mark sent gone and the header pending, before anything
// reaches the server. Let through, it settles: the header idle again,
// the invoice still sent on that day, with no mark. The browser predicts
// by invoice's own evolve; the guard decides on the server. Run by
// `cella test e2e sent`.
// covers: invoice

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as invoiceTransactionApi from '@cella/org-graft-invoice-transaction/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Transaction's posting grafts' commands, each called with one item,
// answering its write's outcome.
const issue = single(invoiceTransactionApi.issue)

const julien = 'julien@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const sentOn = async (id: string) => (await one<{ sent: string | null }>("SELECT to_char(sent, 'YYYY-MM-DD') AS sent FROM invoice.invoice WHERE id = $1", [id])).sent
// The log's entries about the invoice: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'invoice' = $1", [id])).n

// The server's day, and the browser's pinned a month later, so the
// prediction is told apart from what the browser's own day would give,
// whenever the test runs.
const clock = '2026-10-24'
const browserDay = new Date('2026-11-24T12:00:00Z')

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

// Julien's invoice, by its id: one issue at a time, each the next of its
// series, as the browsers run side by side over one connection.
let issuing: Promise<unknown> = Promise.resolve()
const issued = (label: string): Promise<string> => {
  const made = issuing.then(() => make(label))
  issuing = made.catch(() => {})
  return made
}
async function make(label: string): Promise<string> {
  const i = await issue({
    series: 'F-2026',
    bill_to: 'Maison Ferrand',
    bill_address: '16 avenue Jean-Jaurès\n93500 Pantin',
    label,
    lines: [{ description: 'Proofs', quantity: '1', unit_price: 180_00, vat_rate: 2000 }],
  }, as(julien))
  assert.equal(i.state, 'settled', `${label} is issued`)
  return i.state === 'settled' ? i.value.invoice : ''
}

// The invoice's page as `actor` sees it, every post it makes held back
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
  await page.goto(`${base}/invoices/${id}`)
  await hydrated(page)
  await page.locator('form[data-write="send"] button[type="submit"]').waitFor()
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
// What the invoice's Sent property says.
const sent = async (page: Page) => (await page.locator('[title="Sent"]').first().textContent({ timeout: 2_000 }).catch(() => null))?.trim() ?? null
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}

eachBrowser((engine, launch) => {
  test(`${engine}: Mark sent shows the invoice sent at once, on the coop's day; settled, the server's invoice stands`, async () => {
    const id = await issued(`Proofs, ${engine}`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const his = await opened(browser, contexts, dev.base, julien, id)
      const before = await logged(id)
      await form(his.page, 'send').locator('button[type="submit"]').click()
      await form(his.page, 'send').waitFor({ state: 'detached', timeout: 2_000 })
      // Pending, though it draws nothing now Mark sent is gone.
      await waiting(his.page).waitFor({ state: 'attached', timeout: 2_000 })
      const predicted = await sent(his.page)
      assert.match(predicted ?? '', /\b24\b.*\bOct|\bOct\b.*\b24\b/, `${engine}: the invoice reads sent on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      assert.equal(await sentOn(id), null, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(his.posts), `${engine}: the send's post left the browser`)
      assert.equal(his.posts.length, 1, `${engine}: one post, the send's: ${his.posts.join(' | ')}`)
      his.release()
      for (let i = 0; i < 100 && (await sentOn(id)) !== clock; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await sentOn(id), clock, `${engine}: the write settled on the coop's day`)
      await waiting(his.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await sent(his.page), predicted, `${engine}: settled, sent on the same day, ${clock}`)
      assert.equal(await form(his.page, 'send').count(), 0, `${engine}: the server's invoice stands where the prediction was`)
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
