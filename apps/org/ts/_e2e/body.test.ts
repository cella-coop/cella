// A task's body, in every browser, on a seeded Lanterne through the dev
// server: Léa and Thomas, who sit in Web, open one of Web's tasks in two
// tabs, each their own device, and its main area opens on core body's
// editor over the task's live session. What one types the other sees,
// and each sees the other's caret where they type, named; at a pause
// each browser saves through `task:body:save`, signed by its device,
// and the entry names who contributed; a reload opens on the save, and
// drops the caret with the session that held it. Camille, whose seats
// are in Brand and Coordination, opens it on the save and may edit it
// too, since Lanterne's participants discuss in every circle, by a
// mandate with no scope; a reader who may not discuss the body is core
// body's session tests' to prove. Each browser edits a task of its own,
// so they meet in nothing they write. Screenshots light and dark go to
// `SHOTS`. Run by `cella test e2e body`. One drawer property, which
// saves the same way core body's own save does, has the same window an
// edit followed at once by a reload opens, so Léa picks a task's
// priority and reloads at once too.
// covers: task

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { BrowserContext, Page, Route } from 'playwright-core'
import { browsers, eachBrowser, serve, signIn } from './browser.ts'

const shots = process.env.SHOTS ?? '/tmp/cella-body-shots'
const lea = 'lea@lanterne.example'
const thomas = 'thomas@lanterne.example'
const camille = 'camille@lanterne.example'
const tasks: Record<string, string> = { chromium: 't-4', firefox: 't-5', webkit: 't-6' }

const body = (page: Page) => page.locator('[data-body]')
const editor = (page: Page) => page.locator('[data-editor]')
// Where a tab draws someone's caret, by their address.
const caret = (page: Page, who: string) => page.locator(`[data-carets] [data-caret="${who}"]`)

// Waits until the body's text, as a tab shows it, holds every one of
// `texts`, as edits travel.
async function shows(page: Page, texts: string[], what: string) {
  for (let i = 0; i < 100; i++) {
    const t = (await page.locator('main [role=document]').first().textContent()) ?? ''
    if (texts.every((x) => t.includes(x))) {
      return
    }
    await page.waitForTimeout(100)
  }
  assert.fail(`${what}: never showed ${JSON.stringify(texts)}: ${await page.locator('main [role=document]').first().textContent()}`)
}

// Waits until the tab says its edits are saved.
const saved = (page: Page) => page.waitForSelector('[data-body=edit][data-state=saved]', { timeout: 20_000 })

