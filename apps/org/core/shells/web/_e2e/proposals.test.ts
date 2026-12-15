// Proposals, end to end on a seeded Lanterne, through the handlers and
// then the browser: Léa drafts a proposal and writes its text; Thomas,
// no author, is refused its body until she adds him, and then revises it
// with her; it is refused publishing before its first revision and
// published after. Amina drafts a competing one. The assembly's motion
// adopting Léa's is a simple motion: it may not weigh Amina's beside it,
// and once stances are given no proposal is added to it; it passes, its
// close adopts Léa's at the revision it weighed as an effect, and
// Amina's stays open, not adopted. Amina
// revises hers, a later motion naming its old revision is refused for
// its latest, and the motion naming the latest adopts it. An adopted
// proposal takes no revision. A third motion, a choice left open, weighs
// the fixture's rates by seniority and Web's stand-up, which Julien may
// not withdraw while it does, so the board shows proposals under
// consideration, and offers to weigh more, the fixture's open two and
// Thomas's August closure. Then, in each
// browser, the proposals' board, a proposal's page and its Revisions,
// and a motion's considered proposals and its Proposals tab, light and
// dark, to `SHOTS`. Then, in each browser, a choice among three
// proposals put to the assembly, which decides by consent, is counted
// by its ranked choice and its winner adopted; and last, once the
// assembly adopts quadratic voting, a choice is counted by it. Run by
// `cella test e2e proposals`.

