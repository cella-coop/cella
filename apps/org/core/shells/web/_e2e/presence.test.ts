// Presence on a record's page and the record changing under it, on a
// seeded Lanterne through the dev server, in every browser one at a
// time: Hugo and Chloé open a submitted expense of the browser's own,
// Sofia's print proofs, ex-0001, in Chromium, Léa's font licence,
// ex-0004, in Firefox, Chloé's workshop coffee, ex-0003, in WebKit, and
// each sees the other's disc in the page's header, their name as its
// tooltip; Chloé moves away and Hugo's header drops her at once, and
// comes back; Hugo points at the expense's title and selects it, and
// Chloé's page shows his pointer there, named, and his selection, until
// his pointer leaves the page's column; Hugo approves the expense, signed by his device, and
// Chloé's open page shows it approved without a reload; Chloé closes her
// browser and Hugo's header drops her. Only readers see presence: Inès,
// who does not read Marketing's ex-0003, is refused its stream, a 404,
// though Hugo is on it, and her announcing herself on it is refused, so
// no one there sees her, and her pointing on it is refused as well, as
// is Hugo's past twenty times a second. And a reader who stops reading a record mid-
// stream, Inès as Coordination ends her seat in Web, hears it ended and
// is refused it again. A record's page still settles to the network's
// idle, as the other scenarios wait for it: its stream is server-sent
// events, which Playwright leaves out of it. Presence never writes the log: the
// only entry each browser adds is its approval. Screenshots go to
// `SHOTS`. Run by `cella test e2e presence`.
// browsers: one at a time: each browser counts the log's entries around its approval, which another's would add to
// covers: expense

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { BrowserContext, Page, Request } from 'playwright-core'
import { type Deps, single } from '@cella/org-db'
import * as motionApi from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { closed } from './closed.ts'
import { browsers, hydrated, inBrowsers, serve, signIn } from './browser.ts'
import { reader, sign } from './lanterne.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()

const shots = process.env.SHOTS ?? '.data/shots/presence'
const hugo = 'hugo@lanterne.example'
const chloe = 'chloe@lanterne.example'
const ines = 'ines@lanterne.example'
const expenses: Record<string, string> = { chromium: 'ex-0001', firefox: 'ex-0004', webkit: 'ex-0003' }
const marketing = 'ex-0003'

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const entries = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n

// The discs in a page's header, by the address each stands for.
const faces = (page: Page) => page.locator('[data-presence] [data-present]')
const present = async (page: Page) => (await faces(page).evaluateAll((all) => all.map((f) => f.getAttribute('data-present')))).sort()

// Waits until the page's header shows exactly `who`, within `ms`.
async function shows(page: Page, who: string[], what: string, ms = 10_000) {
  const until = Date.now() + ms
  let seen: (string | null)[] = []
  while (Date.now() < until) {
    seen = await present(page)
    if (JSON.stringify(seen) === JSON.stringify([...who].sort())) {
      return
    }
    await page.waitForTimeout(100)
  }
  assert.fail(`${what}: the header showed ${JSON.stringify(seen)}, never ${JSON.stringify(who)}`)
}

// The announcements a page makes of presence, `here` or `point`, by the
// record whose stream's address each posts to, as the page sent them.
function listening(page: Page, verb = 'here') {
  const sent: Request[] = []
  page.on('request', (r) => {
    if (new RegExp(`/presence/${verb}$`).test(r.url())) {
      sent.push(r)
    }
  })
  return (id: string) => sent.find((r) => r.url().includes(`/${encodeURIComponent(id)}/presence/`))
}

// Where a page draws someone's pointer, its tip, by their address.
const pointer = (page: Page, who: string) => page.locator(`[data-pointers] [data-pointer="${who}"]`)

// The middle of a record page's title, in the window.
const titled = async (page: Page) => {
  const b = (await page.locator('h1.record').boundingBox())!
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 }
}

