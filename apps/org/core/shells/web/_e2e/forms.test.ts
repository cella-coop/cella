// A legal form and its region supply default policies, and the coop sees
// where it left them, end to end on a seeded Lanterne, through the
// handlers: its founding motion took the SCOP SARL's defaults, which its
// circle's page marks, and its statutes leave none; Spain's
// cooperativa de trabajo asociado is offered beside it, California's
// worker cooperative corporation and Great Britain's co-operative
// society; a policy taking a
// default worded otherwise, or one taken already, is refused as it is
// proposed; an ordinary assembly's motion ending one default and
// replacing another with Lanterne's own marks each left, by its action,
// on the motion's page, the circle's and in the statutes generated anew,
// once for each of its four changes; its two taking a default again, one
// with its friendly wording padded and one with it left empty, stand
// taken, and the circle's page marks each Default; and a later
// update of the form marks a default taken as updated, restores none
// left and changes no policy, its new wording taken only by a motion,
// carried; the log folds into a fresh database holding the new wordings,
// the founding's policy taking the old and the motion's the new.
// unfolded: a write stops it: it offers a form's new wordings around the notary, as a release's migration would, which the fresh database the run folds into lacks; it folds its log itself, into one holding them, and replays it
// Run by `cella test e2e forms`.
// tier: smoke

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import { circles, motion as detail } from '@cella/org-motion/api'
import { close, propose } from '@cella/org-graft-membership-motion/api'
import { done, type Deps, single } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { reacting } from '../src/lib/server/slices.ts'
import { cella } from './cluster.ts'
import { unfold } from './fold.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client

const at = (name: string) => `${name}@lanterne.example`
const camille = at('camille')
const assembly = ['camille', 'yusuf', 'hugo', 'malik', 'julien', 'amina', 'thomas', 'lea', 'chloe', 'sofia'].map(at)

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The adopted statutes, line by line.
const statutes = async () =>
  (
    await one<{ version: string; plain: string }>(
      `SELECT v.id AS version, v.plain FROM document.adopted a JOIN document.version v ON v.id = a.version WHERE a.document = 'statutes'`,
    )
  )
// Where each default stands in the assembly today.
const standing = async () =>
  new Map(
    (
      await all<{ id: string; standing: string; left_by: string | null; left_on: string | null }>(
        `SELECT id, standing, left_by, to_char(left_on, 'YYYY-MM-DD') AS left_on FROM policy.standing('ag', '2026-11-21')`,
      )
    ).map((s) => [s.id, s]),
  )

const workShare = "At least {work_share: 25 % | more is stricter} of each year's surplus goes to all the employees as the work share"
const reserves = "At least {reserve_share: 15 % | more is stricter} of each year's surplus goes to the reserves"
const excluding = 'The {circle: ag} circle holds {power: exclude-member}, to exclude a member, by motion'
const admitting = 'The {circle: ag} circle holds {power: admit-member}, to admit members, by motion'

let leaving = ''

before(async () => {
  await su.connect()
  await on('2026-11-07')
})

after(async () => {
  await app.end()
  await su.end()
})

test('Lanterne\'s policies show which are the SCOP SARL\'s defaults, and its statutes leave none', async () => {
  const page = await circles.proposing(reader(app, camille), 'ag')
  assert.ok(page)
  const taking = page.policies.filter((p) => p.takes)
  assert.equal(taking.length, 47)
  assert.ok(taking.every((p) => p.takes?.startsWith('scop-sarl-fr:') && !p.outdated))
  assert.equal(page.policies.find((p) => p.id === 'm-2021-001/5')?.takes, 'scop-sarl-fr:ordinary')
  // Its role mandates and its terms are its own.
  assert.equal(page.policies.find((p) => p.id === 'm-2021-001/12')?.takes, null)
  assert.equal(page.policies.find((p) => p.id === 'm-2021-001/43')?.takes, null)
  assert.deepEqual(page.departures, [])
  assert.deepEqual(await all(`SELECT standing, count(*)::int AS n FROM policy.standing('ag', '2026-11-07') GROUP BY 1`), [{ standing: 'taken', n: 47 }])
  assert.deepEqual(await all(`SELECT * FROM policy.standing('coordination', '2026-11-07')`), [])
  assert.ok((await statutes()).plain.split('\n').includes('These statutes leave none of their legal form\'s defaults.'))
  // Each default that states the law names it, form by form, and none is
  // reviewed yet.
  assert.deepEqual(
    await all(`SELECT form, count(*)::int AS n, count(*) FILTER (WHERE source IS NOT NULL)::int AS sourced, count(*) FILTER (WHERE reviewed IS NOT NULL)::int AS reviewed FROM policy.default GROUP BY form ORDER BY form`),
    [
      { form: 'cta-es', n: 47, sourced: 10, reviewed: 0 },
      { form: 'scop-sarl-fr', n: 47, sourced: 13, reviewed: 0 },
      { form: 'society-gb', n: 39, sourced: 9, reviewed: 0 },
      { form: 'worker-coop-ca', n: 38, sourced: 4, reviewed: 0 },
      { form: 'worker-coop-qc', n: 38, sourced: 0, reviewed: 0 },
    ],
  )
})

