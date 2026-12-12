// A motion of two or more options counted by its procedure's ranked
// method (motion's index.md, "The count"), end to end on a seeded
// Lanterne, through the handlers: the seeded surplus vote, m-2026-030,
// is counted by Ranked Pairs and carries the training fund, its options
// read by a reader of the assembly's motions and by no one who reads
// none; the same vote put again, each option with its own action, nine
// of the assembly's ten members casting the ballots its doc works, is
// closed under consent, each stance its ballot's, counted by Ranked
// Pairs, the training fund carried and only its action carried out; and
// put under the fixture's runoff assembly, which counts by instant
// runoff, it is counted round by round, the tool library carried. Each
// page's Vote panel draws its count, the head-to-head table or the
// rounds, and the outcome, in every browser, light and dark. Its log
// folds row for row. `SHOTS` names where its screenshots go. Run by
// `cella test e2e ranked`.
// browsers: one after another, each reading the motions the handlers closed
// covers: membership-motion motion

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { register } from 'node:module'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import type { Offer } from '@cella/org-motion/models'
import { type Deps, single } from '@cella/org-db'
import { eachBrowser, hydrated, serve, signIn } from './browser.ts'
import { evolved, folded, unfold } from './fold.ts'
import { reader, sign } from './lanterne.ts'

// The shell's server reads the slices' client sides, whose components and
// the kit's icons no test renders: stubbed, as the options scenario does.
const stub = `
const names = ['goto', 'refreshAll', 'invalidate', 'invalidateAll', 'applyAction', 'enhance', 'deserialize', 'page', 'navigating', 'updated']
export async function resolve(spec, ctx, next) {
  if (spec.endsWith('.svelte') || spec.endsWith('.css') || spec.startsWith('$app/') || spec.startsWith('phosphor-svelte/')) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export default {};' + names.map((n) => 'export const ' + n + ' = () => {};').join('')), shortCircuit: true }
  }
  return next(spec, ctx)
}`
register(`data:text/javascript,${encodeURIComponent(stub)}`)
const { reacting } = await import('../src/lib/server/slices.ts')
const { closed } = await import('./closed.ts')

const castBallot = single(motionApi.castBallot)

const shots = process.env.SHOTS ?? '.data/shots/ranked'
const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
// Paul left in 2025: no seat, so he reads none of the assembly's motions.
const outsider = at('paul')
const assembly = ['camille', 'yusuf', 'hugo', 'malik', 'julien', 'amina', 'thomas', 'lea', 'chloe', 'sofia'].map(at)

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
// A ballot's deps with every slice's reactions, so its stance follows it.
const casting = (actor: string): Deps => reacting(as(actor))
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// A rule the assembly may adopt, one per option, each its own rate.
const rule = (rate: number) => ({
  kind: 'policy',
  args: { kind: 'rule', wording: `The surplus goes to its fund at {rate: ${rate} % | less is stricter} of the year's result` },
})

// The surplus vote's ballots, as its doc works them: four rank the tool
// library, then the training fund, then the solidarity fund; three the
// solidarity fund, then the training fund, then the tool library; two
// the training fund, then the tool library, then the solidarity fund;
// none of these last on each. The tenth member casts none.
const surplus = [
  ...Array(4).fill({ 1: 1, 2: 2, 3: 3, none: 4 }),
  ...Array(3).fill({ 3: 1, 2: 2, 1: 3, none: 4 }),
  ...Array(2).fill({ 2: 1, 1: 2, 3: 3, none: 4 }),
] as Record<string, number>[]
const funds = ['A tool library', 'A training fund', 'A solidarity fund']

const motions = { pairs: '', runoff: '' }

async function cast(motion: string) {
  for (const [i, ranks] of surplus.entries()) {
    settled(await castBallot({ motion, member: assembly[i], ranks }, casting(assembly[i])))
  }
}

test.before(async () => {
  await su.connect()
  await on('2026-11-07')
})

test.after(async () => {
  await app.end()
  await su.end()
})

test('the seeded surplus vote is counted by Ranked Pairs and carries the training fund; its options read by a reader of the assembly\'s motions and no one else', async () => {
  assert.deepEqual(await one('SELECT method, chosen, outcome FROM motion.option_count($1)', ['m-2026-030']), { method: 'ranked-pairs', chosen: '2', outcome: 'carried' })
  assert.equal((await one<{ p: boolean }>('SELECT motion.passes($1) AS p', ['m-2026-030'])).p, true)
  assert.deepEqual(
    (await all<{ stance: string }>('SELECT DISTINCT stance FROM motion.vote WHERE motion = $1', ['m-2026-030'])).map((v) => v.stance),
    ['consent'],
    'under consent, each ballot ranking an option above none of these gives Consent',
  )
  const seeded = (await motionApi.motion(reader(app, camille), ['m-2026-030']))[0]
  assert.deepEqual(
    seeded?.options.map((o) => [o.n, o.text, o.link ?? null, o.version ?? null]),
    [
      [1, 'A tool library members borrow from', 'documents/tool-library', 'tool-library@1'],
      [2, 'A training fund for courses and conferences', null, null],
      [3, 'A solidarity fund for members in hardship', null, null],
    ],
  )
  assert.deepEqual(await motionApi.motion(reader(app, outsider), ['m-2026-030']), [], 'one who reads none of the assembly\'s motions reads it and its options not at all')
  assert.equal((await one<{ ranked: string }>(`SELECT ranked FROM motion.procedure WHERE id = 'runoff'`)).ranked, 'instant-runoff', 'the fixture\'s runoff assembly counts by instant runoff')
})

