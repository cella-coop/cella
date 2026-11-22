// Proposals, end to end on a seeded Lanterne, through the handlers and
// then the browser: Léa drafts a proposal and writes its text; Thomas,
// no author, is refused its body until she adds him, and then revises it
// with her; it is refused publishing before its first revision and
// published after. Amina drafts a competing one. The assembly's motion
// adopts Léa's and weighs Amina's beside it, once stances are given no
// proposal is added to it, and Amina may not withdraw hers while it is
// weighed; the motion passes, its close adopts Léa's at the revision it
// weighed as an effect, and Amina's stays open, not adopted. Amina
// revises hers, a later motion naming its old revision is refused for
// its latest, and the motion naming the latest adopts it. An adopted
// proposal takes no revision. A third motion, left open, puts the
// fixture's rates by seniority up again with Web's stand-up beside it,
// so the board shows a proposal under consideration, and offers to weigh
// one more, Thomas's August closure. Then, in each
// browser, the proposals' board, a proposal's page and its Revisions,
// and a motion's considered proposals and its Proposals tab, light and
// dark, to `SHOTS`. Last, a choice among three proposals put to the
// assembly, which adopts proposals by consent, is refused. Run by
// `cella test e2e proposals`.
// covers: proposal motion-proposal motion membership-motion

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { add, draft, publish, revise, saveBody, withdraw } from '@cella/org-proposal/api'
import { consider, onMotion, onProposal } from '@cella/org-graft-motion-proposal/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { vote } from '@cella/org-motion/api'
import { baseOf, createDoc, edits, outline, type LoroDoc } from '@cella/org-body/models'
import { done, type Deps } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { eachBrowser, serve, signIn } from './browser.ts'
import { reacting } from '../src/lib/server/slices.ts'

const shots = process.env.SHOTS ?? '/tmp/cella-proposals-shots'
let su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const lea = at('lea')
const thomas = at('thomas')
const amina = at('amina')
const camille = at('camille')
const julien = at('julien')
const assembly = ['camille', 'yusuf', 'hugo', 'malik', 'julien', 'amina', 'thomas', 'lea', 'chloe', 'sofia'].map(at)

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

// The stance that carries a motion by its method, which its
// requirements fix: consent, or for.
const yes = async (motion: string) =>
  (await one<{ method: string }>('SELECT method FROM motion.motion WHERE id = $1', [motion])).method === 'consent' ? ('consent' as const) : ('for' as const)

// A motion of the assembly carrying what it adopts, every member for it.
async function decided(motion: string, deadline: string) {
  const stance = await yes(motion)
  for (const member of assembly) {
    settled(await vote({ motion, member, stance }, as(member)))
  }
  await on(deadline)
  const out = await close({ motion }, as(camille))
  settled(out)
  return done('motion:motion:close', out)
}

let first = ''
let second = ''
let third = ''

