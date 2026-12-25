// A contact's Set role and Archive show their result at once, in every
// browser, on a seeded Lanterne through the dev server (architecture/code.md,
// "Immediate intent"). Hugo adds a company, and on its page sets its role
// to lead and presses Archive while the page's posts are held back: the
// contact reads a lead and archived at once, Archive gone, before
// anything reaches the server. Let through, both settle, the contact a
// lead and archived, with no mark. He then sets its role to active, held
// back the same way, and reads it active at once; the assembly members'
// mandate for edit-contact scoped to Web's records while it is held, let
// through, the write is refused, and the contact returns to lead, the
// stage last read, the page's outcome giving the guard's reason. The
// browser predicts by contact's own evolve; the guard decides on the
// server. Run by `cella test e2e contacted`.
// covers: contact
// browsers: one at a time: each browser's refusal scopes the mandate every member edits contacts by, which the others' writes need

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
import * as contactApi from '@cella/org-contact/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { choose } from './controls.ts'
import { reader, sign } from './lanterne.ts'

const add = single(contactApi.add)
const hugo = 'hugo@lanterne.example'

const su = new pg.Client()
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const stored = async (id: string) => one<{ client: string | null; archived: boolean }>('SELECT client, archived FROM contact.contact WHERE id = $1', [id])
// The log's entries about the contact.
const logged = async (id: string) => (await one<{ n: number }>("SELECT count(*)::int AS n FROM cella.log WHERE form->>'contact' = $1", [id])).n

before(async () => {
  await su.connect()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

// The mandates for edit-contact scoped to `scope`'s records, or back to
// what each covered, staged around the notary as only a superuser may,
// so the log folds as it stood; a mandate keeps its grant (its trigger
// `stays_granted`), so the stage writes past its triggers.
async function scoped(to: Map<string, string | null> | string): Promise<Map<string, string | null>> {
  const was = new Map((await su.query<{ id: string; scope: string | null }>("SELECT id::text, scope FROM circle.mandate WHERE power = 'edit-contact'")).rows.map((r) => [r.id, r.scope]))
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query('SET LOCAL session_replication_role = replica')
  for (const id of was.keys()) {
    await su.query('UPDATE circle.mandate SET scope = $2 WHERE id = $1::bigint', [id, typeof to === 'string' ? to : (to.get(id) ?? null)])
  }
  await su.query('COMMIT')
  return was
}

// The contact's page as `actor` sees it, every post it makes held back
// from `hold` until `release` lets them through.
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
  await page.goto(`${base}/contacts/${id}`)
  await hydrated(page)
  await page.locator('form[data-write="archive"] button[type="submit"]').waitFor()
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

const form = (page: Page, write: string) => page.locator(`form[data-write="${write}"]`)
// What one of the contact's properties says.
const property = async (page: Page, label: string) => (await page.locator(`[title="${label}"]`).first().textContent({ timeout: 2_000 }).catch(() => null))?.trim() ?? null
// Sets the role from the Client panel: its choice, then Set role in its
// footer.
async function setRole(page: Page, stage: string) {
  await choose(form(page, 'client').locator('[aria-controls]').first(), stage)
  await page.getByRole('button', { name: 'Set role' }).click()
}
// The header's writes, pending while the record's write waits.
const waiting = (page: Page) => page.locator('[data-run][aria-busy="true"]')
const until = async (ok: () => Promise<boolean>, tries = 100) => {
  for (let i = 0; i < tries && !(await ok()); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return ok()
}

eachBrowser((engine, launch) => {
  test(`${engine}: Set role and Archive show the contact at once; settled, the server's contact stands; refused, it returns as read`, async () => {
    const id = `contacted-${engine}`
    const c = await add({ id, name: `Atelier Brume, ${engine}`, kind: 'company' }, as(hugo))
    assert.equal(c.state, 'settled', `${engine}: the company is added`)
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      const own = await opened(browser, contexts, dev.base, hugo, id)
      const before = await logged(id)
      assert.match((await property(own.page, 'Client')) ?? '', /no client/i, `${engine}: the contact is no client before`)
      assert.equal(await property(own.page, 'Archived'), null, `${engine}: nor archived`)

      own.hold()
      await setRole(own.page, 'lead')
      assert.ok(await until(async () => /\blead\b/i.test((await property(own.page, 'Client')) ?? ''), 20), `${engine}: the contact reads a lead at once`)
      await form(own.page, 'archive').locator('button[type="submit"]').click()
      await form(own.page, 'archive').waitFor({ state: 'detached', timeout: 2_000 })
      assert.match((await property(own.page, 'Archived')) ?? '', /archived/i, `${engine}: the contact reads archived at once`)
      assert.match((await property(own.page, 'Client')) ?? '', /\blead\b/i, `${engine}: and still a lead`)
      assert.deepEqual(await stored(id), { client: null, archived: false }, `${engine}: before the server has either`)
      assert.equal(await logged(id), before, `${engine}: nothing reached the log yet`)
      assert.ok(await until(async () => own.posts.length > 0, 20), `${engine}: the role's post left the browser`)
      own.release()
      assert.ok(await until(async () => (await stored(id)).archived), `${engine}: both writes settled`)
      assert.deepEqual(await stored(id), { client: 'lead', archived: true }, `${engine}: the server's contact, a lead and archived`)
      await waiting(own.page).waitFor({ state: 'detached', timeout: 20_000 })
      assert.match((await property(own.page, 'Client')) ?? '', /\blead\b/i, `${engine}: settled, a lead`)
      assert.match((await property(own.page, 'Archived')) ?? '', /archived/i, `${engine}: settled, archived`)
      assert.equal(await form(own.page, 'archive').count(), 0, `${engine}: the server's contact stands where the prediction was`)
      assert.equal(await own.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.equal(await own.page.locator('.outcome[data-state="refused"]').count(), 0, `${engine}: nothing refused`)
      const settled = await logged(id)

      own.hold()
      const sent = own.posts.length
      await setRole(own.page, 'active')
      assert.ok(await until(async () => /\bactive\b/i.test((await property(own.page, 'Client')) ?? ''), 20), `${engine}: the contact reads active at once`)
      assert.ok(await until(async () => own.posts.length > sent, 20), `${engine}: the second role's post left the browser`)
      // Scoped away while it is held, as an org narrowing the mandate.
      const was = await scoped('web')
      try {
        own.release()
        const outcome = own.page.locator('.outcome[data-state="refused"]')
        await outcome.waitFor({ timeout: 20_000 })
        assert.match((await outcome.textContent()) ?? '', /holds edit-contact by no mandate covering/, `${engine}: the outcome gives the guard's reason`)
        const back = await until(async () => /\blead\b/i.test((await property(own.page, 'Client')) ?? ''))
        assert.ok(back, `${engine}: refused, the contact returns to lead, the stage last read: ${await property(own.page, 'Client')}`)
        assert.deepEqual(await stored(id), { client: 'lead', archived: true }, `${engine}: the server's contact unchanged`)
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
