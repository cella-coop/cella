// A retired feat is built read-only, end to end on a seeded Lanterne,
// through the handlers and the built shell. Sofia makes a task in the
// assembly and Hugo assigns it to her; the assembly retires task by
// motion, membership-task and project-task retiring with it. Then
// Sofia's new task and her task's move, and Hugo's assignment,
// membership-task's, are each refused by core's guard of enabling,
// naming task and a motion reinstating it; nothing is written. The
// tasks page and her task's page still answer over HTTP, drawn with no
// New and no Complete, and the tasks collection, read as JSON, still
// lists her task, naming task retired. The assembly reinstates task by
// an install, after which her move settles and the page offers New
// again. Its log folds into a fresh database. Run by `cella test e2e
// retired`.

// covers: task membership-task membership-motion

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import * as motionApi from '@cella/org-motion/api'
import * as taskApi from '@cella/org-task/api'
import * as membershipTaskApi from '@cella/org-graft-membership-task/api'
import { carried, close, propose } from '@cella/org-graft-membership-motion/api'
import { single, type Deps, type Done } from '@cella/org-db'
import { reader, sign } from './lanterne.ts'
import { Shell } from './serve.ts'

// Task's commands, each called with one item, answering its write's outcome.
const create = single(taskApi.create)
const move = single(taskApi.move)
// Membership-task's assign, called with one item, answering its write's
// outcome.
const assign = single(membershipTaskApi.assignTask)

// Motion's commands, each called with one item, answering its write's outcome.
const vote = single(motionApi.vote)

const su = new pg.Client()
const shell = new Shell(su)
let app: pg.Client | undefined

const camille = 'camille@lanterne.example'
const sofia = 'sofia@lanterne.example'
const hugo = 'hugo@lanterne.example'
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
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
const settled = <T>(out: { state: string; value?: T; reason?: string }): T => {
  assert.equal(out.state, 'settled', out.state === 'refused' ? out.reason : out.state)
  return out.value as T
}
const states = (out: Done[]) => out.map((d) => [d.op, d.state, d.reason ?? ''])
const fortnight = () => new Date(Date.parse(`${today}T00:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10)
const logged = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n
const retiredFeats = async () => (await all<{ f: string }>('SELECT f FROM circle.retired() f')).map((r) => r.f)

// What core's guard of enabling says of a retired task's write.
const retiredTask = /^task is retired: a motion reinstating task \(install-feat, install-feats\) would allow it$/

// An assembly motion carrying one action of `kind` naming `feats`,
// proposed by Camille.
const proposing = (kind: 'retire-feat' | 'install-feat', feats: string) =>
  propose({ circle: 'ag', title: kind === 'retire-feat' ? 'Retire task' : 'Reinstate task', deadline: fortnight(), body: '', actions: [{ kind, args: { feats } }] }, as(camille))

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

let task = ''

before(async () => {
  await su.connect()
  await on(today)
})

after(async () => {
  await shell.stop()
  await app?.end()
  await su.end()
})

test('the assembly retires task by motion, and a task’s writes and a graft’s that retired with it are refused, naming a motion reinstating it', async () => {
  ;({ task } = settled(await create({ title: 'Proof the retired labels', priority: 'normal' }, as(sofia))) as { task: string })
  settled(await assign({ task, member: sofia }, as(hugo)))

  const { motion } = settled(await proposing('retire-feat', 'task')) as { motion: string }
  assert.deepEqual(states(await decided(motion)), [['circle:circle:retire', 'settled', '']])
  assert.deepEqual(await retiredFeats(), ['task'])

  const before = await logged()
  assert.match(reason(await create({ title: 'Not while retired', priority: 'normal' }, as(sofia))), retiredTask)
  assert.match(reason(await move({ task, status: 'active' }, as(sofia))), retiredTask)
  assert.match(reason(await assign({ task, member: hugo }, as(hugo))), retiredTask, 'membership-task retired with task')
  assert.equal(await logged(), before, 'nothing is written')
  assert.deepEqual(await all('SELECT status FROM task.task WHERE id = $1', [task]), [{ status: 'next' }], 'the task is as it was')
})

test('a retired feat’s pages and query still answer, drawn with no New and no action', async () => {
  await shell.start(today)
  try {
    const list = await shell.page('/tasks', sofia)
    assert.equal(list.status, 200)
    assert.match(list.text, /Proof the retired labels/, 'the tasks page lists her task')
    assert.doesNotMatch(list.text, /New in Tasks/, 'and offers no New')

    const page = await shell.page(`/tasks/${encodeURIComponent(task)}`, sofia)
    assert.equal(page.status, 200)
    assert.match(page.text, /Proof the retired labels/, 'her task’s page answers')
    assert.doesNotMatch(page.text, /data-write="complete"/, 'and draws no Complete')

    const json = (await shell.json('/api/tasks', sofia)) as { rows: { id: string }[]; retired: string[] }
    assert.ok(json.rows.some((r) => r.id === task), 'the tasks query lists her task')
    assert.deepEqual(json.retired, ['task'], 'naming task retired')
  } finally {
    await shell.stop()
  }
})

test('reinstated by an install, a task’s move settles and its page offers New again', async () => {
  const { motion } = settled(await proposing('install-feat', 'task')) as { motion: string }
  assert.deepEqual(states(await decided(motion)), [['circle:circle:install', 'settled', '']])
  assert.deepEqual(await retiredFeats(), [])
  settled(await move({ task, status: 'active' }, as(sofia)))

  await shell.start(today)
  try {
    const list = await shell.page('/tasks', sofia)
    assert.match(list.text, /New in Tasks/, 'the tasks page offers New again')
    const page = await shell.page(`/tasks/${encodeURIComponent(task)}`, sofia)
    assert.match(page.text, /data-write="complete"/, 'and her task’s page Complete')
  } finally {
    await shell.stop()
  }
})
