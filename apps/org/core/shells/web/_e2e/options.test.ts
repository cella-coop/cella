// A motion's options (motion's index.md, "Options"), end to end on a
// seeded Lanterne, through the handlers: a motion of the assembly offering
// three options, one linking the statutes at a version and one attaching
// a file, each with its own action, is proposed, its page lists them, the
// statutes' Linked from names the motion, and a reader who reads no
// document of a circle sees a link to one as Restricted; a link to a
// version hashing otherwise than it names is refused, and so is an action
// of no option in a motion of two; the motion of three takes a ranked
// ballot ranking every option and none of these, which gives its member's
// stance, and no stance of its own; closed, a motion of one option carries
// its action, while one of three carries only the action of the option
// its ballots carry, the first, ranked above none of these by all. Its log
// folds row for row, and motion's and blob's evolves replay it. Run by
// `cella test e2e options`.
// covers: document

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { register } from 'node:module'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { propose } from '@cella/org-graft-membership-motion/api'
import type { Offer } from '@cella/org-motion/models'
import { type Deps, single } from '@cella/org-db'
import { evolved, folded, unfold } from './fold.ts'
import { reader, sign } from './lanterne.ts'

// The shell's server reads the slices' client sides, whose components and
// the kit's icons no test renders: stubbed, as the refs scenario does.
const stub = `
const names = ['goto', 'refreshAll', 'invalidate', 'invalidateAll', 'applyAction', 'enhance', 'deserialize', 'page', 'navigating', 'updated']
export async function resolve(spec, ctx, next) {
  if (spec.endsWith('.svelte') || spec.endsWith('.css') || spec.startsWith('$app/') || spec.startsWith('phosphor-svelte/')) {
    return { url: 'data:text/javascript,' + encodeURIComponent('export default {};' + names.map((n) => 'export const ' + n + ' = () => {};').join('')), shortCircuit: true }
  }
  return next(spec, ctx)
}`
register(`data:text/javascript,${encodeURIComponent(stub)}`)
const { linking } = await import('#lib/server/calls.ts')
const { onMotion } = await import('@cella/org-graft-document-motion/api')
const { reacting } = await import('../src/lib/server/slices.ts')
const { closed } = await import('./closed.ts')

const vote = single(motionApi.vote)
const castBallot = single(motionApi.castBallot)

const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
const yusuf = at('yusuf')
const ines = at('ines')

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
  args: { kind: 'rule', wording: `Associations and small coops pay the solidarity rate, {rate: ${rate} % | less is stricter} below the rate card` },
})

// A version as an option pins it: its document's Ref, its id and its hash.
const pin = async (version: string) => {
  const v = await one<{ document: string; hash: string }>(`SELECT document, encode(hash, 'hex') AS hash FROM document.version WHERE id = $1`, [version])
  return { ref: `documents/${v.document}`, version, hash: v.hash }
}
const pdf = { name: 'tool-library.pdf', type: 'application/pdf', bytes: Buffer.from('%PDF-1.4\n% the tool library\n%%EOF\n').toString('base64') }

const motions = { three: '', one: '', web: '' }

before(async () => {
  await su.connect()
  await on('2026-11-07')
})

after(async () => {
  await app.end()
  await su.end()
})

test('a motion of three options, one linking the statutes at a version and one attaching a file, each with its action, is proposed', async () => {
  const options: Offer[] = [
    { text: 'Pay associations ten percent below the rate card', actions: [1] },
    { text: 'Pay them twenty percent below, as the statutes allow', link: await pin('statutes@2'), actions: [2] },
    { text: 'Pay them thirty percent below, as the attached study argues', file: pdf, actions: [3] },
  ]
  const out = settled(
    await propose({ circle: 'ag', title: 'The solidarity rate', deadline: '2026-11-21', body: '', options, actions: [rule(10), rule(20), rule(30)] }, as(camille)),
  )
  motions.three = out.motion
  assert.deepEqual(
    await all(`SELECT n, text, link, version, attachment IS NOT NULL AS file FROM motion.option WHERE motion = $1 ORDER BY n`, [motions.three]),
    [
      { n: 1, text: options[0].text, link: null, version: null, file: false },
      { n: 2, text: options[1].text, link: 'documents/statutes', version: 'statutes@2', file: false },
      { n: 3, text: options[2].text, link: null, version: null, file: true },
    ],
  )
  assert.deepEqual(await all(`SELECT n, option FROM motion.action WHERE motion = $1 ORDER BY n`, [motions.three]), [
    { n: 1, option: 1 }, { n: 2, option: 2 }, { n: 3, option: 3 },
  ])
  const page = (await motionApi.motion(reader(app, camille), [motions.three]))[0]
  assert.deepEqual(page.options.map((o) => [o.n, o.link, o.version, o.file]), [
    [1, null, null, null], [2, 'documents/statutes', 'statutes@2', null], [3, null, null, 'tool-library.pdf'],
  ])
})

