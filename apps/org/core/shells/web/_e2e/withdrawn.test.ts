// A member's Withdraw shows its result at once on their own page, in every
// browser, on a seeded Lanterne through the dev server (architecture/code.md,
// "Immediate intent"): membership extends a person's page, and its own
// `intends` predicts the write on its own data there. A member presses
// Withdraw while the page's posts are held back: the page shows them
// exited at once, Erase my data offered in Withdraw's place, before
// anything reaches the server. They press Erase on it, which waits behind
// the withdrawal: no post of it leaves the browser while the withdrawal's
// is held. Let through, the withdrawal stands and only then is the
// erasure sent, which stands too, the log holding the two in that order.
// Another member's withdrawal is made by the api while their page's is
// held: let through, the page's is refused, the membership no longer
// theirs to end, and the Erase pressed behind it is never sent. The
// browser predicts by membership's own evolve; the guard decides on the
// server.
//
// What it waits on holds in every browser, under any load: each browser
// writes through the api on a connection of its own, since `write` holds
// its transaction on the connection it is handed and the browsers run at
// once, so two browsers' api writes on one would share a transaction; a
// write the page makes is waited for as its answer, the response to the
// proof the browser signs once the held post is let through, which the
// server sends only once the write's transaction is done, never polled
// for a fixed while, so a box that stalls every browser at once only
// delays the answer, which the page waits for by Playwright's own bound;
// and every other wait is on the page's own state, a form shown or a post
// leaving the browser, which the browser reaches before the server is
// asked anything. The answer to the erasure's proof says the server's
// write is done, not that the page has taken its verdict in, so the
// absence of a refusal mark is read only once the page has settled the
// Erase it pressed: its button is busy while its write waits, past the
// kit's 100 ms and long before the withdrawal is let through, and the
// form lifts it only after the record has heard the erasure's verdict,
// which sets the reason a refusal's mark draws, so a mark that would be
// drawn is drawn by then, in any browser and under any load. The button
// is held as the one element it is, so one drawn afresh in its place
// fails the wait instead of passing it. Only the erasures never sent are
// read after a pause, as nothing would show them: the browser decides not
// to send one on the withdrawal's answer, and draws nothing of it. Run by
// `cella test e2e withdrawn`.
// covers: membership

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page, Request } from 'playwright-core'
import { withdrawMember } from '@cella/org-membership/api'
import { single, type Deps } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { choose } from './controls.ts'
import { reader, sign } from './lanterne.ts'

// Membership's commands, each called with one item, answering its write's outcome.
const withdraw = single(withdrawMember)

// Two active members per engine, as the browsers run side by side: the
// first withdraws and erases, the second's withdrawal is made apart.
const members: Record<string, [string, string]> = {
  chromium: ['amina@lanterne.example', 'yusuf@lanterne.example'],
  firefox: ['lea@lanterne.example', 'malik@lanterne.example'],
  webkit: ['chloe@lanterne.example', 'julien@lanterne.example'],
}