test('Spain\'s cooperativa de trabajo asociado is offered beside it, its assembly\'s procedures and the funds\' floors Ley 27/1999\'s, and no work share', async () => {
  assert.deepEqual(await all(`SELECT id, label, region FROM policy.form ORDER BY id`), [
    { id: 'cta-es', label: 'Cooperativa de trabajo asociado', region: 'Spain' },
    { id: 'scop-sarl-fr', label: 'SCOP SARL', region: 'France' },
    { id: 'society-gb', label: 'Co-operative society', region: 'Great Britain' },
    { id: 'worker-coop-ca', label: 'Worker cooperative corporation', region: 'California' },
    { id: 'worker-coop-qc', label: 'Worker cooperative', region: 'Quebec' },
  ])
  assert.deepEqual(
    await all(`SELECT key, kind, source FROM policy.default WHERE form = 'cta-es' AND key IN ('ordinary', 'extraordinary', 'reserves', 'education-fund', 'work-share') ORDER BY n`),
    [
      { key: 'ordinary', kind: 'procedure', source: 'Ley 27/1999 art. 23 and 28.1' },
      { key: 'extraordinary', kind: 'procedure', source: 'Ley 27/1999 art. 28.2' },
      { key: 'reserves', kind: 'rule', source: 'Ley 27/1999 art. 55 and 58.1' },
      { key: 'education-fund', kind: 'rule', source: 'Ley 27/1999 art. 56 and 58.1' },
    ],
  )
  // The practice both forms share is worded alike, so it hashes alike.
  assert.deepEqual(
    await one(`SELECT count(*)::int AS n FROM policy.default e JOIN policy.default f ON f.form = 'scop-sarl-fr' AND f.key = e.key AND f.hash = e.hash WHERE e.form = 'cta-es' AND e.source IS NULL`),
    { n: 37 },
  )
})

test('California\'s worker cooperative corporation is offered too, its members\' approval and the right to resign the Corporations Code\'s, and no rule on the surplus', async () => {
  assert.deepEqual(
    await all(`SELECT key, kind, protected, source FROM policy.default WHERE form = 'worker-coop-ca' AND source IS NOT NULL ORDER BY n`),
    [
      { key: 'ordinary', kind: 'procedure', protected: null, source: 'Corporations Code §12224 and §12462' },
      { key: 'adopt-policy', kind: 'mandate', protected: 'extraordinary', source: 'Corporations Code §12330(b) and §12502(a)' },
      { key: 'end-policy', kind: 'mandate', protected: 'extraordinary', source: 'Corporations Code §12330(b) and §12502(a)' },
      { key: 'withdraw-membership', kind: 'right', protected: 'extraordinary', source: 'Corporations Code §12430(a)' },
    ],
  )
  assert.deepEqual(await all(`SELECT key FROM policy.default WHERE form = 'worker-coop-ca' AND kind = 'rule'`), [])
  // The practice it shares with the SCOP SARL is worded alike, so it
  // hashes alike; its extraordinary assembly is worded as Spain's.
  assert.deepEqual(
    await one(`SELECT count(*)::int AS n FROM policy.default e JOIN policy.default f ON f.form = 'scop-sarl-fr' AND f.key = e.key AND f.hash = e.hash WHERE e.form = 'worker-coop-ca' AND e.source IS NULL`),
    { n: 33 },
  )
})

