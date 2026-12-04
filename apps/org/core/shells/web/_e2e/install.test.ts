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
// until it names transaction as well. Run by
// `cella test e2e install`.

// unfolded: it stages two feats available around the notary, which the log's founding installed and its install entry then says were not; founding folds an install on a fresh scope
// covers: membership-motion motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { vote } from '@cella/org-motion/api'
import { install } from '@cella/org-circle/api'
import { carried, close, propose } from '@cella/org-graft-membership-motion/api'
import type { Deps, Done } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'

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
  settled(await close({ motion }, as(camille)))
  return carried(motion, as(camille))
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
    `SELECT cella.opened(n) AS p FROM cella.log WHERE op = 'circle:circle:install' ORDER BY n DESC LIMIT 1`,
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
    const root = /^ag holds install-feats by no mandate covering the coop's root, ag: put the install to a circle holding it over the root$/
    assert.match(reason(await installing('report')), root)
    const out = await decided(motion)
    assert.deepEqual(out.map((d) => [d.op, d.state]), [['circle:circle:install', 'refused']])
    assert.match(out[0].reason ?? '', root)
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
