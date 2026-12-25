// A document's Save version shows its result at once, in every browser,
// on a seeded Lanterne through the dev server (architecture/code.md,
// "Immediate intent"). Hugo starts a document, and on its page saves it
// from New version while the page's posts are held back: its Versions
// tab reads version 1 at once, before anything reaches the server. Let
// through, it settles, the server's version 1 standing, with no mark. He
// then saves it again, held back the same way, and reads version 2 at
// once; the member role's mandate for edit-document scoped to Web's
// records while it is held, let through, the write is refused, and the
// document returns to the one version last read, the guard's reason
// given. The browser predicts by document's own evolve; the guard decides
// on the server. Run by `cella test e2e versioned`.
// covers: document
// browsers: one at a time: each browser's refusal scopes the mandate every member edits documents by, which the others' writes need

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as documentApi from '@cella/org-document/api'
import { type Deps, single } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

const hugo = 'hugo@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const create = single(documentApi.create)
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
// The versions the server holds of the document.
const stored = async (id: string) => (await one<{ n: number }>('SELECT count(*)::int AS n FROM document.version WHERE document = $1', [id])).n
// The log's entries about the document.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'document' = $1", [id])).n

before(async () => {
  await su.connect()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

// The mandates for edit-document scoped to `scope`'s records, or back to
// what each covered, staged around the notary as only a superuser may,
// so the log folds as it stood; a mandate keeps its grant (its trigger
// `stays_granted`), so the stage writes past its triggers.
async function scoped(to: Map<string, string | null> | string): Promise<Map<string, string | null>> {
  const was = new Map((await su.query<{ id: string; scope: string | null }>("SELECT id::text, scope FROM circle.mandate WHERE power = 'edit-document'")).rows.map((r) => [r.id, r.scope]))
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query('SET LOCAL session_replication_role = replica')
  for (const id of was.keys()) {
    await su.query('UPDATE circle.mandate SET scope = $2 WHERE id = $1::bigint', [id, typeof to === 'string' ? to : (to.get(id) ?? null)])
  }
  await su.query('COMMIT')
  return was
}

// The document's Versions tab as `actor` sees it, every post it makes
// held back from `hold` until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, actor: string, id: string) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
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
  await page.goto(`${base}/documents/${id}?tab=versions`)
  await hydrated(page)
  await page.getByRole('button', { name: 'New version' }).waitFor()
  let held: Promise<void> = Promise.resolve()
  let release = () => {}
  const hold = () => {
    held = new Promise<void>((done) => (release = done))
  }
  await page.route('**/*', async (route) => {
    if (route.request().method() === 'POST') {
      await held
    }
    await route.continue()
  })
  return { page, hold, release: () => release(), errors, posts }
}

// Saves the draft from the header: New version, then Save version in its
// dialog.
async function save(page: Page) {
  await page.getByRole('button', { name: 'New version' }).click()
  await page.getByRole('button', { name: 'Save version' }).click()
}
// Whether the Versions tab lists the version.
const listed = async (page: Page, version: string) => (await page.getByText(version, { exact: true }).count()) > 0
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (ok: () => Promise<boolean>, tries = 100) => {
  for (let i = 0; i < tries && !(await ok()); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return ok()
}

eachBrowser((engine, launch) => {
  test(`${engine}: Save version shows the version at once; settled, the server's version stands; refused, the document returns as read`, async () => {
    const id = `versioned-${engine}`
    const d = await create({ id, title: `Kitchen rota, ${engine}`, blocks: [{ type: 'paragraph', runs: [{ text: 'Whoever cooks does not wash up.' }], children: [] }] }, as(hugo))
    assert.equal(d.state, 'settled', `${engine}: the document is started`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const own = await opened(browser, contexts, dev.base, hugo, id)
      const before = await logged(id)
      assert.equal(await listed(own.page, `${id}@1`), false, `${engine}: the document has no version before`)

      own.hold()
      await save(own.page)
      assert.ok(await until(() => listed(own.page, `${id}@1`), 20), `${engine}: the Versions tab reads version 1 at once`)
      assert.equal(await stored(id), 0, `${engine}: before the server has it`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(async () => own.posts.length > 0, 20), `${engine}: the save's post left the browser`)
      own.release()
      assert.ok(await until(async () => (await stored(id)) === 1), `${engine}: the save settled`)
      await waiting(own.page).waitFor({ state: 'detached', timeout: 20_000 })
      await own.page.getByRole('button', { name: 'Save version' }).waitFor({ state: 'detached', timeout: 20_000 })
      assert.ok(await listed(own.page, `${id}@1`), `${engine}: settled, the server's version 1 stands where the prediction was`)
      assert.equal(await listed(own.page, `${id}@2`), false, `${engine}: and no other`)
      assert.equal(await own.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.equal(await own.page.locator('.outcome[data-state="refused"]').count(), 0, `${engine}: nothing refused`)
      const settled = await logged(id)

      own.hold()
      const sent = own.posts.length
      await save(own.page)
      assert.ok(await until(() => listed(own.page, `${id}@2`), 20), `${engine}: the Versions tab reads version 2 at once`)
      assert.ok(await until(async () => own.posts.length > sent, 20), `${engine}: the second save's post left the browser`)
      // Scoped away while it is held, as an org narrowing the mandate.
      const was = await scoped('web')
      try {
        own.release()
        const reason = own.page.getByText(/holds edit-document by no mandate covering/).first()
        await reason.waitFor({ timeout: 20_000 })
        const back = await until(async () => !(await listed(own.page, `${id}@2`)))
        assert.ok(back, `${engine}: refused, the document returns to the one version last read`)
        assert.ok(await listed(own.page, `${id}@1`), `${engine}: version 1 still listed`)
        assert.equal(await stored(id), 1, `${engine}: the server's versions unchanged`)
        assert.equal(await logged(id), settled, `${engine}: the refusal reached no log`)
      } finally {
        await scoped(was)
      }

      assert.deepEqual(own.errors, [], `${engine}: the page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
