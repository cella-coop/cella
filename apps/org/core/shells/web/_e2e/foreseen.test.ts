// A verdict drawn unavailable before it is made, by its own guards, in
// every browser, on a seeded Lanterne through the dev server
// (architecture/code.md, "Immediate intent"): Sofia claims 1 200 € of Brand's
// and submits it, beyond the 1 000 € a month Hugo, Brand's lead, may
// approve. On its page Hugo, who holds approve-expense, sees Approve
// unavailable but focusable, described by expense-membership's guard's
// reason, his approvals this month and his budget, and Refuse available;
// pressed, Approve writes nothing; on Sofia's print proofs, within his
// budget, Approve is available. On the day rate motion, open until
// 9 November, Camille sees Close motion unavailable, described by
// `motion.closes`'s reason and fix. Each reason is the one the notary
// refuses the write itself with, called as the member: what the page
// judged is the notary's verdict on the same state. The page judges each
// as a dry run the notary judges and rolls back, so viewing it writes
// nothing. `SHOTS` names where its screenshots go. Run by `cella test e2e
// foreseen`.
// covers: expense expense-membership expense-transaction motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { BrowserContext, Page } from 'playwright-core'
import * as expenseApi from '@cella/org-expense/api'
import * as expenseTransactionApi from '@cella/org-graft-expense-transaction/api'
import * as motionApi from '@cella/org-motion/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Each command called with one item, answering its write's outcome.
const capture = single(expenseApi.capture)
const claim = single(expenseApi.submit)
const approve = single(expenseTransactionApi.approve)
const close = single(motionApi.close)

const su = new pg.Client()
let app: pg.Client

const shots = process.env.SHOTS ?? '.data/shots/foreseen'
const sofia = 'sofia@lanterne.example'
const hugo = 'hugo@lanterne.example'
const camille = 'camille@lanterne.example'
// Sofia's print proofs, 180 €, within Hugo's budget; the day rate motion,
// open until 9 November.
const proofs = 'ex-0001'
const motion = 'm-2026-011'

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const entries = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n
const refused = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')

// The expense beyond Hugo's budget, which `before` claims.
let beyond = ''
// What the notary answers each write, made as the member and refused.
let overBudget = ''
let early = ''

before(async () => {
  await su.connect()
  // Lanterne's day, 24 October, for the writes below and the dev server
  // alike, each connection of cella_app reading it as it connects.
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '2026-10-24'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  const out = await capture({ member: sofia, circle: 'brand', day: '2026-10-21', label: 'Press stand at the book fair', category: '606', net: 1_000_00, vat: 200_00, receipt: null }, as(sofia))
  assert.equal(out.state, 'settled', refused(out))
  beyond = (out as { value: { expense: string } }).value.expense
  const claimed = await claim({ expense: beyond }, as(sofia))
  assert.equal(claimed.state, 'settled', refused(claimed))
  // The notary's own answers, each write made and refused, so nothing
  // changes: the page must draw these words before either is pressed.
  const before = await entries()
  const approved = await approve({ expense: beyond }, as(hugo))
  overBudget = refused(approved)
  assert.equal(approved.state, 'refused', JSON.stringify(approved))
  const closed = await close({ motion }, as(camille))
  early = refused(closed)
  assert.equal(closed.state, 'refused', JSON.stringify(closed))
  assert.equal(await entries(), before, 'both writes are refused, and the log holds neither')
  assert.match(overBudget, /^the approver's approvals this month come to 120000 in minor units of EUR, beyond their approve-expense budget of 100000\. Have it approved by someone whose approve-expense budget allows it\.$/)
  assert.equal(early, `motion ${motion} is open until 2026-11-09. Close it on 2026-11-09 or after.`)
})

after(async () => {
  await app?.end()
  await su.end()
})

// A record's page as the actor sees it, `write`'s form drawn.
async function opened(context: BrowserContext, base: string, actor: string, path: string, write: string): Promise<Page> {
  await signIn(context, base, actor)
  const page = await context.newPage()
  await page.goto(`${base}${path}`)
  await button(page, write).waitFor()
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
  return page
}

const button = (page: Page, write: string) => page.locator(`form[data-write="${write}"] button[type="submit"]`)

// Whether a write reads as unavailable, and the words it is described by.
async function drawn(page: Page, write: string): Promise<{ unavailable: boolean; why: string | null; reached: boolean }> {
  const b = button(page, write)
  const described = await b.getAttribute('aria-describedby')
  return {
    unavailable: (await b.getAttribute('aria-disabled')) === 'true',
    why: described ? ((await page.locator(`[id="${described}"]`).textContent())?.trim() ?? null) : null,
    reached: !(await b.evaluate((el) => (el as HTMLButtonElement).disabled)),
  }
}

eachBrowser((engine, launch) => {
  test(`${engine}: Hugo sees Approve unavailable beyond his budget and Camille Close motion before its deadline, each in the notary's words`, async () => {
    mkdirSync(shots, { recursive: true })
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    const context = async () => {
      const c = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      contexts.push(c)
      return c
    }
    try {
      const start = await entries()
      const errors: string[] = []

      // Hugo, on the claim beyond his budget: Approve unavailable, in
      // the budget guard's words; Refuse, which spends none, available.
      const page = await opened(await context(), dev.base, hugo, `/expenses/${beyond}`, 'approve')
      page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
      assert.deepEqual(await drawn(page, 'approve'), { unavailable: true, why: overBudget, reached: true }, `${engine}: Approve reads unavailable, in the notary's words, and the keyboard reaches it`)
      assert.deepEqual(await drawn(page, 'refuse'), { unavailable: false, why: null, reached: true }, `${engine}: Refuse is Hugo's to press`)
      await button(page, 'approve').focus()
      await page.waitForFunction((id) => document.getElementById(id!)?.matches(':popover-open'), await button(page, 'approve').getAttribute('aria-describedby'))
      await page.screenshot({ path: `${shots}/approve-${engine}.png` })
      // Pressed though it reads unavailable, as a person may: nothing.
      await button(page, 'approve').click({ force: true })
      await page.waitForTimeout(500)
      assert.equal((await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [beyond])).status, 'submitted')

      // Within his budget, the print proofs: Approve available.
      const within = await opened(await context(), dev.base, hugo, `/expenses/${proofs}`, 'approve')
      assert.deepEqual(await drawn(within, 'approve'), { unavailable: false, why: null, reached: true }, `${engine}: within his budget, Approve is Hugo's to press`)

      // Camille, on the day rate motion before its deadline.
      const theirs = await opened(await context(), dev.base, camille, `/motions/${motion}`, 'close')
      theirs.on('pageerror', (e) => errors.push(`${theirs.url()}: ${e.message}`))
      assert.deepEqual(await drawn(theirs, 'close'), { unavailable: true, why: early, reached: true }, `${engine}: Close motion reads unavailable before its deadline, in the notary's words`)
      await button(theirs, 'close').focus()
      await theirs.screenshot({ path: `${shots}/close-${engine}.png` })

      assert.equal(await entries(), start, `${engine}: judging and pressing wrote nothing to the log`)
      assert.equal((await one<{ closed: string | null }>('SELECT closed::text FROM motion.motion WHERE id = $1', [motion])).closed, null)
      assert.deepEqual(errors, [], `${engine}: the pages threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