eachBrowser((name, launch) => {
  test(`${name}: two members edit a task's body live, each browser saves it signed, a reload opens on the save, and a member seated elsewhere opens it on the save`, async () => {
    mkdirSync(shots, { recursive: true })
    const task = tasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    const contexts: BrowserContext[] = []
    const open = async (actor: string, scheme: 'light' | 'dark') => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      contexts.push(context)
      await signIn(context, base, actor)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(`${actor}: ${e.message}`))
      await page.goto(`${base}/tasks/${task}`)
      await body(page).waitFor()
      return page
    }
    try {
      const a = await open(lea, 'light')
      const b = await open(thomas, 'light')
      for (const [who, page] of [['Léa', a], ['Thomas', b]] as const) {
        await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
        assert.equal(await editor(page).count(), 1, `${name}: ${who}'s main area opens on the editor`)
      }

      const first = `Léa's notes in ${name}`
      await editor(a).locator('[contenteditable=true]').first().click()
      await a.keyboard.type(first)
      await shows(b, [first], `${name}: Thomas's tab`)
      // Thomas's tab shows Léa's caret where she types, named; Léa sees
      // no caret of her own.
      await caret(b, lea).waitFor({ timeout: 10_000 })
      assert.match((await caret(b, lea).textContent()) ?? '', /Léa/, `${name}: Thomas's tab names Léa's caret`)
      assert.equal(await editor(a).locator('[data-caret]').count(), 0, `${name}: Léa sees no caret of her own`)

      const second = `Thomas adds a line in ${name}`
      await editor(b).locator('[contenteditable=true]').last().click()
      await b.keyboard.press('End')
      await b.keyboard.press('Enter')
      await b.keyboard.type(second)
      await shows(a, [first, second], `${name}: Léa's tab`)
      // Léa's tab shows Thomas's caret where he types, named; he sees
      // none of his own, Léa's alone.
      await caret(a, thomas).waitFor({ timeout: 10_000 })
      assert.match((await caret(a, thomas).textContent()) ?? '', /Thomas/, `${name}: Léa's tab names Thomas's caret`)
      assert.equal(await caret(b, thomas).count(), 0, `${name}: Thomas sees no caret of his own`)
      assert.equal(await caret(b, lea).count(), 1, `${name}: Thomas still sees Léa's caret`)

      await saved(a)
      await saved(b)
      const row = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.match(row.rows[0]?.text ?? '', new RegExp(`${first}[\\s\\S]*${second}`), `${name}: the task's column holds both members' edits`)
      const entries = await su.query<{ actor: string; contributors: string[] }>(
        `SELECT actor, cella.opened(n) -> 'contributors' AS contributors FROM cella.log
         WHERE op = 'task:body:save' AND cella.opened(n) ->> 'task' = $1 ORDER BY n`,
        [task],
      )
      assert.ok(entries.rows.length >= 1, `${name}: the body was saved by task:body:save`)
      assert.ok(entries.rows.every((e) => [lea, thomas].includes(e.actor)), `${name}: each save is signed by an editor's device`)
      assert.deepEqual([...new Set(entries.rows.flatMap((e) => e.contributors))].sort(), [lea, thomas], `${name}: the saves name both contributors`)
      await a.screenshot({ path: `${shots}/body-${name}-light.png`, fullPage: true })

      await a.reload()
      await a.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(a, [first, second], `${name}: Léa's tab after a reload`)

      // Lanterne's participants discuss in every circle, by a mandate with
      // no scope, so Camille, whose seats are in Brand and Coordination,
      // edits Web's task too, on the save as it stands.
      const c = await open(camille, 'dark')
      await c.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(c, [first, second], `${name}: Camille's tab`)
      await c.screenshot({ path: `${shots}/body-${name}-dark.png`, fullPage: true })

      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      for (const context of contexts) {
        await context.close()
      }
      await browser.close()
      await stop()
      await su.end()
    }
  })
})

// Two tabs on a task whose body was never saved save from one base: once
// Léa's line has reached Thomas, he types one of his own and both tabs
// save at once, as on leaving, each naming no saved body as its base. The
// task's guard refuses whichever lands second for its base; that browser
// reads the saved body, merges it and saves what it holds that the first
// did not, so the reload holds both members' edits and a stale snapshot
// erased neither. In Chromium.
const chromium = browsers().find(([name]) => name === 'chromium')
test('chromium: two tabs saving from one base keep both members’ edits', { skip: !chromium }, async () => {
  const task = 't-7'
  const su = new pg.Client()
  await su.connect()
  const { base, stop } = await serve()
  const browser = await chromium![1]()
  const errors: string[] = []
  try {
    const open = async (actor: string) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, actor)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(`${actor}: ${e.message}`))
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit][data-state=saved]', { timeout: 20_000 })
      return page
    }
    const none = await su.query<{ body: Buffer | null }>('SELECT body FROM task.task WHERE id = $1', [task])
    assert.equal(none.rows[0]?.body ?? null, null, 'the task holds no saved body yet')
    const a = await open(lea)
    const b = await open(thomas)
    const first = 'Léa writes from no saved body'
    await editor(a).locator('[contenteditable=true]').first().click()
    await a.keyboard.type(first)
    await shows(b, [first], "Thomas's tab")
    const second = 'Thomas writes from no saved body'
    await editor(b).locator('[contenteditable=true]').last().click()
    await b.keyboard.press('End')
    await b.keyboard.press('Enter')
    await b.keyboard.type(second)
    // Both tabs hide at once, which saves each from the base it holds.
    const hide = () => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    }
    await Promise.all([a.evaluate(hide), b.evaluate(hide)])
    await saved(a)
    await saved(b)
    const row = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
    assert.match(row.rows[0]?.text ?? '', new RegExp(`${first}[\\s\\S]*${second}`), "the task's column holds both members' edits")
    const entries = await su.query<{ base: string; replaced: string }>(
      `SELECT cella.opened(n) ->> 'base' AS base, cella.opened(n) ->> 'replaced' AS replaced FROM cella.log
       WHERE op = 'task:body:save' AND cella.opened(n) ->> 'task' = $1 ORDER BY n`,
      [task],
    )
    assert.ok(entries.rows.length >= 1, 'the body was saved by task:body:save')
    assert.equal(entries.rows[0].base, '', 'the first save names no saved body as its base')
    assert.ok(
      entries.rows.every((e) => e.base === e.replaced),
      'every save landed replaced the body its base names',
    )
    await a.reload()
    await a.waitForSelector('[data-body=edit]', { timeout: 20_000 })
    await shows(a, [first, second], "Léa's tab after a reload")
    assert.deepEqual(errors, [], 'the pages threw nothing')
  } finally {
    await browser.close()
    await stop()
    await su.end()
  }
})