test('Great Britain\'s co-operative society is offered beside them, its rules\' provisions and the cap on withdrawable shares the 2014 Act\'s, and no reserve', async () => {
  assert.deepEqual(
    await all(`SELECT key, kind, source FROM policy.default WHERE form = 'society-gb' AND key IN ('ordinary', 'extraordinary', 'approve-distribution', 'withdraw-membership', 'share-cap', 'reserves', 'work-share') ORDER BY n`),
    [
      { key: 'ordinary', kind: 'procedure', source: 'CCBS Act 2014 s. 14, matter 5' },
      { key: 'extraordinary', kind: 'procedure', source: 'CCBS Act 2014 s. 14, matter 5, and s. 16' },
      { key: 'approve-distribution', kind: 'mandate', source: 'CCBS Act 2014 s. 14, matter 12' },
      { key: 'withdraw-membership', kind: 'right', source: 'CCBS Act 2014 s. 14, matter 11' },
      { key: 'share-cap', kind: 'rule', source: 'CCBS Act 2014 s. 24 and s. 14, matter 7' },
    ],
  )
  // The practice every form shares is worded alike, so it hashes alike.
  assert.deepEqual(
    await one(`SELECT count(*)::int AS n FROM policy.default e JOIN policy.default f ON f.form = 'scop-sarl-fr' AND f.key = e.key AND f.hash = e.hash WHERE e.form = 'society-gb' AND e.source IS NULL`),
    { n: 30 },
  )
})

test('Quebec\'s worker cooperative is offered too, every default cella\'s practice citing no section, worded as California\'s, and no rule on the surplus', async () => {
  assert.deepEqual(await all(`SELECT key FROM policy.default WHERE form = 'worker-coop-qc' AND (source IS NOT NULL OR kind = 'rule')`), [])
  // Each default is worded as California's, key for key, so it hashes
  // alike.
  assert.deepEqual(
    await one(`SELECT count(*)::int AS n FROM policy.default e JOIN policy.default f ON f.form = 'worker-coop-ca' AND f.key = e.key AND f.hash = e.hash WHERE e.form = 'worker-coop-qc'`),
    { n: 38 },
  )
})

test('a policy taking a default worded otherwise, or one taken already, is refused as it is proposed', async () => {
  const proposal = (args: Record<string, string>) =>
    propose(
      { circle: 'ag', title: 'The work share', deadline: '2026-11-21', body: '', actions: [{ kind: 'policy', args }] },
      as(camille),
    )
  const otherwise = await proposal({ kind: 'rule', wording: workShare.replace('25 %', '30 %'), takes: 'scop-sarl-fr:work-share', replaces: 'm-2021-001/72' })
  assert.match(reason(otherwise), /a policy takes scop-sarl-fr:work-share worded as it reads: one worded otherwise takes no default/)
  const again = await proposal({ kind: 'rule', wording: workShare, friendly: 'At least a quarter of the surplus goes to the workers.', takes: 'scop-sarl-fr:work-share' })
  assert.match(reason(again), /m-2021-001\/72 takes scop-sarl-fr:work-share already: a policy taking it again replaces that one/)
  const unprotected = await proposal({ kind: 'right', wording: 'Every {right: person} holds {power: mark-read}, to mark a text the coop adopted read', takes: 'scop-sarl-fr:mark-read', replaces: 'm-2021-001/65' })
  assert.match(reason(unprotected), /scop-sarl-fr:mark-read is protected by extraordinary: a policy takes it protected as it is/)
})

