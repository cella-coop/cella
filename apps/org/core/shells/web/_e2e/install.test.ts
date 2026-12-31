// A coop installs a feat, or a whole category, by motion, end to end on a
// seeded Lanterne, through the handlers. Lanterne installed every category
// at its founding, so the assembly's proposals to install are refused at
// the proposal, each naming what would fix it: core's circle and the
// motion feat, always installed; a name no feat or category of the
// catalogue has; a blank one; a feat installed already, while every feat
// the build holds is. With finance's returns and office's report staged as
// available, the catalogue offers them, and a motion installing two
// installs is refused; the assembly installs the finance category by
// motion, its close carrying core's install, whose entry names the feats
// it installed and those installed before it, after which returns is
// installed and report still available; a write citing that motion to
// install report is refused, since the motion does not carry it. A circle
// whose install-feats is scoped to another circle than the root is refused
// both at its proposal and at its close. With transaction staged as
// available too, an install of returns, which requires it, is refused
// until it names transaction as well. With report staged as keeping
// Spain's data alone, an install of it, or of its category, is refused
// at the proposal, naming France, the coop's country; account and
// transaction keep France's and Spain's, and account, staged available,
// installs by motion. A retire is refused at its
// proposal for core's circle, the motion feat, a name the catalogue lacks,
// a blank one, a feat not installed, account while bill requires it, a
// feat retired already
// and a motion carrying two retires; the assembly retires task by motion,
// its entry naming the grafts that retire with it, task kept with its day
// and still a feature, and reinstates it by an install. Run by
// `cella test e2e install`.

// unfolded: a write stops it: it stages feats available around the notary, which the log's founding installed and its install entry then says were not; founding folds an install on a fresh scope
// covers: membership-motion motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import * as circleApi from '@cella/org-circle/api'
import { propose } from '@cella/org-graft-membership-motion/api'
import { closed } from './closed.ts'
import { single, type Deps, type Done } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client | undefined

const camille = 'camille@lanterne.example'
let today = '2026-11-09'

async function on(date: string) {
  today = date
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app as pg.Client, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
// Core's install and retire, each called with one item, answering that
// write's outcome.
const install = single(circleApi.install)
const retire = single(circleApi.retire)
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : '')
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}
const states = (out: Done[]) => out.map((d) => [d.op, d.state, d.reason ?? ''])
const fortnight = () => new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10)

// An assembly motion carrying an install of each of `names`, proposed by
// Camille, or its refusal.
const installing = (...names: string[]) =>
  propose(
    { circle: 'ag', title: 'Install feats', deadline: fortnight(), body: '', actions: names.map((feats) => ({ kind: 'install-feat', args: { feats } })) },
    as(camille),
  )

// Every member on the motion's roll consents, and on its deadline Camille
// closes it; what its close carried.
async function decided(motion: string) {
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1', [motion])) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  const { deadline } = await one<{ deadline: string }>(`SELECT to_char(deadline, 'YYYY-MM-DD') AS deadline FROM motion.motion WHERE id = $1`, [motion])
  await on(deadline)
  return closed(motion, as(camille))
}

const feats = async (fn: string) => (await all<{ f: string }>(`SELECT f FROM ${fn} f`)).map((r) => r.f)

before(async () => {
  await su.connect()
  await on(today)
})

after(async () => {
  await app?.end()
  await su.end()
})

test('an install is refused at its proposal, naming what would fix it', async () => {
  const refused = async (names: string) => reason(await installing(names))
  assert.deepEqual(await feats('circle.available()'), [], 'Lanterne installed every category at its founding')
  assert.match(await refused('circle'), /^circle is always installed: every feat the build holds is installed$/)
  assert.match(await refused('motion, project'), /^motion is always installed: /)
  assert.match(await refused('garden'), /^garden is no feat or category the build holds: /)
  assert.match(await refused(' '), /^name a feat or a category to install: /)
  assert.match(await refused('project, operations'), /^project, operations is installed already: every feat the build holds is installed$/)
})