// An edit held unsaved is not dropped on leaving, before its own pause
// would have saved it: a tab hidden saves it at once instead of waiting,
// as the dead task the hiding's save used to wait on, past `pagehide`,
// would have abandoned it on a real leave. A reload once it is saved
// opens on it, as any save's does. In Chromium and WebKit.
const reloadTasks: Record<string, string> = { chromium: 't-8', webkit: 't-9' }
for (const [name, launch] of browsers().filter(([n]) => n in reloadTasks)) {
  test(`${name}: an edit held unsaved is saved as soon as the tab hides, not at its pause`, async () => {
    const task = reloadTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      const line = `Léa's edit, saved on hiding in ${name}`
      await editor(page).locator('[contenteditable=true]').first().click()
      await page.keyboard.type(line)
      assert.equal(
        await page.evaluate(() => document.querySelector('[data-body]')?.getAttribute('data-state')),
        'saving',
        `${name}: the edit is held unsaved before the tab hides`,
      )
      // The tab hides well before the 3 s pause that would otherwise
      // save it; a real edit held unsaved is saved at once instead.
      await page.evaluate(() => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await saved(page)
      await page.reload()
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [line], `${name}: the reopened tab`)
      const row = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.match(row.rows[0]?.text ?? '', new RegExp(line), `${name}: the task's column holds the edit`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// Opening a task whose body was never saved, then leaving it, past its
// pause and for another document, saves nothing there: the editor's
// empty-paragraph seed is not an edit, so merely viewing it dirties
// nothing. In Chromium and WebKit.
const viewTasks: Record<string, string> = { chromium: 't-3', webkit: 't-2' }
for (const [name, launch] of browsers().filter(([n]) => n in viewTasks)) {
  test(`${name}: viewing a task's body, never edited, saves nothing at its pause or on leaving`, async () => {
    const task = viewTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const before = await su.query<{ body: Buffer | null }>('SELECT body FROM task.task WHERE id = $1', [task])
      assert.equal(before.rows[0]?.body ?? null, null, `${name}: the task holds no saved body yet`)
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      // Past the 3 s pause a real edit would have saved at.
      await page.waitForTimeout(3_500)
      await page.goto(`${base}/inbox`)
      const after = await su.query<{ body: Buffer | null }>('SELECT body FROM task.task WHERE id = $1', [task])
      assert.equal(after.rows[0]?.body ?? null, null, `${name}: viewing it saved no body, at its pause or on leaving`)
      const saves = await su.query(`SELECT 1 FROM cella.log WHERE op = 'task:body:save' AND cella.opened(n) ->> 'task' = $1`, [task])
      assert.equal(saves.rowCount, 0, `${name}: viewing it made no save entry`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// An edit followed at once by a reload, with nothing dispatched between
// the keystroke and it, still survives: this browser kept it the moment
// it was made, before the signed save itself, two round trips, had any
// chance to post it, let alone finish; the reload opens on it at once,
// from what was kept, and a second reload, in a context of its own that
// kept nothing, still shows it, so it reached the server and was not
// merely kept in the first context's own storage. In every browser.
const reloadNowTasks: Record<string, string> = { chromium: 't-33', firefox: 't-41', webkit: 't-57' }
for (const [name, launch] of browsers().filter(([n]) => n in reloadNowTasks)) {
  test(`${name}: an edit followed at once by a reload survives it, saved to the server`, async () => {
    const task = reloadNowTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    const contexts: BrowserContext[] = []
    const open = async () => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      contexts.push(context)
      await signIn(context, base, lea)
      const page = await context.newPage()
      // The reload below races a caret's own post the same way it races
      // the save's; WebKit alone reports the one it cuts off, worded
      // the same way a cut-off `send` is, dropped here for that one
      // request alone, never more broadly.
      page.on('pageerror', (e) => /\/caret due to access control checks\.$/.test(e.message) || errors.push(`${name}: ${e.message}`))
      return page
    }
    try {
      const page = await open()
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      const line = `Léa's edit, reloaded at once in ${name}`
      await editor(page).locator('[contenteditable=true]').last().click()
      await page.keyboard.press('End')
      await page.keyboard.press('Enter')
      await page.keyboard.type(line)
      // No wait between the last keystroke and the reload: a real
      // reload, not a simulated hide, racing the save's two round trips.
      await page.reload()
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [line], `${name}: right after the reload`)
      await saved(page)

      // A context of its own, holding nothing the first kept, opens on
      // the same task: what it shows, it shows only because the server
      // itself holds it now.
      const fresh = await open()
      await fresh.goto(`${base}/tasks/${task}`)
      await fresh.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(fresh, [line], `${name}: a fresh context, which kept nothing of its own`)

      const row = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.match(row.rows[0]?.text ?? '', new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `${name}: the task's column holds the edit`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      for (const context of contexts) {
        await context.close()
      }
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// A drawer property has the same window: its popover's pick commits as
// it is made, which starts its own signed write; Léa picks a task's
// priority and reloads at once, before that write is known to have
// landed. It survives all the same, kept until the Details drawer mounts
// again, which posts it once more. In Chromium: the window is the
// write's, not the body's, so one browser proves it.
if (chromium) {
  test('chromium: a drawer property accepted and reloaded at once still reaches the server', async () => {
    const task = tasks.chromium
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await chromium[1]()
    const errors: string[] = []
    try {
      const was = (await su.query<{ priority: string }>('SELECT priority FROM task.task WHERE id = $1', [task])).rows[0]?.priority
      const want = was === 'urgent' ? 'low' : 'urgent'
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(e.message))
      await page.goto(`${base}/tasks/${task}`)
      await page.getByRole('tab', { name: 'Details' }).click()
      const drawer = page.getByRole('complementary', { name: 'Details' })
      await drawer.getByRole('button', { name: /^Priority/ }).click()
      const dialog = page.getByRole('dialog', { name: 'Priority' })
      await dialog.waitFor()
      // The pick accepts it, starting the signed write; the reload
      // follows at once, with nothing awaited in between.
      await dialog.getByRole('option', { name: want, exact: true }).click()
      await page.reload()
      let priority: string | null = null
      for (let i = 0; i < 100; i++) {
        priority = (await su.query<{ priority: string }>('SELECT priority FROM task.task WHERE id = $1', [task])).rows[0]?.priority ?? null
        if (priority === want) {
          break
        }
        await page.waitForTimeout(100)
      }
      assert.equal(priority, want, "the task's priority reached the server after the reload")
      assert.deepEqual(errors, [], 'the pages threw nothing')
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// A draft is kept by this browser, not by the record: Léa types into a
// task's body, its own save blocked so nothing of it ever reaches the
// server, and reloads away without it saving. The draft still shows her
// edit, from what was kept. She signs out and Thomas signs in on the
// same browser; he opens the same task and sees none of her edit, and
// nothing of it ever reaches the server either, signed out or not. In
// every browser.
const signOutTasks: Record<string, string> = { chromium: 't-1', firefox: 't-42', webkit: 't-43' }
for (const [name, launch] of browsers().filter(([n]) => n in signOutTasks)) {
  test(`${name}: signing out drops a draft, so the next person on this browser is never shown or sent it`, async () => {
    const task = signOutTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page = await context.newPage()
      // WebKit reports a caret's own post, cut off by the block below
      // while Léa keeps typing, the same way it reports a cut-off
      // `send` elsewhere: dropped here for that one request alone,
      // never more broadly.
      page.on('pageerror', (e) => /\/caret due to access control checks\.$/.test(e.message) || errors.push(`${name}: ${e.message}`))
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })

      // From here on, both of this browser's two write paths are
      // blocked: the signed save itself, a SvelteKit remote command
      // posted to `_app/remote/<id>` (`send`, `prove`, as every write
      // is, not only the body's), and the session's own posts to the
      // body's live address. Nothing else is routed through this at
      // all: `/sign-out` works, and the editor's own built assets,
      // its wasm among them, are never raced by it.
      const block = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())
      await page.route('**/_app/remote/**', block)
      await page.route('**/body/live', block)

      const line = `Léa's blocked edit, never saved, in ${name}`
      await editor(page).locator('[contenteditable=true]').last().click()
      await page.keyboard.press('End')
      await page.keyboard.press('Enter')
      await page.keyboard.type(line)
      await page.reload()
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [line], `${name}: right after the reload, from what was kept`)

      const blocked = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.ok(!(blocked.rows[0]?.text ?? '').includes(line), `${name}: the blocked save never reached the server`)

      await page.getByRole('button', { name: /^Léa Bernard/ }).click()
      await page.getByRole('button', { name: 'Sign out' }).click()
      await page.waitForURL(`${base}/sign-in`)
      // Léa's document is gone with the navigation that signed her out;
      // Thomas's own sign-in, and his writes after it, are not blocked.
      await page.unrouteAll()

      await page.getByTitle(thomas).click()
      await page.waitForURL(`${base}/inbox`)
      // Firefox: a module import right after this many navigations in
      // one page can race its own module cache; settling here first,
      // unrelated to anything this scenario checks, avoids it. Not
      // `networkidle` alone: no browser promises a quiet network within
      // the window a test can wait, so the Main navigation, which this
      // hydrated page always mounts, is waited for first.
      await page.getByRole('navigation', { name: 'Main' }).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      const shown = (await page.locator('main [role=document]').first().textContent()) ?? ''
      assert.ok(!shown.includes(line), `${name}: Thomas is shown none of Léa's blocked edit`)

      // Past the pause a real edit would have saved at, were it this
      // browser's own and not blocked, so a delayed post would have
      // had every chance to land by now.
      await page.waitForTimeout(3_500)
      const after = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.ok(!(after.rows[0]?.text ?? '').includes(line), `${name}: nothing of Léa's draft was ever posted, signed out or not`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// Who is signed in can change out from under an already-open page,
// never told to leave: Léa edits a task, its own saves blocked, on one
// page of a browser context; on a second page of the same context the
// session cookie is cleared directly (as an expiry or a revoked device
// would leave it, never `/sign-out`'s own `onsubmit`) and Thomas signs
// in. The first page is never navigated by this scenario, by it or by
// anything it posts: it reloads on its own, the moment it hears an
// identity change over `storage` (clearing the cookie is itself one,
// to no one signed in, before Thomas's own; either reloads it), so
// Léa's blocked edit never reaches the server, however many times. The
// test itself then opens the same task, now signed in as Thomas since
// his cookie already holds the whole context; the page shows nothing
// of Léa's edit, and a fresh edit of Thomas's own, on this new page,
// survives its own reload: the identity marker a wholesale clear could
// otherwise have taken with it stays, `clear` leaving it be, so a
// fresh identity's own draft is undisturbed by the clear that just
// dropped the last one's. In every browser.
const sharedTasks: Record<string, string> = { chromium: 't-30', firefox: 't-34', webkit: 't-37' }
for (const [name, launch] of browsers().filter(([n]) => n in sharedTasks)) {
  test(`${name}: a second page signing in as someone else reloads the first on its own, and the next person's own draft still survives a reload`, async () => {
    const task = sharedTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page1 = await context.newPage()
      // WebKit reports a caret's own post, cut off by the block below
      // while Léa keeps typing, the same way it reports a cut-off
      // `send` elsewhere: dropped here for that one request alone,
      // never more broadly.
      page1.on('pageerror', (e) => /\/caret due to access control checks\.$/.test(e.message) || errors.push(`${name}: page 1: ${e.message}`))
      await page1.goto(`${base}/tasks/${task}`)
      await page1.waitForSelector('[data-body=edit]', { timeout: 20_000 })

      const block = (route: Route) => (route.request().method() === 'POST' ? route.abort() : route.continue())
      await page1.route('**/_app/remote/**', block)
      await page1.route('**/body/live', block)

      const lineA = `Léa's blocked edit, orphaned when Thomas signs in, in ${name}`
      await editor(page1).locator('[contenteditable=true]').last().click()
      await page1.keyboard.press('End')
      await page1.keyboard.press('Enter')
      await page1.keyboard.type(lineA)

      // Set up before the identity actually changes, so a reload fast
      // enough to land before this line would still be caught by it.
      const reloaded = page1.waitForEvent('load', { timeout: 20_000 })

      const page2 = await context.newPage()
      page2.on('pageerror', (e) => errors.push(`${name}: page 2: ${e.message}`))
      await context.clearCookies()
      await page2.goto(`${base}/sign-in`)
      await page2.getByTitle(thomas).click()
      await page2.waitForURL(`${base}/inbox`)

      // Page 1 was never told to navigate anywhere: it reloads itself
      // the moment it hears of the identity changing, here as soon as
      // page 2 reaches `/sign-in`, named to no one yet, already a
      // change from Léa's own; signed out, its own reload lands where
      // this browser now sends anyone without a session, never the
      // task page it does not post to.
      await reloaded

      const blocked = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [task])
      assert.ok(!(blocked.rows[0]?.text ?? '').includes(lineA), `${name}: Léa's blocked edit never reached the server`)

      // Thomas is signed in on this browser now, the context's cookie
      // jar one for every page in it; a fresh page on the task shows
      // nothing of Léa's edit, which was never posted and is this
      // page's to begin with, never replayed into it.
      const page3 = await context.newPage()
      // `leaving` (LiveState.svelte.ts) never aborts a save this browser
      // holds unsaved edits for, on its own hand, so an edit that is
      // still unsaved when `reload` below tears the page down is sent
      // anyway rather than lost; the browser itself may still cut that
      // request, or a caret's own post racing it, off mid-flight once
      // the document actually goes, which this page's own script
      // cannot see or catch (it is the browser, not a rejection this
      // instance is ever handed). WebKit alone reports such a cut-off
      // `send` or `caret` as the page's own error, worded "due to
      // access control checks"; dropped here for that one request
      // alone, never more broadly.
      page3.on('pageerror', (e) => /\/(send|caret) due to access control checks\.$/.test(e.message) || errors.push(`${name}: page 3: ${e.message}`))
      await page3.goto(`${base}/tasks/${task}`)
      await page3.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      const shown = (await page3.locator('main [role=document]').first().textContent()) ?? ''
      assert.ok(!shown.includes(lineA), `${name}: Thomas is shown none of Léa's blocked edit`)

      // Thomas's own edit survives its own reload: the clear that just
      // dropped Léa's draft left the identity marker alone, so his own
      // draft is not disturbed by it.
      const lineB = `Thomas's own edit, kept across his own reload, in ${name}`
      await editor(page3).locator('[contenteditable=true]').last().click()
      await page3.keyboard.press('End')
      await page3.keyboard.press('Enter')
      await page3.keyboard.type(lineB)
      await page3.reload()
      await page3.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page3, [lineB], `${name}: Thomas's own edit, right after his own reload`)

      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// A client-side navigation from one record to another of the same
// collection, as Ctrl K's own jump makes it (never a full page load),
// must never keep the first record's body shown, and must never import
// the second record's snapshot into the first record's Loro document,
// which the next autosave would otherwise write back into the first:
// the body remounts by the record shown, and BodyState binds to its own
// record for its lifetime. In every browser.
const navTasks: Record<string, [from: string, to: string, fromText: string, query: string, toText: string]> = {
  chromium: ['t-56', 't-55', 'A label on each machine with the year it was bought', 'backup and its last test', "The studio's own files and the password manager's export"],
  firefox: ['t-46', 't-47', 'Every domain Lanterne or a client keeps through the studio', 'Move the staging servers', 'Move the staging copies of every site to the new host'],
  webkit: ['t-10', 't-11', "October's newsletter to Nuvola's list", 'Social calendar, November', 'Draft the week-by-week posts for November'],
}
for (const [name, launch] of browsers().filter(([n]) => n in navTasks)) {
  test(`${name}: jumping client-side from one task to another shows only the second task's body, and its edit never reaches the first`, async () => {
    const [from, to, fromText, query, toText] = navTasks[name]
    const su = new pg.Client()
    await su.connect()
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, lea)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
      await page.goto(`${base}/tasks/${from}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [fromText], `${name}: the first task`)

      // Ctrl K's own jump: a client-side `goto`, never a full page
      // load, so a BodyState kept across it, or a body never
      // remounted, is exactly what would show the bug.
      await page.getByRole('button', { name: /Jump to/ }).click()
      const dialog = page.getByRole('dialog', { name: 'Jump to' })
      await dialog.waitFor()
      await dialog.getByRole('combobox', { name: 'Jump to' }).fill(query)
      await dialog.getByRole('option').first().click()
      await page.waitForURL(`${base}/tasks/${to}`)

      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [toText], `${name}: the second task, right after the client-side jump`)
      const shownAfterJump = (await page.locator('main [role=document]').first().textContent()) ?? ''
      assert.ok(!shownAfterJump.includes(fromText), `${name}: the first task's body is gone once the second task shows`)

      const line = `an edit of the second task, right after a client-side jump, in ${name}`
      await editor(page).locator('[contenteditable=true]').last().click()
      await page.keyboard.press('End')
      await page.keyboard.press('Enter')
      await page.keyboard.type(line)
      await saved(page)

      // A full reload of the first task: untouched by the jump, and by
      // the edit the second task's autosave just saved.
      await page.goto(`${base}/tasks/${from}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      await shows(page, [fromText], `${name}: the first task, reloaded`)
      const shownAfterReload = (await page.locator('main [role=document]').first().textContent()) ?? ''
      assert.ok(!shownAfterReload.includes(line), `${name}: the first task shows none of the second task's edit`)

      const row = await su.query<{ text: string }>('SELECT cella.document_text(body) AS text FROM task.task WHERE id = $1', [from])
      assert.ok(!(row.rows[0]?.text ?? '').includes(line), `${name}: the first task's saved body never took the second task's edit`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
      await su.end()
    }
  })
}

// Projects to projects client-side, Ctrl K from one project to another:
// the same remount must show the second project's own body with no
// error, which was the same cause as the task scenario above: the data
// request itself answers 200, and the "Error 500" was this browser's
// own, the boundary's default for an uncaught exception, thrown from
// the body merging the next project's snapshot into the first's doc. In
// every browser.
eachBrowser((name, launch) => {
  test(`${name}: jumping client-side from one project to another shows the second project, never the boundary's "Error 500"`, async () => {
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, base, camille)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
      await page.goto(`${base}/projects/terres-report`)
      await page.waitForSelector('[data-body]', { timeout: 20_000 })

      // A click before the page hydrates opens nothing, and a record's
      // page hydrates late on a busy box: click until the dialog opens.
      const dialog = page.getByRole('dialog', { name: 'Jump to' })
      for (let i = 0; i < 10 && !(await dialog.isVisible()); i++) {
        await page.getByRole('button', { name: /Jump to/ }).click()
        await dialog.waitFor({ timeout: 3_000 }).catch(() => {})
      }
      await dialog.waitFor()
      await dialog.getByRole('combobox', { name: 'Jump to' }).fill('The statutes, revised for 2027')
      await dialog.getByRole('option').first().click()
      await page.waitForURL(`${base}/projects/statutes-2027`)

      await page.waitForSelector('[data-body]', { timeout: 20_000 })
      await shows(page, ['The statutes are the founders'], `${name}: the second project`)
      // Past the ~2.5 s the bug took to throw.
      await page.waitForTimeout(3_000)
      assert.equal(await page.locator('[data-failed]').count(), 0, `${name}: no "Something broke" boundary shows`)
      assert.equal(await page.getByText('Error 500').count(), 0, `${name}: the client never shows "Error 500"`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
    }
  })
})

// The editor's WebAssembly, in every browser: a task's page fetches
// Loro's `.wasm` once, by `fetch`, never by the synchronous request
// loro-crdt's `browser` entry makes, and the built server answers it
// whole, as `application/wasm`, its first four bytes WebAssembly's
// magic number. A page left while that fetch still runs throws no
// compile error: the `browser` entry compiled a request a navigation
// cut off, status 0 with an empty body, and Firefox reported it as
// "failed to match magic number" (core body's doc, its WebAssembly).
// Each check runs in a context of its own, so the file is never
// served from the other's cache.
const wasmTasks: Record<string, string> = { chromium: 't-12', firefox: 't-13', webkit: 't-14' }
for (const [name, launch] of browsers().filter(([n]) => n in wasmTasks)) {
  test(`${name}: the editor's WebAssembly is fetched once and served whole, and a page left during its fetch compiles nothing cut off`, async () => {
    const task = wasmTasks[name]
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      const fresh = async () => {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, base, lea)
        const page = await context.newPage()
        page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
        return { context, page }
      }

      const { context, page } = await fresh()
      const wasms: { url: string; type: string }[] = []
      page.on('request', (r) => {
        if (new URL(r.url()).pathname.endsWith('.wasm')) wasms.push({ url: r.url(), type: r.resourceType() })
      })
      await page.goto(`${base}/tasks/${task}`)
      await page.waitForSelector('[data-body=edit]', { timeout: 20_000 })
      assert.equal(wasms.length, 1, `${name}: the page fetches one .wasm: ${JSON.stringify(wasms)}`)
      assert.equal(wasms[0].type, 'fetch', `${name}: the .wasm is fetched, never read by a synchronous request`)
      const served = await context.request.get(wasms[0].url)
      assert.equal(served.status(), 200, `${name}: the .wasm answers 200`)
      assert.equal(served.headers()['content-type'], 'application/wasm', `${name}: the .wasm is served as application/wasm`)
      const bytes = await served.body()
      assert.deepEqual([...bytes.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], `${name}: the .wasm starts with WebAssembly's magic number`)
      assert.ok(WebAssembly.validate(new Uint8Array(bytes)), `${name}: the .wasm is whole, ${bytes.length} bytes`)
      await context.close()

      // Left the moment the fetch starts, as a member clicking on at
      // once does: the file is held until the page has gone, so it
      // never arrives before the member leaves.
      const left = await fresh()
      let release = () => {}
      const gone = new Promise<void>((r) => (release = r))
      let held = 0
      await left.page.route('**/*.wasm', async (route: Route) => {
        held++
        await gone
        await route.continue().catch(() => {})
      })
      const started = left.page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('.wasm'), { timeout: 20_000 })
      await left.page.goto(`${base}/tasks/${task}`, { waitUntil: 'commit' })
      await started
      await left.page.goto(`${base}/inbox`)
      release()
      await left.page.waitForLoadState('networkidle')
      assert.equal(held, 1, `${name}: the .wasm was held until the page was left`)
      await left.context.close()
      const compiles = errors.filter((e) => /magic number|CompileError|WebAssembly/i.test(e))
      assert.deepEqual(compiles, [], `${name}: no page compiled a .wasm cut off`)
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
    }
  })
}