test('the statutes\' Linked from names the motion offering them, and a reader who reads no document of a circle sees a link to one as Restricted', async () => {
  await su.query('BEGIN')
  try {
    await su.query('SET LOCAL ROLE cella_app')
    await su.query(`SELECT set_config('cella.actor', $1, true)`, [camille])
    assert.deepEqual((await linking(su, 'documents', 'statutes')).filter((l) => l.sub === 'offers it as an option'), [
      { label: 'The solidarity rate', sub: 'offers it as an option', href: `/motions/${motions.three}`, collection: 'motions' },
    ])
  } finally {
    await su.query('ROLLBACK')
  }
  // A motion of web, whose seats Inès holds, offering the rate card of
  // coordination, where she holds none.
  motions.web = settled(
    await propose(
      { circle: 'web', title: 'Which rate card the site quotes', deadline: '2026-11-21', body: '', options: [{ text: 'The 2027 card', link: await pin('rate-card-2027@2') }, { text: 'None at all' }], actions: [] },
      as(yusuf),
    ),
  ).motion
  const seen = async (actor: string) => (await onMotion(reader(app, actor), [motions.web]))[0].pinned
  assert.deepEqual(await seen(ines), [{ n: 1, version: 'rate-card-2027@2', document: null, title: null }])
  assert.deepEqual(await seen(yusuf), [{ n: 1, version: 'rate-card-2027@2', document: 'rate-card-2027', title: 'Rate card 2027' }])
  assert.equal((await motionApi.motion(reader(app, ines), [motions.web]))[0]?.options[0].link, 'documents/rate-card-2027')
})

test('a link to a version hashing otherwise is refused, and so is an action of no option in a motion of two', async () => {
  const wrong = { ...(await pin('statutes@2')), hash: '0'.repeat(64) }
  const hashed = await propose({ circle: 'ag', title: 'A wrong pin', deadline: '2026-11-21', body: '', options: [{ text: 'The statutes', link: wrong }], actions: [] }, as(camille))
  assert.match(reason(hashed), /statutes@2 does not hash as option 1 of m-2026-\d+ names it/)
  const loose = await propose(
    { circle: 'ag', title: 'A loose action', deadline: '2026-11-21', body: '', options: [{ text: 'One' }, { text: 'Two' }], actions: [rule(15)] },
    as(camille),
  )
  assert.match(reason(loose), /action 1 of m-2026-\d+ to no option, and m-2026-\d+ offers 2; name the option each action belongs to/)
})

test('a motion of options takes a ranked ballot ranking every option and none of these, which gives its member\'s stance', async () => {
  const left = await castBallot({ motion: motions.three, member: camille, ranks: { 1: 1, 2: 2, none: 3 } }, casting(camille))
  assert.match(reason(left), /ballot ranks every option and none of these\. Rank option 3\./)
  assert.match(reason(await vote({ motion: motions.three, member: camille, stance: 'consent' }, as(camille))), /weighs options: a stance on it is its member's latest ballot's/)
  settled(await castBallot({ motion: motions.three, member: camille, ranks: { none: 1, 1: 2, 2: 3, 3: 4 } }, casting(camille)))
  const { method, veto } = await one<{ method: string; veto: boolean }>(
    'SELECT d.method, r.veto FROM motion.motion d JOIN motion.roll r ON r.motion = d.id WHERE d.id = $1 AND r.member = $2',
    [motions.three, camille],
  )
  assert.deepEqual(
    await one('SELECT b.ranks::jsonb AS ranks, v.stance FROM motion.ballot b, motion.vote v WHERE b.motion = $1 AND v.motion = $1 AND v.member = $2 ORDER BY b.receipt DESC, v.receipt DESC LIMIT 1', [motions.three, camille]),
    { ranks: { none: 1, 1: 2, 2: 3, 3: 4 }, stance: method === 'consent' ? (veto ? 'object' : 'abstain') : 'against' },
  )
})

test('closed, a motion of one option carries its action, and one of three only the action of the option its ballots carry', async () => {
  motions.one = settled(
    await propose(
      { circle: 'ag', title: 'The solidarity rate, once', deadline: '2026-11-21', body: '', options: [{ text: 'Pay them a quarter less', actions: [1] }], actions: [rule(25)] },
      as(camille),
    ),
  ).motion
  for (const motion of [motions.three, motions.one]) {
    for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1', [motion])) {
      settled(
        motion === motions.three
          ? await castBallot({ motion, member, ranks: { 1: 1, none: 2, 2: 3, 3: 4 } }, casting(member))
          : await vote({ motion, member, stance: 'consent' }, as(member)),
      )
    }
  }
  await on('2026-11-21')
  const ofThree = await closed(motions.three, as(camille))
  const ofOne = await closed(motions.one, as(camille))
  assert.deepEqual(ofThree.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  assert.deepEqual(ofOne.map((d) => [d.op, d.state, d.reason ?? '']), [['motion:policy:adopt', 'settled', '']])
  assert.deepEqual(
    (await all<{ id: string }>('SELECT id FROM policy.policy WHERE motion = $1', [motions.three])).map((p) => p.id),
    [`${motions.three}/1`],
    'only the first option\'s rule is adopted',
  )
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM policy.policy WHERE motion = $1', [motions.one])).n, 1)
})

test('the motions\' state, the options\' files among it, evolved from the log by their models, matches their fold row for row', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
  const db = su.database ?? ''
  try {
    assert.match(folded(db), /matches .* row for row/)
    const replayed = await evolved(db)
    assert.ok(replayed.motions > 0 && replayed.attachments > 0, 'the log evolves the motions and the attachments')
    assert.deepEqual(replayed.differ, [])
  } finally {
    await unfold(db)
  }
})
