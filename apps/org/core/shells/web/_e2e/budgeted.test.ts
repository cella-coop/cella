// A project's Set budget and Complete show their result at once, in every
// browser, on a seeded Lanterne through the dev server (architecture/code.md,
// "Immediate intent"): the project's page predicts each from its form's
// fields. Hugo starts a project of Brand's with two milestones, and on
// its Budget tab types an amount and presses Set budget while the page's
// posts are held back: the budget's figure reads that amount at once,
// before anything reaches the server. On its Milestones tab he presses
// Complete, the first milestone chosen, with its post held back: the
// milestone reads done at once, on the coop's day the page read, the
// browser's clock set to another day. Let through, each settles the
// same, the header idle again, with no mark. The browser predicts by
// project's own evolve; the guard decides on the server. Run by `cella
// test e2e budgeted`.
// covers: project

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as projectApi from '@cella/org-project/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Project's commands, each called with one item, answering its write's outcome.
const create = single(projectApi.create)
const add = single(projectApi.addMilestone)

const hugo = 'hugo@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The budget the server holds, in minor units, and the day its first milestone was completed.
const budgetOf = async (id: string) => (await one<{ budget: string | null }>('SELECT cella.minor(budget)::text AS budget FROM project.project WHERE id = $1', [id])).budget
const completedOn = async (id: string) => (await one<{ completed: string | null }>("SELECT to_char(completed, 'YYYY-MM-DD') AS completed FROM project.milestone WHERE project = $1 AND n = 1", [id])).completed
// The log's entries about the project: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'project' = $1", [id])).n

// The server's day, and the browser's, apart from it, so what the page
// predicts on the coop's day is told apart from the browser's own.
const clock = '2026-10-24'
const browserDay = new Date('2026-10-27T12:00:00Z')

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

// Hugo's project, by its id: one at a time, as the browsers run side by
// side over one connection.
let making: Promise<unknown> = Promise.resolve()
const made = (id: string, title: string): Promise<string> => {
  const m = making.then(() => make(id, title))
  making = m.catch(() => {})
  return m
}
async function make(id: string, title: string): Promise<string> {
  const p = await create({ id, title, circle: 'brand', summary: 'A label range' }, as(hugo))
  assert.equal(p.state, 'settled', `${title} is started`)
  for (const milestone of ['Proofs approved', 'Labels printed']) {
    const m = await add({ project: id, title: milestone }, as(hugo))
    assert.equal(m.state, 'settled', `${title}: ${milestone} is added`)
  }
  return p.state === 'settled' ? p.value.project : ''
}

// The project's `tab` as `actor` sees it, the browser's clock on its own
// day, every post it makes held back until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string, tab: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[] }> {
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
  await page.goto(`${base}/projects/${id}?tab=${tab}`)
  await hydrated(page)
  await page.locator('form[data-write="archive"] button[type="submit"]').waitFor()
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
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}
const settled = async (read: () => Promise<string | null>, want: string) => {
  for (let i = 0; i < 100 && (await read()) !== want; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return read()
}
// The budget's figure as the page draws it, 12 500,00 € the French way.
const figure = (page: Page) => page.getByText(/12\s500,00\s€/).first()
// The milestones table's row of the first.
const row = (page: Page) => page.locator('tr', { hasText: 'Proofs approved' }).first()
const rowText = async (page: Page) => ((await row(page).textContent({ timeout: 2_000 })) ?? '').replace(/\s+/g, ' ')

eachBrowser((engine, launch) => {
  test(`${engine}: Set budget and Complete show their result at once, from their forms' fields; settled, the server's project stands the same`, async () => {
    const id = await made(`budgeted-${engine}`, `Terres d'Oc, cases, ${engine}`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Set budget, its amount typed.
      const budget = await opened(browser, contexts, dev.base, hugo, id, 'budget')
      const before = await logged(id)
      assert.equal(await figure(budget.page).count(), 0, `${engine}: no budget before`)
      await form(budget.page, 'budget').locator('input').first().fill('12 500')
      await form(budget.page, 'budget').locator('button[type="submit"]').click()
      await figure(budget.page).waitFor({ timeout: 2_000 })
      await waiting(budget.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.equal(await budgetOf(id), null, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(budget.posts), `${engine}: the budget's post left the browser`)
      assert.equal(budget.posts.length, 1, `${engine}: one post, the budget's: ${budget.posts.join(' | ')}`)
      budget.release()
      assert.equal(await settled(() => budgetOf(id), '1250000'), '1250000', `${engine}: the budget settled as predicted, in minor units`)
      await waiting(budget.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.ok(await figure(budget.page).isVisible(), `${engine}: settled, the same figure`)
      assert.equal(await budget.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark on Set budget`)
      assert.deepEqual(budget.errors, [], `${engine}: the Budget tab threw nothing`)

      // Complete, the first milestone chosen.
      const done = await opened(browser, contexts, dev.base, hugo, id, 'milestones')
      assert.match(await rowText(done.page), /\bopen\b/, `${engine}: the milestone reads open before`)
      await form(done.page, 'complete').locator('button[type="submit"]').click()
      for (let i = 0; i < 20 && !/\bdone\b/.test(await rowText(done.page)); i++) {
        await new Promise((r) => setTimeout(r, 100))
      }
      const predicted = await rowText(done.page)
      assert.match(predicted, /\bdone\b/, `${engine}: the milestone reads done at once: ${predicted}`)
      assert.match(predicted, /\b24\b.*\bOct|\bOct\b.*\b24\b/, `${engine}: completed on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      await waiting(done.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.equal(await completedOn(id), null, `${engine}: before the server has it`)
      assert.ok(await until(done.posts), `${engine}: the completion's post left the browser`)
      done.release()
      assert.equal(await settled(() => completedOn(id), clock), clock, `${engine}: the completion settled on the coop's day`)
      await waiting(done.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await rowText(done.page), predicted, `${engine}: settled, the milestone drawn the same`)
      assert.equal(await done.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark on Complete`)
      assert.deepEqual(done.errors, [], `${engine}: the Milestones tab threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
