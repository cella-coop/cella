// Proposals, end to end on a seeded Lanterne, through the handlers and
// then the browser: Léa drafts a proposal and writes its text; Thomas,
// no author, is refused its body until she adds him, and then revises it
// with her; it is refused publishing before its first revision and
// published after, and a revision holding the text the last holds is
// refused. Amina drafts another, revises it twice and publishes it, and
// Julien withdraws the fixture's rates by seniority. No motion weighs a
// proposal: the motion feat lists neither kind, Adopt a proposal nor
// Choose among proposals, so the New form offers neither. Then, in each browser, the proposals' board, a
// proposal's page and its Revisions, light and dark, to `SHOTS`. Run by
// `cella test e2e proposals`.

// browsers: one after another, each reading the proposals the handlers wrote
// covers: proposal motion-proposal

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { add, draft, publish, revise, saveBody, withdraw } from '@cella/org-proposal/api'
import { baseOf, createDoc, edits, outline, type LoroDoc } from '@cella/org-body/models'
import { type Deps } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { eachBrowser, serve, signIn } from './browser.ts'
import { reacting } from '../src/lib/server/slices.ts'

const shots = process.env.SHOTS ?? '.data/shots/proposals'
const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const lea = at('lea')
const thomas = at('thomas')
const amina = at('amina')
const julien = at('julien')

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => reacting({ db: reader(app, actor), actor, sign: sign(actor) })
const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// Each proposal's text as one Loro document its authors write on, the
// snapshot it saves and the body it merged, as an editor's browser holds
// them.
const docs = new Map<string, LoroDoc>()
async function write(proposal: string, actor: string, blocks: { type?: string; text: string }[]) {
  const doc = docs.get(proposal) ?? createDoc(BigInt(docs.size + 11))
  docs.set(proposal, doc)
  const held = await one<{ body: Uint8Array | null }>('SELECT body FROM proposal.proposal WHERE id = $1', [proposal])
  edits.patch(doc, undefined, outline(blocks, `${proposal}'s text`))
  doc.commit()
  return saveBody(
    { proposal, snapshot: doc.export({ mode: 'snapshot' }), base: baseOf(held.body ? new Uint8Array(held.body) : null), contributors: [actor] },
    as(actor),
  )
}

const ids = { saturday: '', sunday: '' }

before(async () => {
  await su.connect()
  await on('2026-11-20')
})

after(async () => {
  await app.end()
  await su.end()
})

test('a proposal is drafted, co-authored, revised and published; another is revised twice, and the fixture\'s rates by seniority withdrawn', async () => {
  const saturday = settled(await draft({ title: 'Open the studio on Saturday mornings' }, as(lea))).proposal
  assert.equal(saturday, 'p-7', 'numbered on from the fixture’s last')
  ids.saturday = saturday
  settled(await write(saturday, lea, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }]))

  // Thomas is no author yet: his save is refused, saying who may add him.
  const astray = await write(saturday, thomas, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }, { text: 'Thomas was here.' }])
  assert.match(reason(astray), new RegExp(`only the authors of ${saturday} change it: one of them may add you as an author`))
  docs.delete(saturday)

  // Léa adds him; he writes on it, and it is refused publishing until a revision freezes it.
  settled(await add({ proposal: saturday, person: thomas }, as(lea)))
  assert.match(reason(await add({ proposal: saturday, person: thomas }, as(lea))), new RegExp(`the person named is an author of ${saturday} already`))
  settled(await write(saturday, thomas, [
    { text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' },
    { type: 'bullet', text: 'Two members a Saturday, by a rota, each taking a weekday off in its place.' },
  ]))
  assert.match(reason(await publish({ proposal: saturday }, as(lea))), new RegExp(`${saturday} has no revision yet: save one of its text`))
  assert.equal(settled(await revise({ proposal: saturday, note: 'Mornings only, by a rota' }, as(thomas))).revision, 1)
  assert.match(reason(await revise({ proposal: saturday, note: 'Again' }, as(lea))), new RegExp(`${saturday}@2 holds the text ${saturday}@1 holds: change its text before saving a revision`))
  assert.equal(settled(await publish({ proposal: saturday }, as(lea))).opened, '2026-11-20')

  // Amina's, revised for the market season.
  const sunday = settled(await draft({ title: 'Open on Sunday afternoons instead' }, as(amina))).proposal
  ids.sunday = sunday
  settled(await write(sunday, amina, [{ text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' }]))
  settled(await revise({ proposal: sunday, note: 'First draft' }, as(amina)))
  settled(await publish({ proposal: sunday }, as(amina)))
  settled(await write(sunday, amina, [
    { text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' },
    { type: 'bullet', text: 'From April to September only, when the market runs.' },
  ]))
  assert.equal(settled(await revise({ proposal: sunday, note: 'Market season only' }, as(amina))).revision, 2)

  // Julien withdraws the rates by seniority he and Sofia wrote.
  settled(await withdraw({ proposal: 'p-2' }, as(julien)))
  assert.deepEqual(await one('SELECT state, to_char(ended, \'YYYY-MM-DD\') AS ended FROM proposal.proposal WHERE id = $1', ['p-2']), { state: 'withdrawn', ended: '2026-11-20' })
})

test('no motion weighs a proposal: neither kind is listed, so the New form offers neither', async () => {
  assert.deepEqual((await su.query(`SELECT kind FROM motion.carries WHERE kind IN ('proposal', 'choice')`)).rows, [])
  assert.deepEqual(await one('SELECT state, motion FROM proposal.proposal WHERE id = $1', [ids.saturday]), { state: 'open', motion: null })
})

// Waits until the page's main text holds `text`.
async function shows(page: Page, text: string, what: string) {
  for (let i = 0; i < 100; i++) {
    if (((await page.locator('main').first().textContent()) ?? '').includes(text)) {
      return
    }
    await page.waitForTimeout(100)
  }
  assert.fail(`${what}: never showed ${JSON.stringify(text)}`)
}

eachBrowser((name, launch) => {
  test(`${name}: the proposals' board, a proposal's page and its revisions`, async () => {
    mkdirSync(shots, { recursive: true })
    const { base, stop } = await serve()
    const browser = await launch()
    const errors: string[] = []
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        await signIn(context, base, lea)
        // Each visit is a page of its own, left open until the end, so no
        // page is navigated away while a body's session opens.
        const visit = async (path: string, text: string, shot: string) => {
          const page = await context.newPage()
          page.on('pageerror', (e) => errors.push(`${path}: ${e.message}`))
          await page.goto(`${base}${path}`)
          await shows(page, text, `${name} ${scheme} ${path}`)
          await page.screenshot({ path: `${shots}/${shot}-${name}-${scheme}.png`, fullPage: true })
          return page
        }
        const board = await visit('/proposals', 'Open on Sunday afternoons instead', 'proposals')
        await shows(board, 'withdrawn', `${name}: the board's lane of proposals withdrawn`)
        const page = await visit(`/proposals/${ids.sunday}`, 'Market season only', 'proposal')
        await page.waitForSelector('[data-body]:not([data-state=opening])', { timeout: 20_000 })
        await page.screenshot({ path: `${shots}/proposal-${name}-${scheme}.png`, fullPage: true })
        await visit(`/proposals/${ids.sunday}?tab=revisions`, 'From April to September only', 'revisions')
        await context.close()
      }
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
    }
  })
})