const su = new pg.Client()
// Writes as `actor` through the api, on a browser's own connection.
const as = (app: pg.Client, actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const status = async (member: string) => (await one<{ status: string }>('SELECT status FROM membership.member WHERE address = $1', [member])).status
// The ops the log holds about the member, in order.
const ops = async (member: string) =>
  (await su.query<{ op: string }>("SELECT op FROM cella.log WHERE form->>'member' = $1 AND op IN ('membership:member:withdraw', 'membership:member:erase') ORDER BY n", [member])).rows.map((r) => r.op)

before(async () => {
  await su.connect()
})

after(async () => {
  await su.end()
})

// The member's own page at its Membership tab, every post it makes held
// back until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, member: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await signIn(context, base, member)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write, as it leaves the browser.
  const posts: string[] = []
  page.on('request', (r) => {
    if (written(r)) {
      posts.push(decodeURIComponent(r.url()))
    }
  })
  await page.goto(`${base}/people/${encodeURIComponent(member)}?tab=membership`)
  await hydrated(page)
  await form(page, 'withdraw').locator('button[type="submit"]').waitFor()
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

// A post of a form's write, or of its proof: the write is answered by the
// server asking the browser to sign, as `write` signs before its
// transaction opens, and its proof by the verdict.
const posted = (r: Request, call: 'write' | 'prove') => r.method() === 'POST' && new URL(r.url()).pathname.endsWith(`/${call}`)
const written = (r: Request) => posted(r, 'write')

const form = (page: Page, write: string) => page.locator(`form[data-write="${write}"]`)
// A form asking once more: its one choice confirmed, then pressed.
const confirm = async (page: Page, write: string) => {
  await choose(form(page, write).getByRole('combobox'), 'yes')
  await form(page, write).locator('button[type="submit"]').click()
}
// The answer to the page's `n`th proof, the verdict on its `n`th write:
// the server answers a proof only once its write's transaction is done.
const proved = (page: Page, n: number) => {
  let seen = 0
  return page.waitForResponse((r) => posted(r.request(), 'prove') && ++seen === n)
}

eachBrowser((engine, launch) => {
  test(`${engine}: Withdraw shows the member exited at once; Erase pressed on it waits behind it; refused, the Erase behind it is never sent`, async () => {
    const [leaving, apart] = members[engine]
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    const app = new pg.Client({ user: 'cella_app' })
    await app.connect()
    try {
      // Withdrawn at once; the Erase pressed on it sent only once it stood.
      const own = await opened(browser, contexts, dev.base, leaving)
      const sent = own.page.waitForRequest(written)
      await confirm(own.page, 'withdraw')
      await form(own.page, 'erase').waitFor({ timeout: 2_000 })
      assert.equal(await form(own.page, 'withdraw').count(), 0, `${engine}: Withdraw gives way to Erase at once`)
      assert.equal(await status(leaving), 'active', `${engine}: before the server has it`)
      await sent
      await confirm(own.page, 'erase')
      await new Promise((done) => setTimeout(done, 500))
      assert.equal(own.posts.length, 1, `${engine}: the erasure waits behind the withdrawal: ${own.posts.join(' | ')}`)
      // The Erase pressed, busy while it waits, as the one button it is.
      const erasing = await form(own.page, 'erase').locator('button[type="submit"][aria-busy="true"]').elementHandle()
      const erased = proved(own.page, 2)
      own.release()
      await erased
      // Settled: the page has drawn the erasure's verdict.
      await own.page.waitForFunction((b) => b.isConnected && !b.hasAttribute('aria-busy'), erasing)
      assert.deepEqual(await ops(leaving), ['membership:member:withdraw', 'membership:member:erase'], `${engine}: withdrawn, then erased`)
      assert.equal(await status(leaving), 'exited')
      assert.equal(own.posts.length, 2)
      assert.equal(await own.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(own.errors, [], `${engine}: the leaving member's page threw nothing`)

      // Withdrawn apart while the page's withdrawal is held: refused, and
      // the Erase pressed behind it never sent.
      const theirs = await opened(browser, contexts, dev.base, apart)
      const theirsSent = theirs.page.waitForRequest(written)
      await confirm(theirs.page, 'withdraw')
      await form(theirs.page, 'erase').waitFor({ timeout: 2_000 })
      await theirsSent
      await confirm(theirs.page, 'erase')
      const made = await withdraw({ member: apart }, as(app, apart))
      assert.equal(made.state, 'settled', `${engine}: the api's withdrawal stands`)
      const answered = proved(theirs.page, 1)
      theirs.release()
      assert.match(await (await answered).text(), /did not withdraw|not a move|refus/i, `${engine}: the page's withdrawal was refused`)
      await new Promise((done) => setTimeout(done, 1_000))
      assert.equal(theirs.posts.length, 1, `${engine}: no post of the erasure left the browser: ${theirs.posts.join(' | ')}`)
      assert.deepEqual(await ops(apart), ['membership:member:withdraw'], `${engine}: the api's withdrawal alone, no erasure`)
      assert.deepEqual(theirs.errors, [], `${engine}: the other member's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await app.end()
      await dev.stop()
      await browser.close()
    }
  })
})