// browsers: one at a time: each browser drafts and votes through the file's one pair of clients and moves the scope's clock to its own month, which the others read
// covers: proposal motion-proposal motion membership-motion

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import pg from 'pg'
import type { Page } from 'playwright-core'
import { add, draft, publish, revise, saveBody, withdraw } from '@cella/org-proposal/api'
import { cast, consider, onMotion, onProposal } from '@cella/org-graft-motion-proposal/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import * as motionApi from '@cella/org-motion/api'
import { baseOf, createDoc, edits, outline, type LoroDoc } from '@cella/org-body/models'
import { done, type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { choose } from './controls.ts'
import { reacting } from '../src/lib/server/slices.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const shots = process.env.SHOTS ?? '.data/shots/proposals'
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
    assert.equal(saturday, 'p-10', 'numbered on from the fixture’s last')
    settled(await write(saturday, lea, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }]))

    // Thomas is no author yet: his save is refused, saying who may add him.
    const astray = await write(saturday, thomas, [{ text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' }, { text: 'Thomas was here.' }])
    assert.match(reason(astray), /only the authors of p-10 change it: one of them may add you as an author/)
    docs.delete(saturday)

    // Léa adds him; he writes on it, and it is refused publishing until a revision freezes it.
    settled(await add({ proposal: saturday, person: thomas }, as(lea)))
    assert.match(reason(await add({ proposal: saturday, person: thomas }, as(lea))), /the person named is an author of p-10 already/)
    settled(await write(saturday, thomas, [
      { text: 'The studio opens on Saturdays from 9 to 13, for clients who work the week.' },
      { type: 'bullet', text: 'Two members a Saturday, by a rota, each taking a weekday off in its place.' },
    ]))
    assert.match(reason(await publish({ proposal: saturday }, as(lea))), /p-10 has no revision yet: save one of its text/)
    const r1 = settled(await revise({ proposal: saturday, note: 'Mornings only, by a rota' }, as(thomas)))
    assert.equal(r1.revision, 1)
    assert.match(reason(await revise({ proposal: saturday, note: 'Again' }, as(lea))), /p-10@2 holds the text p-10@1 holds: change its text before saving a revision/)
    const opened = settled(await publish({ proposal: saturday }, as(lea)))
    assert.equal(opened.opened, '2026-11-20')

    // Amina's competing proposal.
    const sunday = settled(await draft({ title: 'Open on Sunday afternoons instead' }, as(amina))).proposal
    settled(await write(sunday, amina, [{ text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' }]))
    settled(await revise({ proposal: sunday, note: 'First draft' }, as(amina)))
    settled(await publish({ proposal: sunday }, as(amina)))

    // A motion adopts at most one proposal, and only one published.
    const twice = await propose(
      { circle: 'ag', title: 'Open at the weekend', procedure: 'majority', deadline: '2026-12-04', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-10@1' } }, { kind: 'proposal', args: { revision: 'p-11@1' } }] },
      as(lea),
    )
    assert.match(reason(twice), /adopts 2 proposals, and a motion adopts at most one: adopt one, or weigh them all as a choice among them/)
    const drafted = await propose({ circle: 'ag', title: 'Share the tools', procedure: 'majority', deadline: '2026-12-04', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-5@1' } }] }, as(lea))
    assert.match(reason(drafted), /p-5 is a draft: its authors publish it before a motion weighs it/)

    // The assembly's motion adopts Léa's, a simple motion: it weighs no other.
    first = settled(await propose({ circle: 'ag', title: 'Open at the weekend', procedure: 'majority', deadline: '2026-12-04', body: 'Saturday mornings, or Sunday afternoons.', actions: [{ kind: 'proposal', args: { revision: 'p-10@1' } }] }, as(lea))).motion
    assert.equal(await yes(first), 'consent', 'one proposal alone, the assembly decides it by consent, as any motion')
    assert.match(
      reason(await consider({ motion: first, proposal: sunday, revision: 1 }, as(amina))),
      new RegExp(`${first} adopts one proposal and weighs no other: weigh several proposals as a choice among them`),
    )
    assert.deepEqual((await onMotion(reader(app, lea), first))?.weighed.map((w) => [w.proposal, w.revision, w.adopts, w.outcome]), [['p-10', 1, true, 'weighing']])
    assert.deepEqual((await onMotion(reader(app, lea), first))?.offered, [], 'a simple motion offers nothing to weigh')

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
    assert.deepEqual((await onProposal(reader(app, amina), sunday)).weighed, [])
    assert.match(reason(await revise({ proposal: saturday, note: 'Later' }, as(lea))), new RegExp(`p-10 was adopted by ${first} at p-10@1 on 2026-12-04: its text is final`))

    // Months later Amina revises hers, and a motion adopts it at its latest revision.
    await on('2027-02-01')
    settled(await write(sunday, amina, [
      { text: 'The studio opens on Sundays from 14 to 18, when the market brings people past.' },
      { type: 'bullet', text: 'From April to September only, when the market runs.' },
    ]))
    assert.equal(settled(await revise({ proposal: sunday, note: 'Market season only' }, as(amina))).revision, 2)
    const stale = await propose({ circle: 'ag', title: 'Open on Sundays in season', procedure: 'majority', deadline: '2027-02-15', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-11@1' } }] }, as(amina))
    assert.match(reason(stale), /p-11@1 is not p-11's latest revision: weigh p-11@2/)
    second = settled(await propose({ circle: 'ag', title: 'Open on Sundays in season', procedure: 'majority', deadline: '2027-02-15', body: '', actions: [{ kind: 'proposal', args: { revision: 'p-11@2' } }] }, as(amina))).motion
    const later = await decided(second, '2027-02-15')
    assert.deepEqual(later.then.map((d) => [d.op, d.state]), [['proposal:proposal:adopt', 'settled']])
    assert.deepEqual(await one('SELECT state, motion, adopted FROM proposal.proposal WHERE id = $1', [sunday]), { state: 'adopted', motion: second, adopted: 2 })
    assert.deepEqual((await onProposal(reader(app, amina), sunday)).weighed.map((w) => [w.motion, w.revision, w.outcome]), [[second, 2, 'adopted']])

    // Left open: a choice between the fixture's rates by seniority and Web's stand-up.
    third = settled(await propose({ circle: 'ag', title: 'Rates by seniority, or the stand-up', procedure: 'majority', deadline: '2027-02-28', body: 'A year on, Julien and Sofia put their proposal up again, beside Web’s.', actions: [{ kind: 'choice', args: {} }] }, as(julien))).motion
    settled(await consider({ motion: third, proposal: 'p-2', revision: 1 }, as(julien)))
    settled(await consider({ motion: third, proposal: 'p-4', revision: 1 }, as(amina)))
    assert.deepEqual((await onProposal(reader(app, amina), 'p-2')).weighed.map((w) => [w.motion, w.adopts, w.outcome]), [[third, false, 'weighing']])
    assert.match(reason(await withdraw({ proposal: 'p-2' }, as(julien))), new RegExp(`p-2 is under consideration by ${third} until 2027-02-28, whose members are deciding on it: withdraw it once that motion closes`))

    // One more, published and weighed by no motion, which the open motion offers to weigh.
    const august = settled(await draft({ title: 'Close the studio for the first two weeks of August' }, as(thomas))).proposal
    settled(await write(august, thomas, [{ text: 'The studio closes from 1 to 14 August, and everyone takes their leave then.' }]))
    settled(await revise({ proposal: august, note: 'First draft' }, as(thomas)))
    settled(await publish({ proposal: august }, as(thomas)))
    assert.deepEqual((await onMotion(reader(app, lea), third))?.offered.map((o) => o.value), ['p-8@1', 'p-9@1', `${august}@1`], 'the seeded surplus proposals the choice did not adopt, and the August closure')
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
        const page = await visit('/proposals/p-11', 'Market season only', 'proposal')
        await page.waitForSelector('[data-body]:not([data-state=opening])', { timeout: 20_000 })
        await page.screenshot({ path: `${shots}/proposal-${name}-${scheme}.png`, fullPage: true })
        await visit('/proposals/p-11?tab=revisions', 'From April to September only', 'revisions')
        await visit(`/motions/${first}`, 'Proposals considered', 'motion')
        await visit(`/motions/${third}`, 'Weigh proposal', 'motion-open')
        await visit(`/motions/${third}?tab=proposals`, 'Rates by seniority', 'compare')
        await context.close()
      }
      assert.deepEqual(errors, [], `${name}: the pages threw nothing`)
    } finally {
      await browser.close()
      await stop()
    }
  })
})

// Three proposals drafted, written, revised and published by Léa, for a
// choice to weigh.
async function three(titles: string[]): Promise<string[]> {
  const ids: string[] = []
  for (const title of titles) {
    const p = settled(await draft({ title }, as(lea))).proposal
    settled(await write(p, lea, [{ text: `${title}: what the year’s surplus pays for.` }]))
    settled(await revise({ proposal: p, note: 'First draft' }, as(lea)))
    settled(await publish({ proposal: p }, as(lea)))
    ids.push(p)
  }
  return ids
}

// Waits until `sql` answers a row.
async function until(sql: string, values: unknown[], what: string) {
  for (let i = 0; i < 150; i++) {
    if ((await su.query(sql, values)).rowCount) {
      return
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  assert.fail(`never ${what}`)
}

// A choice among three proposals, put to the assembly, which decides by
// consent and counts its choices by ranked choice, instant-runoff, as
// Lanterne's m-2026-030 did, adopting the tool library by its count. In
// each browser, a month of its own: Léa puts a choice from the New motion
// form, which names the assembly's method, read only, its helper saying
// several proposals are decided by it; three proposals are weighed; she
// casts her ranking on its ballot, the others theirs, Sofia's keeping
// things as they are, which leaves it to the count; at its deadline
// Camille closes it from its page, and the proposal the count chose is
// adopted.
let month = 2
eachBrowser((name, launch) => {
  test(`${name}: a choice among three proposals under consent is put, voted and closed, and the count's winner adopted`, async () => {
    su = new pg.Client()
    await su.connect()
    const mm = String(++month).padStart(2, '0')
    const browser = await launch()
    let served: Awaited<ReturnType<typeof serve>> | undefined
    try {
      await on(`2027-${mm}-01`)
      served = await serve()
      const seeded = await onMotion(reader(app, lea), 'm-2026-030')
      assert.deepEqual([seeded?.choice?.method, seeded?.choice?.count?.adopts], ['instant-runoff', 'p-7'], 'the seeded choice adopted the tool library by its count')
      const [a, b, c] = await three([`Tools to lend (${name})`, `Courses (${name})`, `Loans to new coops (${name})`])

      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(context, served.base, lea)
      const page = await context.newPage()
      await page.goto(`${served.base}/motions`)
      // Not `networkidle` alone: no browser promises a quiet network
      // within the window a test can wait. New is what this visit needs.
      const newButton = page.getByRole('button', { name: 'New', exact: true })
      await newButton.waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)
      await newButton.click()
      const form = page.locator('form').filter({ has: page.getByRole('button', { name: 'Propose' }) })
      await choose(form.locator('[role=combobox][data-name^="f.circle["]'), 'ag')
      await choose(form.locator('[role=combobox][data-name^="f.kind["]'), 'choice')
      await form.locator('[data-who="help"]').waitFor()
      assert.match((await form.innerText()) ?? '', /Instant-runoff/, 'the form names the assembly’s method')
      assert.match((await form.locator('[role=tooltip]').first().textContent()) ?? '', /Several proposals are decided by the circle's voting method/)
      const title = `The surplus (${name})`
      await form.getByLabel('Title').fill(title)
      await form.getByLabel('Deadline').fill(`15/${mm}/2027`)
      await form.getByRole('button', { name: 'Propose' }).click()
      await until('SELECT FROM motion.motion WHERE title = $1', [title], 'proposed')
      const motion = (await one<{ id: string; method: string }>('SELECT id, method FROM motion.motion WHERE title = $1', [title]))
      assert.equal(motion.method, 'consent', 'the assembly decides it by consent')
      for (const p of [a, b, c]) {
        settled(await consider({ motion: motion.id, proposal: p, revision: 1 }, as(lea)))
      }

      // Léa's ranking as drawn, a, b, c, then keeping things as they are.
      await page.goto(`${served.base}/motions/${motion.id}`)
      await shows(page, 'Ballot by instant-runoff', `${name}: the choice's ballot`)
      await page.getByRole('button', { name: 'Cast ballot' }).waitFor()
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(page)
      await page.getByRole('button', { name: 'Cast ballot' }).click()
      await until(`SELECT FROM motion.vote WHERE motion = $1 AND member = $2 AND stance = 'consent'`, [motion.id, lea], 'cast Léa’s ballot')
      await context.close()
      const rank = (...os: string[]) => Object.fromEntries(os.map((o, i) => [o, i + 1]))
      const ballots: [string, Record<string, number>][] = [
        ...['camille', 'yusuf', 'hugo'].map((m) => [m, rank(a, b, c)] as [string, Record<string, number>]),
        ...['malik', 'julien', 'amina'].map((m) => [m, rank(c, b, a)] as [string, Record<string, number>]),
        ['thomas', rank(b, a, c)],
        ['chloe', rank(b, a, c)],
        ['sofia', { keep: 1 }],
      ]
      for (const [m, marks] of ballots) {
        settled(await cast({ motion: motion.id, member: at(m), marks }, as(at(m))))
      }
      assert.deepEqual(await one(`SELECT stance FROM motion.vote WHERE motion = $1 AND member = $2 ORDER BY receipt DESC LIMIT 1`, [motion.id, at('sofia')]), { stance: 'abstain' })

      // At its deadline Camille closes it from its page.
      await served?.stop()
      await on(`2027-${mm}-15`)
      served = await serve()
      const closing = await browser.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
      await signIn(closing, served.base, camille)
      const shut = await closing.newPage()
      await shut.goto(`${served.base}/motions/${motion.id}`)
      await shut.getByRole('button', { name: 'Close motion' }).waitFor()
      await shut.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      await hydrated(shut)
      await shut.getByRole('button', { name: 'Close motion' }).click()
      await until(`SELECT FROM proposal.proposal WHERE id = $1 AND state = 'adopted'`, [a], 'adopted the count’s winner')
      await shut.reload()
      await shows(shut, 'is chosen, and carries against keeping things as they are', `${name}: the count's outcome`)
      await closing.close()
      assert.deepEqual(await one('SELECT motion, adopted FROM proposal.proposal WHERE id = $1', [a]), { motion: motion.id, adopted: 1 })
      assert.deepEqual((await su.query(`SELECT state FROM proposal.proposal WHERE id IN ($1, $2) ORDER BY id`, [b, c])).rows, [{ state: 'open' }, { state: 'open' }])
    } finally {
      await browser.close()
      await served?.stop()
      await app.end()
      await su.end()
    }
  })
})

// The assembly configures another method: a rule counting its choices by
// quadratic votes, sixteen voice credits each, adopted by consent; a
// choice put after it is counted by it, and one costing more than the
// credits refused.
test('a choice put after the assembly adopts quadratic voting is counted by it', async () => {
  su = new pg.Client()
  await su.connect()
  try {
    await on('2027-09-01')
    const rule = settled(await propose({
      circle: 'ag', title: 'Count our choices by quadratic votes', procedure: 'consent', deadline: '2027-09-15', body: '',
      actions: [{ kind: 'policy', args: { kind: 'rule', wording: 'A motion weighing several proposals is counted by {choice_method: quadratic}, each member spending {choice_credits: 16 | less is stricter}' } }],
    }, as(camille))).motion
    await decided(rule, '2027-09-15')
    const sameDay = settled(await propose({ circle: 'ag', title: 'Same day', procedure: 'consent', deadline: '2027-09-30', body: '', actions: [{ kind: 'choice', args: {} }] }, as(lea))).motion
    assert.deepEqual(await one('SELECT method FROM motion_proposal.choice WHERE motion = $1', [sameDay]), { method: 'instant-runoff' }, 'a rule adopted on the day a choice is proposed counts the choices proposed from the next')
    await on('2027-09-16')
    const [a, b, c] = await three(['Quadratic tools', 'Quadratic courses', 'Quadratic loans'])
    const named = await propose({ circle: 'ag', title: 'Named', procedure: 'consent', deadline: '2027-09-30', body: '', actions: [{ kind: 'choice', args: { method: 'schulze' } }] }, as(lea))
    assert.match(reason(named), /a choice is counted by its circle's voting method, quadratic in ag on 2027-09-16: it names none of its own/)
    const motion = settled(await propose({ circle: 'ag', title: 'The surplus, by votes', procedure: 'consent', deadline: '2027-09-30', body: '', actions: [{ kind: 'choice', args: {} }] }, as(lea))).motion
    for (const p of [a, b, c]) {
      settled(await consider({ motion, proposal: p, revision: 1 }, as(lea)))
    }
    assert.match(reason(await cast({ motion, member: lea, marks: { [a]: 4, [b]: 1 } }, as(lea))), /these votes cost 17 voice credits, and each member has 16/)
    for (const [i, m] of assembly.entries()) {
      settled(await cast({ motion, member: m, marks: i < 4 ? { [a]: 3, [b]: 2 } : i < 7 ? { [c]: 4 } : { [b]: 4 } }, as(m)))
    }
    await on('2027-09-30')
    const out = await close({ motion }, as(camille))
    settled(out)
    assert.deepEqual(done('motion:motion:close', out).then.map((d) => [d.op, d.state]), [['proposal:proposal:adopt', 'settled']])
    assert.deepEqual(await one('SELECT state, motion FROM proposal.proposal WHERE id = $1', [b]), { state: 'adopted', motion })
  } finally {
    await app.end()
    await su.end()
  }
})