test('an ordinary assembly\'s motion leaving two defaults marks each left, by its action, on the motion\'s page, the circle\'s and in the statutes', async () => {
  // The host stages the assembly's procedure, as only a superuser may: no
  // write sets one yet. Nothing the motion acts under asks another, so the
  // assembly's procedure decides it.
  await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'ordinary' WHERE id = 'ag'; RESET cella.unbound")
  const { motion } = settled(
    await propose(
      {
        circle: 'ag',
        title: 'No suspensions, and a larger work share',
        deadline: '2026-11-21',
        body: 'The assembly stops suspending members, and gives the workers 40 % of each surplus at least.',
        actions: [
          { kind: 'end', args: { policy: 'm-2021-001/48' } },
          { kind: 'policy', args: { kind: 'rule', wording: workShare.replace('25 %', '40 %'), replaces: 'm-2021-001/72' } },
          { kind: 'policy', args: { kind: 'rule', wording: reserves, friendly: '  At least 15 % of the surplus is kept in reserve.  ', takes: 'scop-sarl-fr:reserves', replaces: 'm-2021-001/73' } },
          { kind: 'policy', args: { kind: 'mandate', wording: excluding, friendly: '', takes: 'scop-sarl-fr:exclude-member', replaces: 'm-2021-001/49' } },
        ],
      },
      as(camille),
    ),
  )
  leaving = motion
  await su.query("SET cella.unbound = on; UPDATE circle.circle SET procedure = 'consent' WHERE id = 'ag'; RESET cella.unbound")
  for (const [i, member] of assembly.entries()) {
    settled(await vote({ motion, member, stance: i < 8 ? 'for' : 'against' }, as(member)))
  }
  await on('2026-11-21')
  const before = await statutes()
  const closed = await close({ motion }, reacting(as(camille)))
  settled(closed)
  const then = done('motion:motion:close', closed).then
  const states = (ds: typeof then): string[] => ds.flatMap((d) => [`${d.op} ${d.state} ${d.reason ?? ''}`.trim(), ...states(d.then)])
  assert.ok(states(then).every((s) => s.includes(' settled')), states(then).join('\n'))
  // Its four changes generate the statutes four times, in a row.
  assert.equal(states(then).filter((s) => s === 'document:document:generate settled').length, 4)

  const s = await standing()
  assert.deepEqual(s.get('scop-sarl-fr:suspend-member'), { id: 'scop-sarl-fr:suspend-member', standing: 'left', left_by: `${motion}/1`, left_on: '2026-11-21' })
  assert.deepEqual(s.get('scop-sarl-fr:work-share'), { id: 'scop-sarl-fr:work-share', standing: 'left', left_by: `${motion}/2`, left_on: '2026-11-21' })
  assert.equal([...s.values()].filter((d) => d.standing === 'taken').length, 45)

  const [page] = await detail(reader(app, camille), [motion])
  assert.deepEqual(
    page?.leaves.map((l) => [l.id, l.form, l.action, l.sentence]),
    [
      ['scop-sarl-fr:suspend-member', 'SCOP SARL, France', `${motion}/1`, 'The ag circle holds suspend-member, to suspend a member or reinstate one, by motion'],
      ['scop-sarl-fr:work-share', 'SCOP SARL, France', `${motion}/2`, 'At least 25 % of each year\'s surplus goes to all the employees as the work share'],
    ],
  )
  const circle = await circles.proposing(reader(app, camille), 'ag')
  assert.deepEqual(circle?.departures.map((d) => [d.id, d.standing, d.leftBy]), [
    ['scop-sarl-fr:suspend-member', 'left', `${motion}/1`],
    ['scop-sarl-fr:work-share', 'left', `${motion}/2`],
  ])
  assert.equal(circle?.policies.find((p) => p.id === `${motion}/2`)?.takes, null)

  const after = await statutes()
  assert.notEqual(after.version, before.version)
  const lines = after.plain.split('\n')
  assert.ok(lines.includes(`Leaves the SCOP SARL, France default, by ${motion}/1: The ag circle holds suspend-member, to suspend a member or reinstate one, by motion.`), after.plain)
  assert.ok(lines.includes(`Leaves the SCOP SARL, France default, by ${motion}/2: At least 25 % of each year's surplus goes to all the employees as the work share.`))
  assert.ok(lines.includes('At least 40 % of each year\'s surplus goes to all the employees as the work share'))
  assert.ok(!lines.includes('These statutes leave none of their legal form\'s defaults.'))
})