test('the surplus vote put again under consent, each stance its ballot\'s, carries the training fund, and only its action is carried out', async () => {
  const options: Offer[] = funds.map((text, i) => ({ text, actions: [i + 1] }))
  motions.pairs = settled(
    await propose({ circle: 'ag', title: 'Where the surplus goes', deadline: '2026-11-21', body: '', options, actions: [rule(10), rule(20), rule(30)] }, as(camille)),
  ).motion
  assert.equal((await one<{ ranked: string }>('SELECT p.ranked FROM motion.motion d JOIN motion.procedure p ON p.id = d.procedure WHERE d.id = $1', [motions.pairs])).ranked, 'ranked-pairs')
  await cast(motions.pairs)
  assert.deepEqual(
    (await all<{ stance: string }>('SELECT DISTINCT stance FROM motion.vote WHERE motion = $1', [motions.pairs])).map((v) => v.stance),
    ['consent'],
    'each ballot gives its member\'s stance, Consent under consent',
  )
  await on('2026-11-21')
  const ofPairs = await closed(motions.pairs, as(camille))
  const count = await one<{ method: string; chosen: string; outcome: string }>('SELECT method, chosen, outcome FROM motion.option_count($1)', [motions.pairs])
  assert.deepEqual(count, { method: 'ranked-pairs', chosen: '2', outcome: 'carried' })
  assert.equal((await one<{ c: number }>('SELECT motion.chosen($1) AS c', [motions.pairs])).c, 2)
  assert.deepEqual(ofPairs.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  assert.deepEqual(
    (await all<{ id: string }>('SELECT id FROM policy.policy WHERE motion = $1', [motions.pairs])).map((p) => p.id),
    [`${motions.pairs}/2`],
    'only the training fund\'s rule is adopted',
  )
})

test('the same vote under the fixture\'s runoff assembly is counted round by round, and carries the tool library', async () => {
  // The host stages the assembly's procedure, as only a superuser may: no
  // write sets one yet. A motion of options alone acts under no mandate,
  // so its circle's procedure decides it.
  await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'runoff' WHERE id = 'ag'; RESET cella.unbound")
  try {
    motions.runoff = settled(
      await propose({ circle: 'ag', title: 'Where the surplus goes, by runoff', deadline: '2026-12-05', body: '', options: funds.map((text) => ({ text })), actions: [] }, as(camille)),
    ).motion
    assert.equal((await one<{ procedure: string }>('SELECT procedure FROM motion.motion WHERE id = $1', [motions.runoff])).procedure, 'runoff')
    await cast(motions.runoff)
  } finally {
    // The staged procedure goes back, so the log folds into the state the
    // scenario leaves.
    await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'consent' WHERE id = 'ag'; RESET cella.unbound")
  }
  await on('2026-12-05')
  settled(await close({ motion: motions.runoff }, as(camille)))
  const count = await one<{ method: string; rows: { round: number; candidate: string; n: number; gone: boolean }[]; chosen: string; outcome: string }>(
    'SELECT method, rows, chosen, outcome FROM motion.option_count($1)',
    [motions.runoff],
  )
  assert.deepEqual([count.method, count.chosen, count.outcome], ['instant-runoff', '1', 'carried'])
  assert.deepEqual(
    count.rows.filter((r) => r.gone).map((r) => [r.round, r.candidate]),
    [[1, 'none'], [2, '2']],
    'none of these goes first, then the training fund',
  )
  assert.equal((await one<{ p: boolean }>('SELECT motion.passes($1) AS p', [motions.runoff])).p, true)
})

eachBrowser((name, launch) => {
  test(`${name}: each motion's Vote panel draws its count, the head-to-head table or the rounds, and the option carried, light and dark`, async () => {
    mkdirSync(shots, { recursive: true })
    const { base, stop } = await serve()
    const browser = await launch()
    try {
      for (const scheme of ['light', 'dark'] as const) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 1100 }, colorScheme: scheme, extraHTTPHeaders: { 'x-forwarded-proto': 'http' } })
        try {
          await signIn(context, base, camille)
          const page = await context.newPage()
          const errors: string[] = []
          page.on('pageerror', (e) => errors.push(e.message))
          for (const [motion, method, heads, carries] of [
            [motions.pairs, 'Ranked Pairs', ['Over 1', 'Over none', 'Locked'], 'Option 2: A training fund is carried'],
            [motions.runoff, 'instant runoff', ['Round 1', 'Round 3', 'Went'], 'Option 1: A tool library is carried'],
          ] as const) {
            const where = `${name}, ${scheme}, ${method}`
            await page.goto(`${base}/motions/${motion}`)
            // Not `networkidle` alone: no browser promises a quiet network
            // within the window a test can wait. The count is what this
            // visit needs.
            const counted = page.getByText(`Counted by ${method}`)
            await counted.waitFor()
            await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
            await hydrated(page)
            const table = page.locator('table').filter({ hasText: 'None of these' })
            for (const head of heads) {
              await table.getByRole('columnheader', { name: head }).waitFor()
            }
            assert.equal(await table.getByRole('row').count(), 5, `${where}: a header and a row for each option and none of these`)
            await page.getByText(carries).waitFor()
            await page.screenshot({ path: `${shots}/ranked-${method.replace(' ', '-').toLowerCase()}-${name}-${scheme}.png`, fullPage: true })
          }
          assert.deepEqual(errors, [], `${name}, ${scheme}: no page error`)
        } finally {
          await context.close()
        }
      }
    } finally {
      await browser.close()
      await stop()
    }
  })
})

test('the motions\' state, evolved from the log by their models, matches their fold row for row', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
  const db = su.database ?? ''
  try {
    assert.match(folded(db), /matches .* row for row/)
    const replayed = await evolved(db)
    assert.ok(replayed.motions > 0, 'the log evolves the motions')
    assert.deepEqual(replayed.differ, [])
  } finally {
    await unfold(db)
  }
})