// A presence post's answer, by its status: 204 taken, else refused.
const refusal = (r: { status: () => number }) => r.status()

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

test('Hugo and Chloé see each other on an expense, Chloé sees Hugo’s approval live, and Inès, who does not read a record, sees no one on it and is seen by no one', async () => {
  mkdirSync(shots, { recursive: true })
  await inBrowsers(async (engine, launch) => {
    const expense = expenses[engine]
    assert.equal((await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [expense])).status, 'submitted', `${engine}: ${expense} waits to be decided`)
    const dev = await serve()
    const browser = await launch()
    const contexts: BrowserContext[] = []
    const errors: string[] = []
    const open = async (actor: string, scheme: 'light' | 'dark' = 'light') => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      contexts.push(context)
      await signIn(context, dev.base, actor)
      const page = await context.newPage()
      page.on('pageerror', (e) => errors.push(`${actor}: ${e.message}`))
      return { context, page }
    }
    // A record's page, settled; one still to decide, its approval drawn.
    const record = async (page: Page, id: string, deciding = true) => {
      await page.goto(`${dev.base}/expenses/${id}`)
      // Not `networkidle` alone: the page holds its record's stream open,
      // and no browser promises a quiet network within the window a test
      // can wait. Its approval, or its title, is what the test needs.
      await (deciding ? page.locator('form[data-write="approve"] button') : page.locator('h1.record')).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
    }
    try {
      const h = await open(hugo)
      const c = await open(chloe, 'dark')
      const sent = listening(h.page)
      const pointed = listening(h.page, 'point')
      const before = await entries()

      // Each sees the other, and never themselves.
      await record(h.page, expense)
      await record(c.page, expense)
      await shows(h.page, [chloe], 'Hugo sees Chloé')
      await shows(c.page, [hugo], 'Chloé sees Hugo')
      const face = faces(h.page).first()
      const named = await face.evaluate((f) => f.ownerDocument.getElementById(f.getAttribute('aria-labelledby') ?? '')?.textContent ?? '')
      assert.match(named, /^Chloé \S+ is here too$/, 'her disc is named by its tooltip, her name')
      await face.hover()
      const tip = h.page.locator('[data-presence] [role=tooltip]').first()
      await h.page.waitForFunction(() => document.querySelector('[data-presence] [role=tooltip]')?.matches(':popover-open'))
      assert.match((await tip.textContent()) ?? '', /^Chloé /, 'its tooltip names her')
      await h.page.screenshot({ path: `${shots}/${engine}-presence-hugo-light.png` })
      await c.page.screenshot({ path: `${shots}/${engine}-presence-chloe-dark.png` })

      // Hugo points at the title: Chloé's page draws his pointer where it
      // is on his, named, over her own column; he never sees his own.
      const middle = await titled(h.page)
      await h.page.mouse.move(middle.x - 40, middle.y)
      await h.page.mouse.move(middle.x, middle.y, { steps: 4 })
      await pointer(c.page, hugo).waitFor({ timeout: 10_000 })
      assert.match((await pointer(c.page, hugo).textContent()) ?? '', /^\s*Hugo /, 'his pointer is named')
      const hers = await titled(c.page)
      let rests = { x: 0, y: 0 }
      for (let i = 0; i < 50; i++) {
        rests = (await pointer(c.page, hugo).boundingBox())!
        if (Math.abs(rests.x - hers.x) <= 8 && Math.abs(rests.y - hers.y) <= 8) {
          break
        }
        await c.page.waitForTimeout(100)
      }
      assert.ok(Math.abs(rests.x - hers.x) <= 8 && Math.abs(rests.y - hers.y) <= 8, `his pointer rests on her title's middle, ${JSON.stringify(hers)}: ${JSON.stringify(rests)}`)
      assert.equal(await h.page.locator('[data-pointer]').count(), 0, 'Hugo sees no pointer of his own')
      // He selects the title: she sees it washed in his ink.
      await h.page.locator('h1.record').click({ clickCount: 3 })
      await c.page.locator(`[data-pointers] [data-selection="${hugo}"]`).first().waitFor({ timeout: 10_000 })
      await c.page.screenshot({ path: `${shots}/${engine}-presence-chloe-pointing-dark.png` })
      // His pointer leaves the column, and her page with it.
      await h.page.mouse.move(4, 4, { steps: 4 })
      await pointer(c.page, hugo).waitFor({ state: 'detached', timeout: 10_000 })
      await h.page.evaluate(() => document.getSelection()?.removeAllRanges())
      await c.page.locator('[data-pointers] [data-selection]').first().waitFor({ state: 'detached', timeout: 10_000 })

      // Chloé moves away: Hugo's header drops her as the page says it left,
      // long before the silence that drops a browser that says nothing.
      await c.page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link').click()
      await c.page.waitForURL(`${dev.base}/expenses`)
      await shows(h.page, [], 'Hugo’s header once Chloé left', 5_000)
      await c.page.goBack()
      await c.page.locator('form[data-write="approve"] button').waitFor()
      await shows(h.page, [chloe], 'Hugo sees Chloé back')
      await shows(c.page, [hugo], 'Chloé sees Hugo again')

      // Hugo approves; Chloé's page, open all along, shows it approved,
      // read again, with no reload.
      await c.page.evaluate(() => Object.assign(window, { stayed: true }))
      await h.page.locator('form[data-write="approve"] button[type="submit"]').click()
      for (let i = 0; i < 100 && (await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [expense])).status !== 'approved'; i++) {
        await h.page.waitForTimeout(100)
      }
      assert.equal((await one<{ status: string }>('SELECT status FROM expense.expense WHERE id = $1', [expense])).status, 'approved', 'Hugo’s approval settled')
      await c.page.locator('form[data-write="approve"]').waitFor({ state: 'detached', timeout: 10_000 })
      await c.page.getByText('approved', { exact: true }).first().waitFor({ timeout: 10_000 })
      assert.equal(await c.page.evaluate(() => (window as { stayed?: boolean }).stayed), true, 'Chloé’s page was never reloaded')
      await c.page.screenshot({ path: `${shots}/${engine}-presence-chloe-approved-dark.png` })
      assert.equal(await entries(), before + 1, 'presence wrote nothing to the log: the approval is its only entry')

      // Chloé closes her browser: her page's stream ends with it, and
      // Hugo's header drops her.
      await c.context.close()
      contexts.splice(contexts.indexOf(c.context), 1)
      await shows(h.page, [], 'Hugo’s header once Chloé closed her browser', 50_000)

      // Only readers: Hugo is on Marketing's ex-0003, which Chloé reads by
      // open books and Inès does not read.
      await record(h.page, marketing, false)
      const c2 = await open(chloe)
      await record(c2.page, marketing, false)
      await shows(c2.page, [hugo], 'Chloé, a reader of ex-0003, sees Hugo on it')
      await shows(h.page, [chloe], 'and Hugo her')
      const announced = sent(marketing)
      assert.ok(announced, 'Hugo’s page announced itself on ex-0003')
      const there = await titled(h.page)
      await h.page.mouse.move(there.x, there.y, { steps: 4 })
      await pointer(c2.page, hugo).waitFor({ timeout: 10_000 })
      const pointing = pointed(marketing)
      assert.ok(pointing, 'Hugo’s page said where it points on ex-0003')

      const i = await open(ines)
      const response = await i.page.goto(`${dev.base}/expenses/${marketing}`)
      assert.equal(response?.status(), 404, 'ex-0003 is none to Inès')
      assert.equal(await i.page.locator('[data-presence]').count(), 0, 'and her page shows no one')
      const heard = await i.context.request.get(`${dev.base}/expenses/${marketing}/presence`, { headers: { accept: 'text/event-stream' }, timeout: 10_000 })
      const said = await heard.text()
      assert.equal(heard.status(), 404, 'its stream is none to her')
      assert.ok(!said.includes(hugo) && !said.includes(chloe), `and names no one on it: ${said}`)
      const refused = await i.context.request.post(announced!.url(), { data: announced!.postData() ?? '', headers: { 'content-type': 'application/json', origin: dev.base } })
      assert.equal(refused.status(), 404, `her announcing herself on ex-0003 is none to her: ${refused.status()} ${await refused.text()}`)
      const replay = (context: BrowserContext) => context.request.post(pointing!.url(), { data: pointing!.postData() ?? '', headers: { 'content-type': 'application/json', origin: dev.base } })
      assert.equal(refusal(await replay(i.context)), 404, 'her pointing on ex-0003 is none to her')
      // Past twenty a second, a session's pointing is refused before
      // anything is read for it.
      const flood = await Promise.all(Array.from({ length: 60 }, () => replay(h.context).then(refusal)))
      assert.ok(flood.includes(429), `Hugo’s sixty points at once are refused past twenty: ${JSON.stringify(flood)}`)
      assert.ok(flood.every((s) => s === 204 || s === 429), `and the rest taken: ${JSON.stringify(flood)}`)
      await h.page.waitForTimeout(1_000)
      await shows(h.page, [chloe], 'Hugo’s header never shows Inès')
      await shows(c2.page, [hugo], 'nor Chloé’s')
      assert.equal(await c2.page.locator(`[data-pointer="${ines}"]`).count(), 0, 'nor her pointer')
      await h.page.screenshot({ path: `${shots}/${engine}-presence-hugo-marketing-light.png` })

      assert.equal(await entries(), before + 1, 'still the approval alone')
      assert.deepEqual(errors, [], 'the pages threw nothing')
    } finally {
      for (const context of contexts) {
        await context.close()
      }
      await browser.close()
      await dev.stop()
    }
  })
})

