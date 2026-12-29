// A task's Complete shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture/code.md, "Immediate
// intent"). Thomas makes a task, and on its page presses Complete while
// the page's posts are held back: the task reads done at once, completed
// on the coop's day the page read, the browser's clock set to another
// day and the coop's to a third, Complete gone and the header pending,
// before anything reaches the server. Let through, it settles: the
// header idle again, the task still done on that day, with no mark. The
// browser predicts by task's own evolve; the guard decides on the
// server. Run by `cella test e2e completed`.
// covers: task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as taskApi from '@cella/org-task/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Task's creation, called with one item, answering its write's outcome.
const create = single(taskApi.create)

const thomas = 'thomas@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const completedOn = async (id: string) => (await one<{ completed: string | null }>("SELECT to_char(completed, 'YYYY-MM-DD') AS completed FROM task.task WHERE id = $1", [id])).completed
// The log's entries about the task: the browsers write side by side.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'task' = $1", [id])).n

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

// Thomas's task, by its id: one at a time, as the browsers run side by
// side over one connection.
let making: Promise<unknown> = Promise.resolve()
const made = (title: string): Promise<string> => {
  const m = making.then(() => make(title))
  making = m.catch(() => {})
  return m
}
async function make(title: string): Promise<string> {
  const t = await create({ title, priority: 'normal', status: 'active' }, as(thomas))
  assert.equal(t.state, 'settled', `${title} is made`)
  return t.state === 'settled' ? t.value.task : ''
}

// The task's page as `actor` sees it, the browser's clock on its own day,
// every post it makes held back until `release` lets them through.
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
  await page.goto(`${base}/tasks/${id}`)
  await hydrated(page)
  await page.locator('form[data-write="complete"] button[type="submit"]').waitFor()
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
// What one of the task's properties says.
const property = async (page: Page, label: string) => (await page.locator(`[title="${label}"]`).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim() ?? null
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (list: string[]) => {
  for (let i = 0; i < 20 && !list.length; i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.length > 0
}

eachBrowser((engine, launch) => {
  test(`${engine}: Complete shows the task done at once, on the coop's day; settled, the server's task stands`, async () => {
    const id = await made(`Proof the catalogue, ${engine}`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const his = await opened(browser, contexts, dev.base, thomas, id)
      const before = await logged(id)
      await form(his.page, 'complete').locator('button[type="submit"]').click()
      await form(his.page, 'complete').waitFor({ state: 'detached', timeout: 2_000 })
      // Pending, though it draws nothing now Complete is gone.
      await waiting(his.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.match((await property(his.page, 'Status')) ?? '', /done/i, `${engine}: the task reads done at once`)
      const predicted = await property(his.page, 'Completed')
      assert.match(predicted ?? '', /\b24\b.*\bOct|\bOct\b.*\b24\b/, `${engine}: the task reads completed on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      assert.equal(await completedOn(id), null, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(his.posts), `${engine}: the completion's post left the browser`)
      assert.equal(his.posts.length, 1, `${engine}: one post, the completion's: ${his.posts.join(' | ')}`)
      his.release()
      for (let i = 0; i < 100 && (await completedOn(id)) !== clock; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await completedOn(id), clock, `${engine}: the write settled on the coop's day`)
      await waiting(his.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await property(his.page, 'Completed'), predicted, `${engine}: settled, completed on the same day, ${clock}`)
      assert.equal(await form(his.page, 'complete').count(), 0, `${engine}: the server's task stands where the prediction was`)
      assert.equal(await his.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(his.errors, [], `${engine}: Thomas's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
