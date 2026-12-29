// A project's Archive shows its result at once, in every browser, on a
// seeded Lanterne through the dev server (architecture/code.md, "Immediate
// intent"). Hugo starts a project of Brand's, and on its page presses
// Archive while the page's posts are held back: the project reads
// archived at once, on the coop's day the page read, the browser's clock
// set to another day and the coop's to a third, Archive gone and the
// header pending, before anything reaches the server. Let through, it
// settles: the header idle again, the project still archived on that day,
// with no mark. The browser predicts by project's own evolve; the guard
// decides on the server. Run by `cella test e2e archived`.
// covers: project

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as projectApi from '@cella/org-project/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Project's creation, called with one item, answering its write's outcome.
const create = single(projectApi.create)

const hugo = 'hugo@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const archivedOn = async (id: string) => (await one<{ archived: string | null }>("SELECT to_char(archived, 'YYYY-MM-DD') AS archived FROM project.project WHERE id = $1", [id])).archived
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
  return p.state === 'settled' ? p.value.project : ''
}

// The project's page as `actor` sees it, the browser's clock on its own
// day, every post it makes held back until `release` lets them through.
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
  await page.goto(`${base}/projects/${id}`)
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
// What one of the project's properties says.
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
  test(`${engine}: Archive shows the project archived at once, on the coop's day; settled, the server's project stands`, async () => {
    const id = await made(`archived-${engine}`, `Terres d'Oc, labels, ${engine}`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const his = await opened(browser, contexts, dev.base, hugo, id)
      const before = await logged(id)
      assert.equal(await property(his.page, 'Archived'), null, `${engine}: the project reads unarchived before`)
      await form(his.page, 'archive').locator('button[type="submit"]').click()
      await form(his.page, 'archive').waitFor({ state: 'detached', timeout: 2_000 })
      // Pending, though it draws nothing now Archive is gone.
      await waiting(his.page).waitFor({ state: 'attached', timeout: 2_000 })
      assert.match((await property(his.page, 'State')) ?? '', /archived/i, `${engine}: the project reads archived at once`)
      const predicted = await property(his.page, 'Archived')
      assert.match(predicted ?? '', /\b24\b.*\bOct|\bOct\b.*\b24\b/, `${engine}: the project reads archived on the coop's day the page read, ${clock}, not the browser's: ${predicted}`)
      assert.equal(await archivedOn(id), null, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(his.posts), `${engine}: the archive's post left the browser`)
      assert.equal(his.posts.length, 1, `${engine}: one post, the archive's: ${his.posts.join(' | ')}`)
      his.release()
      for (let i = 0; i < 100 && (await archivedOn(id)) !== clock; i++) {
        await new Promise((done) => setTimeout(done, 100))
      }
      assert.equal(await archivedOn(id), clock, `${engine}: the write settled on the coop's day`)
      await waiting(his.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.equal(await property(his.page, 'Archived'), predicted, `${engine}: settled, archived on the same day, ${clock}`)
      assert.match((await property(his.page, 'State')) ?? '', /archived/i, `${engine}: settled, still archived`)
      assert.equal(await form(his.page, 'archive').count(), 0, `${engine}: the server's project stands where the prediction was`)
      assert.equal(await his.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(his.errors, [], `${engine}: Hugo's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