// Inès, in Web and no member, reads Web's expenses; on Web's reimbursed
// ex-1003 her stream hears her, until Coordination's motion ends her
// seat in Web: within the 20 seconds the stream judges her again in, it
// says no one is there and `ended`, and closes, and opening it again is
// a 404. What it proves is the server's, so one browser signs her in.
test('a reader who stops reading a record mid-stream is told it ended, and refused it again', async () => {
  const web = 'ex-1003'
  const coordination = ['camille', 'hugo', 'julien', 'malik', 'yusuf'].map((n) => `${n}@lanterne.example`)
  // Coordination's motion is put today on one connection and closed
  // tomorrow on another, each its clock as it connected; the server
  // connects the day after, so it reads her seat in Web as standing
  // until the motion ends it, and ended once it has.
  const day = async (n: number) => (await one<{ d: string }>(`SELECT to_char(cella.verdict_date() + $1::int, 'YYYY-MM-DD') AS d`, [n])).d
  const [today, tomorrow, after] = [await day(0), await day(1), await day(2)]
  const role = `ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')}`
  const clients: pg.Client[] = []
  const connect = async (date: string) => {
    await su.query(`${role} SET cella.clock = '${date}'`)
    const c = new pg.Client({ user: 'cella_app' })
    clients.push(c)
    await c.connect()
    return c
  }
  try {
    const put = await connect(today)
    const closing = await connect(tomorrow)
    await su.query(`${role} SET cella.clock = '${after}'`)
    const as = (actor: string, app = put): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
    const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
      assert.equal(out.state, 'settled', out.reason)
      return out.value as T
    }
    const stream = new AbortController()
    const dev = await serve()
    const browser = await browsers()[0][1]()
    try {
      const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, dev.base, ines)
      const cookie = (await context.cookies(dev.base)).map((c) => `${c.name}=${c.value}`).join('; ')
      const headers = { cookie, accept: 'text/event-stream', 'x-forwarded-proto': 'http' }
      const res = await fetch(`${dev.base}/expenses/${web}/presence`, { headers, signal: stream.signal })
      assert.equal(res.status, 200, 'Inès reads ex-1003, so its stream is hers')
      const read = res.body!.getReader()
      let said = ''
      const hear = async (what: string, ms: number) => {
        const until = Date.now() + ms
        while (!said.includes(`event: ${what}`)) {
          assert.ok(Date.now() < until, `the stream said ${what} within ${ms} ms: ${said}`)
          const { value, done } = await Promise.race([read.read(), new Promise<never>((_, no) => setTimeout(() => no(new Error(`no ${what} within ${ms} ms: ${said}`)), until - Date.now()))])
          assert.ok(!done || said.includes(`event: ${what}`), `the stream closed before ${what}: ${said}`)
          said += new TextDecoder().decode(value)
        }
      }
      await hear('heard', 10_000)

      const { motion } = settled(
        await propose({ circle: 'coordination', title: 'Inès leaves Web', procedure: 'consent', deadline: tomorrow, body: '', actions: [{ kind: 'unseat', args: { circle: 'web', member: ines } }] }, as(coordination[0])),
      )
      for (const member of coordination) {
        settled(await vote({ motion, member, stance: 'consent' }, as(member)))
      }
      assert.deepEqual((await closed(motion, as(coordination[0], closing))).map((d) => [d.op, d.state]), [['circle:seat:remove', 'settled']], 'her seat in Web ended')

      await hear('ended', 30_000)
      assert.match(said.slice(said.lastIndexOf('event: heard')), /"people":\[\]/, 'and as it ends it names no one')
      assert.equal((await read.read()).done, true, 'and the stream closed')
      const again = await fetch(`${dev.base}/expenses/${web}/presence`, { headers })
      assert.equal(again.status, 404, 'opened again, it is none to her')
      await again.body?.cancel()
    } finally {
      stream.abort()
      await browser.close()
      await dev.stop()
    }
  } finally {
    for (const c of clients) {
      await c.end()
    }
    await su.query(`${role} RESET cella.clock`)
  }
})