test('a policy taking a default with its friendly wording padded or left empty stands taken, and the circle\'s page marks it Default', async () => {
  // The same motion re-took the reserves with the friendly wording padded,
  // and exclusion with it empty.
  const motion = leaving
  // Each is hashed as its wordings are kept, the default's hash.
  assert.deepEqual(
    await all(
      `SELECT p.id, w.friendly, p.hash = d.hash AS as_default, p.hash = policy.hash(w.legal, w.friendly) AS as_kept
       FROM policy.policy p JOIN policy.wording w ON w.policy = p.id JOIN policy.default d ON d.id = p.takes
       WHERE p.motion = $1 ORDER BY p.id`,
      [motion],
    ),
    [
      { id: `${motion}/3`, friendly: 'At least 15 % of the surplus is kept in reserve.', as_default: true, as_kept: true },
      { id: `${motion}/4`, friendly: null, as_default: true, as_kept: true },
    ],
  )
  assert.deepEqual(
    await all(`SELECT id, standing, policy FROM policy.standing('ag', '2026-11-21') WHERE id IN ('scop-sarl-fr:reserves', 'scop-sarl-fr:exclude-member') ORDER BY id`),
    [
      { id: 'scop-sarl-fr:exclude-member', standing: 'taken', policy: `${motion}/4` },
      { id: 'scop-sarl-fr:reserves', standing: 'taken', policy: `${motion}/3` },
    ],
  )
  // The circle's page marks each Default, never Default since updated.
  const circle = await circles.proposing(reader(app, camille), 'ag')
  assert.deepEqual(
    circle?.policies.filter((p) => p.motion === motion && p.takes).map((p) => [p.id, p.takes, p.outdated]),
    [
      [`${motion}/3`, 'scop-sarl-fr:reserves', false],
      [`${motion}/4`, 'scop-sarl-fr:exclude-member', false],
    ],
  )
})

// A later release of cella offering four defaults on new wordings, from
// the day after the assembly's motion re-took the reserves, as its form's
// migration would: staged around the notary here, as a migration writes,
// on the scenario's database and on the fresh one its log folds into.
const admittingOnTerms = 'The {circle: ag} circle holds {power: admit-member}, to admit members on the statutes\' conditions, by motion'
const release = async (c: pg.Client) => {
  const offer = (key: string, kind: string, legal: string, source: string | null) =>
    c.query('SELECT policy.offer($1, $2, $3, $4, NULL, NULL, $5, $6)', ['scop-sarl-fr', key, kind, legal, source, '2026-11-22'])
  await c.query('SET cella.unbound = on')
  await offer('admit-member', 'mandate', admittingOnTerms, 'loi n° 47-1775 art. 7')
  await offer('suspend-member', 'mandate', 'The {circle: ag} circle holds {power: suspend-member}, to suspend a member for a term, by motion', null)
  await offer('work-share', 'rule', workShare.replace('each year\'s surplus', 'each year\'s net surplus'), 'loi n° 78-763 art. 33')
  await offer('reserves', 'rule', reserves.replace('each year\'s surplus', 'each year\'s net surplus'), 'loi n° 78-763 art. 33')
  await c.query('RESET cella.unbound')
}
let admitted = ''

