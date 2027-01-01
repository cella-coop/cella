// A distribution's Approve and Distribute show their result at once, in
// every browser, on a seeded Lanterne through the dev server
// (architecture/code.md, "Immediate intent"), the org's day the 5th of
// the month after the books' last, 5 January 2027 where they run to
// December 2026.
// Camille opens the 2025 distribution, a draft, and presses Approve while
// the page's posts are held back: its state reads approved at once,
// before anything reaches the log. With a month of 2025 staged open, let
// through, the approval is refused, and the distribution returns to
// draft with the guard's reason. In the first browser Approve then
// settles with no mark, its posting, which follows it, refused as
// that month is not open, so the split stands approved and Distribute
// is offered. In each browser Distribute held back reads distributed at
// once and, refused as the month is not open, returns to approved with
// the reason; the month opened, Distribute settles in the first browser
// with no mark. The browser predicts by returns' own evolve; the guards
// decide on the server. Run by `cella test e2e distributed`.
// covers: returns
// browsers: one at a time: the browsers share the one 2025 split, which is approved and distributed once

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as accountApi from '@cella/org-account/api'
import { single, type Deps } from '@cella/org-db'
import { browsers, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

const camille = 'camille@lanterne.example'
const julien = 'julien@lanterne.example'
// The month after the books' last, which the fixture leaves unopened,
// and the org's day, its 5th.
let month = ''
let clock = ''
const open = single(accountApi.openPeriod)

const su = new pg.Client()
let app: pg.Client
let dev: Awaited<ReturnType<typeof serve>>
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The 2025 split as the server holds it.
const held = () => one<{ approved: string | null; distributed: string | null }>("SELECT to_char(approved, 'YYYY-MM-DD') AS approved, to_char(distributed, 'YYYY-MM-DD') AS distributed FROM returns.distribution WHERE id = '2025'")
// The log's entries about the 2025 split.
const logged = async () => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE op LIKE 'returns:distribution:%' AND form->>'distribution' = '2025'")).n

before(async () => {
  await su.connect()
  ;({ month, clock } = await one<{ month: string; clock: string }>(
    `SELECT to_char(to_date(max(month), 'YYYY-MM') + interval '1 month', 'YYYY-MM') AS month, to_char(to_date(max(month), 'YYYY-MM') + interval '1 month 4 days', 'YYYY-MM-DD') AS clock FROM account.period`,
  ))
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${clock}'`)
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
  dev = await serve()
})

after(async () => {
  await dev.stop()
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} RESET cella.clock`)
  await app.end()
  await su.end()
})

// A month of 2025 open, or gone again, staged around the notary as only a
// superuser may, so the log folds as it stood: the approval's guard reads
// every month of its year closed.
async function opened2025(on: boolean) {
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query('SET LOCAL session_replication_role = replica')
  await su.query(on ? "INSERT INTO account.period (month) VALUES ('2025-12')" : "DELETE FROM account.period WHERE month = '2025-12'")
  await su.query('COMMIT')
}

// The 2025 distribution's page as Camille sees it in `browser`, every
// post it makes held back from `hold` until `release` lets it through.
async function page(browser: Browser, contexts: BrowserContext[]) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await signIn(context, dev.base, camille)
  const p = await context.newPage()
  const errors: string[] = []
  p.on('pageerror', (e) => errors.push(`${p.url()}: ${e.message}`))
  // Every post of a form's write the page sends, as it leaves the browser.
  const posts: string[] = []
  p.on('request', (r) => {
    if (r.method() === 'POST' && /\/write$/.test(new URL(r.url()).pathname)) {
      posts.push(decodeURIComponent(r.url()))
    }
  })
  await p.goto(`${dev.base}/distributions/2025`)
  await hydrated(p)
  let gate: Promise<void> = Promise.resolve()
  let release = () => {}
  const hold = () => {
    gate = new Promise<void>((done) => (release = done))
  }
  await p.route('**/*', async (route) => {
    if (route.request().method() === 'POST') {
      await gate
    }
    await route.continue()
  })
  return { page: p, hold, release: () => release(), errors, posts }
}

const form = (p: Page, write: string) => p.locator(`form[data-write="${write}"]`)
// Where the split stands, as its State property says after its label.
const stands = async (p: Page) => (await p.locator('[title="State"]').first().textContent({ timeout: 2_000 }).catch(() => null))?.replace(/^\s*State:\s*/, '').trim() ?? null
// The header's writes, pending while the record's write waits.
const waiting = (p: Page) => p.locator('[data-run][aria-busy="true"]')
const until = async (ok: () => Promise<boolean>, tries = 100) => {
  for (let i = 0; i < tries && !(await ok()); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return ok()
}

// `drive` on the page in each of `engines`, one after another.
async function each(engines: ReturnType<typeof browsers>, drive: (engine: string, p: Awaited<ReturnType<typeof page>>) => Promise<void>) {
  for (const [engine, launch] of engines) {
    const browser = await launch()
    const contexts: BrowserContext[] = []
    try {
      const p = await page(browser, contexts)
      await drive(engine, p)
      assert.deepEqual(p.errors, [], `${engine}: the page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await browser.close()
    }
  }
}