test('the assembly installs a category by motion, and a write the motion does not carry is refused', async () => {
  // Staged: finance's returns and office's report available, as a coop
  // that had not installed them.
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query(`DELETE FROM circle.installed_feat WHERE feat IN ('returns', 'report')`)
  await su.query('COMMIT')
  assert.deepEqual(await feats('circle.available()'), ['report', 'returns'])
  assert.ok(!(await feats('circle.installed()')).includes('returns'), 'returns, available, is not installed')
  assert.match(reason(await installing('garden')), /: install one of report, returns, or a category, finance, office$/)
  assert.match(reason(await installing('finance', 'report')), /^the motion installs feats twice: name them all in one install-feat$/)

  const was = (await all<{ feat: string }>('SELECT feat FROM circle.installed_feat ORDER BY feat')).map((r) => r.feat)
  const { motion } = settled(await installing('finance')) as { motion: string }
  assert.deepEqual(states(await decided(motion)), [['circle:circle:install', 'settled', '']])
  const entry = await one<{ p: { names: string; feats: string[]; was: string[]; motion: string } }>(
    `SELECT cella.opened(n) - '$v' AS p FROM cella.log WHERE op = 'circle:circle:install' ORDER BY n DESC LIMIT 1`,
  )
  assert.deepEqual(entry.p, { names: 'finance', feats: ['returns'], was, motion }, 'its entry names the feats it installed and those installed before it')
  assert.deepEqual(await feats('circle.available()'), ['report'], 'returns is installed, report still available')
  assert.ok((await feats('circle.installed()')).includes('returns'))

  assert.match(reason(await install({ names: 'report', motion }, as(camille))), new RegExp(`${motion} does not install report`))
  assert.deepEqual(await feats('circle.available()'), ['report'], 'the refused write installed nothing')
})

test('a circle whose install-feats covers another circle than the root installs nothing, at its proposal or its close', async () => {
  // Staged: the assembly's mandate scoped to the coordination circle, as
  // a coop that granted it so; restored after.
  const scoped = async (scope: string | null) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    // A mandate keeps its grant (its trigger `stays_granted`), so the stage
    // writes past its triggers.
    await su.query('SET LOCAL session_replication_role = replica')
    await su.query(`UPDATE circle.mandate SET scope = $1 WHERE grantee = 'ag' AND power = 'install-feats'`, [scope])
    await su.query('COMMIT')
  }
  const { motion } = settled(await installing('report')) as { motion: string }
  await scoped('coordination')
  try {
    const root = /^ag holds install-feats by no mandate covering the coop's root, ag: put the motion to a circle holding it over the root$/
    assert.match(reason(await installing('report')), root)
    const out = await decided(motion)
    assert.deepEqual(out.map((d) => [d.op, d.state]), [['circle:circle:install', 'refused']])
    assert.match(out[0].reason ?? '', new RegExp(`^motion ${motion} may not install report: ag holds install-feats by no mandate covering the coop's root, ag: put the motion to a circle holding it over the root\\. Put the install to a circle holding it over the root\\.$`))
    assert.deepEqual(await feats('circle.available()'), ['report'], 'the refused install installed nothing')
  } finally {
    await scoped(null)
  }
})

test('a feat is installed with the feats it requires', async () => {
  // Staged: transaction and returns available, as a coop that had not
  // installed its books.
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query(`DELETE FROM circle.installed_feat WHERE feat IN ('transaction', 'returns')`)
  await su.query('COMMIT')
  assert.match(reason(await installing('returns')), /^returns requires transaction, which the coop has not installed: name it in the install too$/)
  settled(await installing('returns, transaction'))
  settled(await installing('finance'))
})

