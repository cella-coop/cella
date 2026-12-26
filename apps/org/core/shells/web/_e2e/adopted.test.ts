// A coop adopts a generated template later by one motion, end to end on
// a seeded Lanterne, through the handlers. The motion feat's generator
// makes the template of a medium worker coop as a SCOP SARL keeping its
// books now, and expands it against Lanterne's state: what Lanterne holds
// already, its coordination circle, its installs and every default it
// takes at the same wording, is dropped, and a form other than the one its
// founding names is refused, naming it. The assembly proposes the rest as
// one motion naming the template's version, parameters and hash, which
// its entry and its row keep; every member consents, and its close
// carries each action as an effect citing the motion, all settled. The motion's page reads the
// adoption as one grouped change: the template by its name, its actions,
// and every entry its close carried, each citing it. Expanded again, the
// template offers nothing: every part of it is in force. The log folds
// into a fresh database that matches it, row for row. Run by `cella test
// e2e adopted`.

// covers: motion membership-motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import type { templates } from '@cella/org-motion/models'
import { propose } from '@cella/org-graft-membership-motion/api'
import { single, type Deps } from '@cella/org-db'
import { closed } from './closed.ts'
import { folded, unfold } from './fold.ts'
import { reader, sign } from './lanterne.ts'

const vote = single(motionApi.vote)

const su = new pg.Client()
let app: pg.Client | undefined

const camille = 'camille@lanterne.example'
const parameters: templates.Parameters = { form: 'scop-sarl-fr', kind: 'worker', size: 'medium', books: 'now' }

async function on(date: string) {
  await su.query(`ALTER ROLE cella_app IN DATABASE ${su.escapeIdentifier(su.database ?? '')} SET cella.clock = '${date}'`)
  await app?.end()
  app = new pg.Client({ user: 'cella_app' })
  await app.connect()
}

const as = (actor: string): Deps => ({ db: reader(app as pg.Client, actor), actor, sign: sign(actor) })
const all = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows as R[]
const one = async <R>(sql: string, values: unknown[] = []) => (await all<R>(sql, values))[0]
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', out.reason)
  return out.value as T
}

// The template of `p` as Lanterne would adopt it now, read as Camille.
async function offered(p: templates.Parameters) {
  const made = await motionApi.templated(as(camille).db, p)
  assert.ok('template' in made, 'refused' in made ? made.refused.reason : '')
  return made.template
}

let motion = ''

before(async () => {
  await su.connect()
  await on('2026-11-09')
})

after(async () => {
  await app?.end()
  await su.end()
})

test('the template is expanded against Lanterne: what it holds is dropped, and another form is refused', async () => {
  const generated = (await import('@cella/org-motion/models')).templates
  const t = await offered(parameters)
  assert.equal(t.name, 'scop-sarl-fr/worker/medium/now@1')
  assert.equal(t.hash, generated.hash(t.actions), 'its hash is the expansion\'s')
  assert.ok(t.actions.length > 0, 'Lanterne lacks some part of the template')
  assert.ok(!t.actions.some((a) => a.kind === 'circle'), 'Lanterne has its coordination circle')
  assert.ok(!t.actions.some((a) => a.kind === 'install-feat'), 'Lanterne installed every category at its founding')
  const held = await all<{ takes: string; legal: string }>(
    `SELECT p.takes, w.legal FROM policy.policy p JOIN policy.wording w ON w.policy = p.id
     WHERE p.id IN (SELECT f.id FROM policy.in_force('ag', '2026-11-09') f) AND p.takes IS NOT NULL`,
  )
  for (const a of t.actions.filter((a) => a.kind === 'policy' && a.args.takes)) {
    const same = held.find((h) => h.takes === a.args.takes)
    assert.ok(!same || same.legal !== a.args.wording || a.args.replaces, `${a.args.takes} is held at its wording, or replaced`)
  }
  const other = await motionApi.templated(as(camille).db, { ...parameters, form: 'cta-es' })
  assert.ok('refused' in other)
  assert.match(other.refused.reason, /^`cta-es` is not this coop's form: its founding names `scop-sarl-fr`$/)
})

test('the assembly adopts the rest by one motion, naming the template, and its close carries every action', async () => {
  const t = await offered(parameters)
  const started = { version: t.version, parameters: t.parameters, hash: t.hash }
  const deadline = '2026-11-23'
  const proposed = settled(
    await propose({ circle: 'ag', title: `Adopt the template ${t.name}`, deadline, body: '', actions: t.actions, template: started }, as(camille)),
  ) as { motion: string }
  motion = proposed.motion
  const row = await one<{ template: unknown }>('SELECT template FROM motion.motion WHERE id = $1', [motion])
  assert.deepEqual(row.template, started, 'its row keeps the template as given')
  const entry = await one<{ template: unknown }>(
    `SELECT cella.opened(n) -> 'template' AS template FROM cella.log WHERE op = 'motion:motion:propose' ORDER BY n DESC LIMIT 1`,
  )
  assert.deepEqual(entry.template, started, 'its entry names the template\'s version, parameters and hash')
  for (const { member } of await all<{ member: string }>('SELECT member FROM motion.roll WHERE motion = $1', [motion])) {
    settled(await vote({ motion, member, stance: 'consent' }, as(member)))
  }
  await on(deadline)
  const effects = await closed(motion, as(camille))
  assert.equal(effects.length, t.actions.length, 'one effect an action')
  assert.deepEqual(
    effects.filter((e) => e.state !== 'settled').map((e) => [e.op, e.reason]),
    [],
    'every action settles',
  )
})

test('the motion\'s page reads the adoption as one grouped change, and the template offers nothing more', async () => {
  const [page] = await motionApi.motion(as(camille).db, [motion])
  assert.equal(page.template, 'scop-sarl-fr/worker/medium/now@1')
  assert.equal(page.effects.length, page.actions.length)
  assert.ok(page.effects.every((e) => e.settled))
  const cites = await all<{ motion: string }>(
    `SELECT cella.opened(n) ->> 'motion' AS motion FROM cella.log WHERE n = ANY($1::bigint[])`,
    [page.effects.map((e) => e.entry)],
  )
  assert.deepEqual(new Set(cites.map((c) => c.motion)), new Set([motion]), 'every entry its close carried cites it')
  const again = await offered(parameters)
  assert.deepEqual(again.actions, [], 'every part of the template is in force')
})

test('the log folds into a fresh database that matches it, row for row', async () => {
  assert.equal((await one<{ v: boolean }>('SELECT cella.verify_log() AS v')).v, true)
  const db = su.database ?? ''
  try {
    assert.match(folded(db), /matches .* row for row/)
  } finally {
    await unfold(db)
  }
})