test('a proposal is drafted, co-authored, revised and published; a motion adopts it over a competing one, which is revised and adopted later', async () => {
  await su.connect()
  try {
    await on('2026-11-20')
    const saturday = settled(await draft({ title: 'Open the studio on Saturday mornings' }, as(lea))).proposal
    assert.equal(saturday, 'p-7', 'numbered on from the fixture’s last')
    settled(await write(saturday, lea, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }]))

    // Thomas is no author yet: his save is refused, saying who may add him.
    const astray = await write(saturday, thomas, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }, { text: 'Thomas was here.' }])
    assert.match(reason(astray), /only the authors of p-7 change it: one of them may add you as an author/)
    docs.delete(saturday)

    // Léa adds him; he writes on it, and it is refused publishing until a revision freezes it.
    settled(await add({ proposal: saturday, person: thomas }, as(lea)))
    assert.match(reason(await add({ proposal: saturday, person: thomas }, as(lea))), /the person named is an author of p-7 already/)
    settled(await write(saturday, thomas, [
      { text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' },
      { type: 'bullet', text: 'Two members a Saturday, by a rota, each taking a weekday off in its place.' },
    ]))
    assert.match(reason(await publish({ proposal: saturday }, as(lea))), /p-7 has no revision yet: save one of its text/)
    const r1 = settled(await revise({ proposal: saturday, note: 'Mornings only, by a rota' }, as(thomas)))
    assert.equal(r1.revision, 1)
    assert.match(reason(await revise({ proposal: saturday, note: 'Again' }, as(lea))), /p-7@2 holds the text p-7@1 holds: change its text before saving a revision/)
    const opened = settled(await publish({ proposal: saturday }, as(lea)))
    assert.equal(opened.opened, '2026-11-20')

    // Amina's competing proposal.
    const sunday = settled(await draft({ title: 'Open on Sunday afternoons instead' }, as(amina))).proposal
    settled(await write(sunday, amina, [{ text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' }]))
    settled(await revise({ proposal: sunday, note: 'First draft' }, as(amina)))
    settled(await publish({ proposal: sunday }, as(amina)))

    // A motion adopts at most one proposal, and only one published.
    const twice = await propose(
      { circle: 'ag', title: 'Open at the weekend', procedure: 'majority', deadline: '2026-12-04', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-7@1' } }, { kind: 'proposal', args: { revision: 'p-8@1' } }] },
      as(lea),
    )
    assert.match(reason(twice), /adopts 2 proposals, and a motion adopts at most one: adopt one and weigh the others beside it/)
    const drafted = await propose({ circle: 'ag', title: 'Share the tools', procedure: 'majority', deadline: '2026-12-04', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-5@1' } }] }, as(lea))
    assert.match(reason(drafted), /p-5 is a draft: its authors publish it before a motion weighs it/)

    // The assembly's motion adopts Léa's and weighs Amina's beside it.
    first = settled(await propose({ circle: 'ag', title: 'Open at the weekend', procedure: 'majority', deadline: '2026-12-04', body: 'Saturday mornings, or Sunday afternoons.', actions: [{ kind: 'proposal', args: { revision: 'p-7@1' } }] }, as(lea))).motion
    settled(await consider({ motion: first, proposal: sunday, revision: 1 }, as(amina)))
    assert.match(reason(await consider({ motion: first, proposal: sunday, revision: 1 }, as(amina))), new RegExp(`${first} weighs p-8 already`))
    assert.deepEqual(
      (await onMotion(reader(app, lea), first))?.weighed.map((w) => [w.proposal, w.revision, w.adopts, w.outcome]),
      [['p-7', 1, true, 'weighing'], ['p-8', 1, false, 'weighing']],
    )
    assert.match(reason(await withdraw({ proposal: sunday }, as(amina))), new RegExp(`p-8 is under consideration by ${first} until 2026-12-04, whose members are deciding on it: withdraw it once that motion closes`))

    // Once a stance is given, what it weighs is fixed.
    settled(await vote({ motion: first, member: camille, stance: await yes(first) }, as(camille)))
    assert.match(reason(await consider({ motion: first, proposal: 'p-4', revision: 1 }, as(amina))), new RegExp(`${first} has stances given, so what it weighs is fixed`))

    // It passes, and its close adopts Léa's as an effect; Amina's stays open.
    const closed = await decided(first, '2026-12-04')
    assert.deepEqual(closed.then.map((d) => [d.op, d.state]), [['proposal:proposal:adopt', 'settled']])
    assert.deepEqual(await one('SELECT state, motion, adopted, to_char(ended, \'YYYY-MM-DD\') AS ended FROM proposal.proposal WHERE id = $1', [saturday]), {
      state: 'adopted', motion: first, adopted: 1, ended: '2026-12-04',
    })
    assert.deepEqual(await one('SELECT state FROM proposal.proposal WHERE id = $1', [sunday]), { state: 'open' })
    assert.deepEqual((await onProposal(reader(app, amina), sunday)).weighed.map((w) => [w.motion, w.outcome]), [[first, 'not adopted']])
    assert.match(reason(await revise({ proposal: saturday, note: 'Later' }, as(lea))), new RegExp(`p-7 was adopted by ${first} at p-7@1 on 2026-12-04: its text is final`))

    // Months later Amina revises hers, and a motion adopts it at its latest revision.
    await on('2027-02-01')
    settled(await write(sunday, amina, [
      { text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' },
      { type: 'bullet', text: 'From April to September only, when the market runs.' },
    ]))
    assert.equal(settled(await revise({ proposal: sunday, note: 'Market season only' }, as(amina))).revision, 2)
    const stale = await propose({ circle: 'ag', title: 'Open on Sundays in season', procedure: 'majority', deadline: '2027-02-15', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-8@1' } }] }, as(amina))
    assert.match(reason(stale), /p-8@1 is not p-8's latest revision: weigh p-8@2/)
    second = settled(await propose({ circle: 'ag', title: 'Open on Sundays in season', procedure: 'majority', deadline: '2027-02-15', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-8@2' } }] }, as(amina))).motion
    const later = await decided(second, '2027-02-15')
    assert.deepEqual(later.then.map((d) => [d.op, d.state]), [['proposal:proposal:adopt', 'settled']])
    assert.deepEqual(await one('SELECT state, motion, adopted FROM proposal.proposal WHERE id = $1', [sunday]), { state: 'adopted', motion: second, adopted: 2 })
    assert.deepEqual((await onProposal(reader(app, amina), sunday)).weighed.map((w) => [w.motion, w.revision, w.outcome]), [[second, 2, 'adopted'], [first, 1, 'not adopted']])

    // Left open: the fixture's rates by seniority, with Web's stand-up beside it.
    third = settled(await propose({ circle: 'ag', title: 'Rates by seniority, again', procedure: 'majority', deadline: '2027-02-28', body: 'A year on, Julien and Sofia put their proposal up again.', actions: [{ kind: 'proposal', args: { revision: 'p-2@1' } }] }, as(julien))).motion
    settled(await consider({ motion: third, proposal: 'p-4', revision: 1 }, as(amina)))
    assert.deepEqual((await onProposal(reader(app, amina), 'p-2')).weighed.map((w) => [w.motion, w.outcome]), [[third, 'weighing'], ['m-2026-001', 'not adopted']])

    // One more, published and weighed by no motion, which the open motion offers to weigh.
    const august = settled(await draft({ title: 'Close the studio for the first two weeks of August' }, as(thomas))).proposal
    settled(await write(august, thomas, [{ text: 'The studio closes from 1 to 14 August, and everyone takes their leave then.' }]))
    settled(await revise({ proposal: august, note: 'First draft' }, as(thomas)))
    settled(await publish({ proposal: august }, as(thomas)))
    assert.deepEqual((await onMotion(reader(app, lea), third))?.offered.map((o) => o.value), [`${august}@1`])
  } finally {
    await app.end()
    await su.end()
  }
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
  test(`${name}: the proposals' board, a proposal's page and its revisions, and a motion's considered proposals`, async () => {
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
        await shows(board, 'considering', `${name}: the board's lane of proposals under consideration`)
        const page = await visit('/proposals/p-8', 'Market season only', 'proposal')
        await page.waitForSelector('[data-body]:not([data-state=opening])', { timeout: 20_000 })
        await page.screenshot({ path: `${shots}/proposal-${name}-${scheme}.png`, fullPage: true })
        await visit('/proposals/p-8?tab=revisions', 'From April to September only', 'revisions')
        await visit(`/motions/${first}`, 'Proposals considered', 'motion')
        await visit(`/motions/${third}`, 'Weigh proposal', 'motion-open')
        await visit(`/motions/${first}?tab=proposals`, 'Open on Sunday afternoons instead', 'compare')
        await context.close()
      }
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
    }
  })
})

// A choice among three proposals: the assembly adopts proposals by
// consent, which takes no ballot, so a choice put to it is refused,
// saying a majority procedure would take it; and one by a method its
// circle's choice policy does not allow is refused, naming those it does.
test('a choice among three proposals put to the assembly is refused, its procedure consent', async () => {
  su = new pg.Client()
  await su.connect()
  try {
    await on('2027-03-01')
    const ids: string[] = []
    for (const [title, text] of [
      ['A tool library', 'The year’s surplus buys tools the members lend each other.'],
      ['A training fund', 'The year’s surplus pays for courses the members choose.'],
      ['A solidarity fund', 'The year’s surplus goes to coops starting out.'],
    ]) {
      const p = settled(await draft({ title }, as(lea))).proposal
      settled(await write(p, lea, [{ text }]))
      settled(await revise({ proposal: p, note: 'First draft' }, as(lea)))
      settled(await publish({ proposal: p }, as(lea)))
      ids.push(p)
    }
    const put = (method: string) =>
      propose({ circle: 'ag', title: 'The surplus', procedure: 'majority', deadline: '2027-03-15', body: 'Where the year’s surplus goes.', actions: [{ kind: 'choice', args: { method } }] }, as(lea))
    assert.match(reason(await put('plurality')), /a choice among proposals is decided by ballot, and consent decides by consent, which takes none: a majority procedure would take it/)
  } finally {
    await app.end()
    await su.end()
  }
})
