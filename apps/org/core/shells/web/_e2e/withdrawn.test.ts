// A member's Withdraw shows its result at once on their own page, in every
// browser, on a seeded Lanterne through the dev server (architecture.md,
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
// server. Run by `cella test e2e withdrawn`.
// covers: membership

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import type { Browser, BrowserContext, Page } from 'playwright-core'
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
let app: pg.Client
const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const status = async (member: string) => (await one<{ status: string }>('SELECT status FROM membership.member WHERE address = $1', [member])).status
// The ops the log holds about the member, in order.
const ops = async (member: string) =>
  (await su.query<{ op: string }>("SELECT op FROM cella.log WHERE form->>'member' = $1 AND op IN ('membership:member:withdraw', 'membership:member:erase') ORDER BY n", [member])).rows.map((r) => r.op)

before(async () => {
  await su.connect()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
})

after(async () => {
  await app.end()
  await su.end()
})

// The member's own page at its Membership tab, every post it makes held
// back until `release` lets them through.
async function opened(browser: Browser, contexts: BrowserContext[], base: string, member: string): Promise<{ page: Page; release: () => void; errors: string[]; posts: string[]; answers: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
  contexts.push(context)
  await signIn(context, base, member)
  const page = await context.newPage()
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${page.url()}: ${e.message}`))
  // Every post of a form's write, as it leaves the browser, and each
  // post's answer as the server gave it.
  const posts: string[] = []
  const answers: string[] = []
  page.on('request', (r) => {
    if (r.method() === 'POST' && /\/write$/.test(new URL(r.url()).pathname)) {
      posts.push(decodeURIComponent(r.url()))
    }
  })
  page.on('response', async (r) => {
    if (r.request().method() === 'POST') {
      answers.push(await r.text().catch((e: Error) => `unread: ${e.message}`))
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
  return { page, release, errors, posts, answers }
}

const form = (page: Page, write: string) => page.locator(`form[data-write="${write}"]`)
// A form asking once more: its one choice confirmed, then pressed.
const confirm = async (page: Page, write: string) => {
  await choose(form(page, write).getByRole('combobox'), 'yes')
  await form(page, write).locator('button[type="submit"]').click()
}
// Until `some` of `list` passes, or two seconds pass.
const until = async (list: string[], some: (s: string) => boolean) => {
  for (let i = 0; i < 20 && !list.some(some); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return list.some(some)
}
const settled = async (check: () => Promise<boolean>) => {
  for (let i = 0; i < 200 && !(await check()); i++) {
    await new Promise((done) => setTimeout(done, 100))
  }
  return check()
}

eachBrowser((engine, launch) => {
  test(`${engine}: Withdraw shows the member exited at once; Erase pressed on it waits behind it; refused, the Erase behind it is never sent`, async () => {
    const [leaving, apart] = members[engine]
    const browser = await launch()
    const dev = await serve()
    const contexts: BrowserContext[] = []
    try {
      // Withdrawn at once; the Erase pressed on it sent only once it stood.
      const own = await opened(browser, contexts, dev.base, leaving)
      await confirm(own.page, 'withdraw')
      await form(own.page, 'erase').waitFor({ timeout: 2_000 })
      assert.equal(await form(own.page, 'withdraw').count(), 0, `${engine}: Withdraw gives way to Erase at once`)
      assert.equal(await status(leaving), 'active', `${engine}: before the server has it`)
      assert.ok(await until(own.posts, () => true), `${engine}: the withdrawal's post left the browser`)
      await confirm(own.page, 'erase')
      await new Promise((done) => setTimeout(done, 500))
      assert.equal(own.posts.length, 1, `${engine}: the erasure waits behind the withdrawal: ${own.posts.join(' | ')}`)
      own.release()
      assert.ok(await settled(async () => (await ops(leaving)).length === 2), `${engine}: both writes settled: ${(await ops(leaving)).join(', ')}`)
      assert.deepEqual(await ops(leaving), ['membership:member:withdraw', 'membership:member:erase'], `${engine}: withdrawn, then erased`)
      assert.equal(await status(leaving), 'exited')
      assert.equal(own.posts.length, 2)
      assert.equal(await own.page.getByRole('button', { name: /^Why .* was not done$/ }).count(), 0, `${engine}: no mark`)
      assert.deepEqual(own.errors, [], `${engine}: the leaving member's page threw nothing`)

      // Withdrawn apart while the page's withdrawal is held: refused, and
      // the Erase pressed behind it never sent.
      const theirs = await opened(browser, contexts, dev.base, apart)
      await confirm(theirs.page, 'withdraw')
      await form(theirs.page, 'erase').waitFor({ timeout: 2_000 })
      assert.ok(await until(theirs.posts, () => true), `${engine}: the withdrawal's post left the browser`)
      await confirm(theirs.page, 'erase')
      const made = await withdraw({ member: apart }, as(apart))
      assert.equal(made.state, 'settled', `${engine}: the api's withdrawal stands`)
      theirs.release()
      assert.ok(await until(theirs.answers, (a) => /did not withdraw|not a move|refus/i.test(a)), `${engine}: the page's withdrawal was refused: ${theirs.answers.join(' | ')}`)
      await new Promise((done) => setTimeout(done, 1_000))
      assert.equal(theirs.posts.length, 1, `${engine}: no post of the erasure left the browser: ${theirs.posts.join(' | ')}`)
      assert.deepEqual(await ops(apart), ['membership:member:withdraw'], `${engine}: the api's withdrawal alone, no erasure`)
      assert.deepEqual(theirs.errors, [], `${engine}: the other member's page threw nothing`)
    } finally {
      for (const c of contexts) {
        await c.close()
      }
      await dev.stop()
      await browser.close()
    }
  })
})