test('an install of a feat holding no data for the coop\'s country is refused at its proposal, and account and transaction, holding Canada\'s, Spain\'s, France\'s, Britain\'s and the US\'s data, install', async () => {
  const countries = async (feat: string) => (await one<{ c: string[] | null }>('SELECT countries AS c FROM circle.catalogue WHERE feat = $1', [feat])).c
  assert.deepEqual(await countries('account'), ['CA', 'ES', 'FR', 'GB', 'US'])
  assert.deepEqual(await countries('transaction'), ['CA', 'ES', 'FR', 'GB', 'US'])
  assert.equal(await countries('report'), null, 'report keeps no jurisdiction data')
  // Staged: report keeping Spain's data alone, as a feat no one has
  // written France's for; restored after.
  const keeps = async (list: string[] | null) => {
    await su.query('BEGIN')
    await su.query('SET LOCAL cella.unbound = on')
    await su.query(`UPDATE circle.catalogue SET countries = $1 WHERE feat = 'report'`, [list])
    await su.query('COMMIT')
  }
  await keeps(['ES'])
  try {
    const lacks = /^report holds no data for FR, the coop's country, only for ES: add its jurisdictions\/fr\.ts, or install another feat$/
    assert.match(reason(await installing('report')), lacks)
    assert.match(reason(await installing('office')), lacks, 'a category holding it is refused too')
  } finally {
    await keeps(null)
  }
  // Staged: account available, as a coop that had not installed its
  // capital accounts.
  await su.query('BEGIN')
  await su.query('SET LOCAL cella.unbound = on')
  await su.query(`DELETE FROM circle.installed_feat WHERE feat = 'account'`)
  await su.query('COMMIT')
  const { motion } = settled(await installing('account')) as { motion: string }
  assert.deepEqual(states(await decided(motion)), [['circle:circle:install', 'settled', '']])
  assert.ok((await feats('circle.live()')).includes('account'))
})

// An assembly motion carrying a retire of each of `names`, proposed by
// Camille, or its refusal.
const retiring = (...names: string[]) =>
  propose(
    { circle: 'ag', title: 'Retire feats', deadline: fortnight(), body: '', actions: names.map((feats) => ({ kind: 'retire-feat', args: { feats } })) },
    as(camille),
  )

test('a retire is refused at its proposal, naming what would fix it, and the assembly retires a feat by motion and reinstates it', async () => {
  const refused = async (...names: string[]) => reason(await retiring(...names))
  assert.match(await refused('circle'), /^circle is always installed and never retired: retire one of /)
  assert.match(await refused('motion, task'), /^motion is always installed and never retired: /)
  assert.match(await refused('garden'), /^garden is no feat or category the build holds: /)
  assert.match(await refused(' '), /^name a feat or a category to retire: /)
  assert.match(await refused('report'), /^report is not installed: retire one of /, 'report, left available above, is not installed')
  assert.match(await refused('account'), /^bill requires account: name bill in the retire too, or retire it first$/)
  assert.match(await refused('account, bill'), /^expense requires account: name expense in the retire too, or retire it first$/)
  assert.match(await refused('task', 'project'), /^the motion retires feats twice: name them all in one retire-feat$/)

  const was = await feats('circle.live()')
  const { motion } = settled(await retiring('task')) as { motion: string }
  assert.deepEqual(states(await decided(motion)), [['circle:circle:retire', 'settled', '']])
  const entry = await one<{ p: { names: string; feats: string[]; grafts: string[]; was: string[]; motion: string } }>(
    `SELECT cella.opened(n) - '$v' AS p FROM cella.log WHERE op = 'circle:circle:retire' ORDER BY n DESC LIMIT 1`,
  )
  assert.deepEqual(
    entry.p,
    { names: 'task', feats: ['task'], grafts: ['membership-task', 'project-task'], was, motion },
    'its entry names the feats it retired, the grafts retiring with them and those installed before it',
  )
  assert.deepEqual(await feats('circle.retired()'), ['task'])
  assert.deepEqual(
    await all('SELECT feat, retired::text FROM circle.installed_feat WHERE feat = $1', ['task']),
    [{ feat: 'task', retired: today }],
    'the feat is kept, with the day it retired',
  )
  assert.ok((await feats('circle.installed()')).includes('task'), 'a retired feat stays a feature')
  assert.ok(!(await feats('circle.available()')).includes('task'), 'a retired feat is not available')
  assert.match(await refused('task'), /^task is not installed: retire one of /)
  assert.match(reason(await retire({ names: 'project', motion }, as(camille))), new RegExp(`${motion} does not retire project`))
  assert.deepEqual(await feats('circle.retired()'), ['task'], 'the refused write retired nothing')

  const back = settled(await installing('task')) as { motion: string }
  assert.deepEqual(states(await decided(back.motion)), [['circle:circle:install', 'settled', '']])
  assert.deepEqual(await feats('circle.retired()'), [], 'an install reinstates a retired feat')
  assert.deepEqual(await feats('circle.live()'), was)
})