// A page its browser started to leave before its script ran, as one left
// before it hydrates, opens no stream and says nothing until there is
// evidence it stayed, so WebKit, which cuts off at once a request opened
// once the browser started to leave, has nothing to cut off. The start
// is a `beforeunload` sent to the window as the document is parsed,
// after its own script marks the page leaving and before the page's
// runs; a key pressed is the evidence.
test('a page its browser started to leave before it hydrated opens no stream until it has evidence it stayed', async () => {
  await inBrowsers(async (engine, launch) => {
    const dev = await serve()
    const browser = await launch()
    try {
      const context = await browser.newContext({ extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, dev.base, chloe)
      await context.addInitScript(() =>
        document.addEventListener(
          'readystatechange',
          () => {
            document.documentElement.dataset.leftEarly = String(!document.documentElement.hasAttribute('data-hydrated'))
            dispatchEvent(new Event('beforeunload'))
          },
          { once: true },
        ),
      )
      const page = await context.newPage()
      const errors: string[] = []
      page.on('pageerror', (e) => errors.push(e.message))
      const opened: string[] = []
      page.on('request', (r) => {
        if (/\/presence(\/\w+)?$/.test(new URL(r.url()).pathname)) {
          opened.push(r.url())
        }
      })
      await page.goto(`${dev.base}/expenses/${expenses[engine]}`)
      await hydrated(page)
      assert.equal(await page.locator('html').getAttribute('data-left-early'), 'true', `${engine}: the browser started to leave before the page hydrated`)
      assert.deepEqual(opened, [], `${engine}: the page opened no stream and said nothing`)
      const stream = page.waitForRequest((r) => new URL(r.url()).pathname.endsWith('/presence'))
      await page.keyboard.press('Shift')
      await stream
      assert.deepEqual(errors, [], `${engine}: the page threw nothing`)
      await context.close()
    } finally {
      await browser.close()
      await dev.stop()
    }
  })
})