test('a later update of the form marks a default taken as updated, restores none left, and its new wording is taken only by a motion', async () => {
  const before = await statutes()
  await release(su)
  // Each default keeps the wording it was offered with first, in force from
  // the start, and the new one from the day the release offers it.
  assert.deepEqual(
    await all(`SELECT o.id, o.since::text AS since FROM policy.offering o WHERE o.id = 'scop-sarl-fr:admit-member' ORDER BY o.since`),
    [
      { id: 'scop-sarl-fr:admit-member', since: '-infinity' },
      { id: 'scop-sarl-fr:admit-member', since: '2026-11-22' },
    ],
  )
  await su.query('SET cella.unbound = on')
  await assert.rejects(
    su.query('SELECT policy.offer($1, $2, $3, $4, NULL, NULL, NULL)', ['scop-sarl-fr', 'admit-member', 'mandate', admitting]),
    /scop-sarl-fr:admit-member is offered anew from no day, not after 2026-11-22, the day its newest wording is from: a default offered anew says a later day/,
  )
  await su.query('RESET cella.unbound')

  const s = await standing()
  assert.equal(s.get('scop-sarl-fr:admit-member')?.standing, 'updated')
  assert.deepEqual(s.get('scop-sarl-fr:suspend-member'), { id: 'scop-sarl-fr:suspend-member', standing: 'left', left_by: `${leaving}/1`, left_on: '2026-11-21' })
  assert.deepEqual(s.get('scop-sarl-fr:work-share'), { id: 'scop-sarl-fr:work-share', standing: 'left', left_by: `${leaving}/2`, left_on: '2026-11-21' })
  // No policy follows the update by itself: none takes the left defaults
  // again, the mandate stays revoked, and the statutes stand as adopted.
  assert.equal((await one<{ n: number }>(`SELECT count(*)::int AS n FROM policy.in_force('ag', '2026-11-21') WHERE takes IN ('scop-sarl-fr:suspend-member', 'scop-sarl-fr:work-share')`)).n, 0)
  assert.equal((await one<{ revoked: boolean }>(`SELECT revoked IS NOT NULL AS revoked FROM circle.mandate WHERE policy = 'm-2021-001/48'`)).revoked, true)
  assert.equal((await statutes()).version, before.version)
  const page = await circles.proposing(reader(app, camille), 'ag')
  assert.equal(page?.policies.find((p) => p.id === 'm-2021-001/47')?.outdated, true)
  assert.deepEqual(page?.departures.map((d) => d.id), ['scop-sarl-fr:suspend-member', 'scop-sarl-fr:work-share'])

  // The assembly proposes on the day the release offers the new wordings.
  await on('2026-11-22')
  const taking = (wording: string) =>
    propose(
      {
        circle: 'ag',
        title: 'Admit on the statutes\' conditions',
        deadline: '2026-12-05',
        body: '',
        actions: [{ kind: 'policy', args: { kind: 'mandate', wording, takes: 'scop-sarl-fr:admit-member', replaces: 'm-2021-001/47' } }],
      },
      as(camille),
    )
  assert.match(reason(await taking(admitting)), /a policy takes scop-sarl-fr:admit-member worded as it reads/)
  // The motion taking the new wording is carried, and its policy takes it.
  const { motion } = settled(await taking(admittingOnTerms))
  for (const member of assembly) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on('2026-12-05')
  settled(await close({ motion }, reacting(as(camille))))
  admitted = `${motion}/1`
  assert.deepEqual(
    await all(`SELECT id, standing, policy FROM policy.standing('ag', '2026-12-05') WHERE id = 'scop-sarl-fr:admit-member'`),
    [{ id: 'scop-sarl-fr:admit-member', standing: 'taken', policy: admitted }],
  )
})

test('the log folds into a fresh database holding the new wordings, each policy taking a default by the wording in force when it was carried', async () => {
  const db = su.database ?? ''
  const into = `${db}_fold`
  try {
    cella(['fold', db, '--into', into, '--to', '0'])
    const fresh = new pg.Client({ database: into })
    await fresh.connect()
    try {
      await release(fresh)
      assert.match(cella(['fold', db, '--into', into, '--from', '0', '--compare']), /matches .* row for row/)
      // The founding took admit-member as it read then, and the assembly's
      // motion the reserves, each folded by the wording in force then; the
      // motion carried after the release took admit-member as it reads now.
      assert.deepEqual(
        (
          await fresh.query(
            `SELECT p.id, o.since::text AS since FROM policy.policy p JOIN policy.offering o ON o.id = p.takes AND o.hash = p.hash
             WHERE p.id IN ('m-2021-001/47', $1, $2) ORDER BY p.adopted`,
            [`${leaving}/3`, admitted],
          )
        ).rows,
        [
          { id: 'm-2021-001/47', since: '-infinity' },
          { id: `${leaving}/3`, since: '-infinity' },
          { id: admitted, since: '2026-11-22' },
        ],
      )
    } finally {
      await fresh.end()
    }
    // Each slice's state evolved from the same log matches the fold.
    execFileSync('node', [fileURLToPath(new URL('./replayed.ts', import.meta.url)), db, into], { stdio: 'inherit' })
  } finally {
    await unfold(db)
  }
})

test('the log verifies', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
})