// Presses the form's submit, the page's posts held back, and waits for
// its post to leave the browser.
async function press(p: Awaited<ReturnType<typeof page>>, write: string, engine: string) {
  p.hold()
  const sent = p.posts.length
  await form(p.page, write).locator('button[type="submit"]').click()
  assert.ok(await until(async () => p.posts.length > sent, 20), `${engine}: ${write}'s post left the browser`)
}

test('Approve shows the split approved at once in each browser; refused, it returns to draft with the reason', async () => {
  assert.deepEqual(await held(), { approved: null, distributed: null }, 'the 2025 split is a draft')
  await each(browsers(), async (engine, p) => {
    assert.equal(await stands(p.page), 'draft', `${engine}: the split reads draft`)
    const before = await logged()
    await press(p, 'approve', engine)
    assert.ok(await until(async () => (await stands(p.page)) === 'approved', 20), `${engine}: the split reads approved at once`)
    assert.deepEqual(await held(), { approved: null, distributed: null }, `${engine}: before the server has it`)
    assert.equal(await logged(), before, `${engine}: nothing reached the log yet`)
    await opened2025(true)
    try {
      p.release()
      await p.page.getByText(/2025 has a period still open: 2025-12/).first().waitFor({ state: 'attached', timeout: 20_000 })
      assert.ok(await until(async () => (await stands(p.page)) === 'draft'), `${engine}: refused, the split returns to draft`)
      assert.deepEqual(await held(), { approved: null, distributed: null }, `${engine}: the server's split unchanged`)
      assert.equal(await logged(), before, `${engine}: the refusal reached no log`)
    } finally {
      await opened2025(false)
    }
  })
})

test('Approve let through settles in the first browser, the server\'s approval standing with no mark, its posting refused as its month is not open', async () => {
  await each(browsers().slice(0, 1), async (engine, p) => {
    await press(p, 'approve', engine)
    assert.ok(await until(async () => (await stands(p.page)) === 'approved', 20), `${engine}: the split reads approved at once`)
    p.release()
    assert.ok(await until(async () => (await held()).approved === clock), `${engine}: the approval settled on the org's day`)
    await waiting(p.page).waitFor({ state: 'detached', timeout: 20_000 })
    await form(p.page, 'distribute').waitFor({ timeout: 20_000 })
    assert.equal(await stands(p.page), 'approved', `${engine}: settled, the server's approval stands where the prediction was`)
    assert.equal((await held()).distributed, null, `${engine}: its posting refused, as its month is not open`)
    assert.equal(await p.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
  })
})

test('Distribute shows the split distributed at once in each browser; refused as the month is not open, it returns to approved with the reason', async () => {
  assert.deepEqual(await held(), { approved: clock, distributed: null }, 'the 2025 split is approved')
  await each(browsers(), async (engine, p) => {
    await form(p.page, 'distribute').waitFor({ timeout: 20_000 })
    assert.equal(await stands(p.page), 'approved', `${engine}: the split reads approved`)
    const before = await logged()
    await form(p.page, 'distribute').getByLabel('Decided by').fill('m-2026-006')
    await press(p, 'distribute', engine)
    assert.ok(await until(async () => (await stands(p.page)) === 'distributed', 20), `${engine}: the split reads distributed at once`)
    assert.equal((await held()).distributed, null, `${engine}: before the server has it`)
    assert.equal(await logged(), before, `${engine}: nothing reached the log yet`)
    p.release()
    await p.page.getByText(new RegExp(`is dated ${clock}, in no period of the books`)).first().waitFor({ state: 'attached', timeout: 20_000 })
    assert.ok(await until(async () => (await stands(p.page)) === 'approved'), `${engine}: refused, the split returns to approved`)
    assert.equal((await held()).distributed, null, `${engine}: the server's split unchanged`)
    assert.equal(await logged(), before, `${engine}: the refusal reached no log`)
  })
})

test('the month opened, Distribute settles in the first browser, the server\'s distribution standing with no mark', async () => {
  const opening = await open({ month }, as(julien))
  assert.equal(opening.state, 'settled', (opening as { reason?: string }).reason)
  await each(browsers().slice(0, 1), async (engine, p) => {
    await form(p.page, 'distribute').getByLabel('Decided by').fill('m-2026-006')
    await press(p, 'distribute', engine)
    assert.ok(await until(async () => (await stands(p.page)) === 'distributed', 20), `${engine}: the split reads distributed at once`)
    p.release()
    assert.ok(await until(async () => (await held()).distributed === clock), `${engine}: the distribution settled on the org's day`)
    await waiting(p.page).waitFor({ state: 'detached', timeout: 20_000 })
    await form(p.page, 'distribute').waitFor({ state: 'detached', timeout: 20_000 })
    assert.equal(await stands(p.page), 'distributed', `${engine}: settled, the server's distribution stands where the prediction was`)
    assert.equal(await p.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
  })
})
