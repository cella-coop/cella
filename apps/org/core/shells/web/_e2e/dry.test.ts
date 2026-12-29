// A dry run over HTTP, end to end on a seeded Lanterne through the built
// shell (architecture/shells.md, "User commands"): a command's post with `?dry`
// is answered at once, never asking for a signature, decided as the real
// call would decide it and rolled back before the notary's submit, so the
// log holds no entry and no row changes. Thomas dry-runs a submit of
// three expenses, one of them Yusuf's and long past submitted: 200, two
// would apply and Yusuf's is refused by its place with its reason, no
// entry named, each guard the notary would run named as unjudged; the
// real call then answers the same. A dry run none of whose items would
// apply is 422, each refused as the real call refuses it; a dry run of a
// task's create, a call of one, settles naming no entry and makes no
// task; and a proof posted to a dry run is refused 400. Run by `cella
// test e2e dry`.
// covers: expense task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R
const entries = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n
const status = async (ids: string[]) =>
  Object.fromEntries((await su.query<{ id: string; status: string }>('SELECT id, status FROM expense.expense WHERE id = ANY($1)', [ids])).rows.map((r) => [r.id, r.status]))

// A dry run's post, as a client sends it: its answer, nothing signed.
const dry = (feat: string, verb: string, body: object) =>
  shell.posted(feat, `${verb}?dry`, body, thomas) as Promise<Awaited<ReturnType<Shell['posted']>> & { dry?: { unjudged: string[] } }>

before(async () => {
  await su.connect()
  await shell.start('2026-10-24')
})

after(async () => {
  await shell.stop()
  await su.end()
})

test('Thomas dry-runs a submit of three expenses: 200 at once, two would apply and Yusuf’s is refused by its place, nothing logged or changed, and the real call answers the same', async () => {
  const ids = ['ex-0002', 'ex-0005', 'ex-0011']
  const body = { form: 'expenses.submit', items: ids.map((id) => ({ id })) }
  const was = await status(ids)
  const before = await entries()
  const tried = await dry('expense', 'submit', body)
  assert.equal(tried.sign, undefined, 'a dry run asks for no signature')
  assert.deepEqual([tried.status, tried.done?.op, tried.done?.state], [200, 'expense:expense:submit', 'settled'], JSON.stringify(tried))
  assert.equal(tried.done?.entry, undefined, 'its outcome names no entry')
  assert.deepEqual(tried.called?.applied, [0, 2], 'the items that would apply, by their places')
  assert.deepEqual(tried.called?.refused.map((r) => r.item), [1], 'the item refused, by its place')
  assert.match(tried.called!.refused[0]!.reason, /ex-0005/)
  assert.equal(tried.called?.entry, null, 'no entry logged the call')
  assert.ok(tried.dry?.unjudged.includes('expense.submits'), `the notary’s guard it did not run is named: ${JSON.stringify(tried.dry)}`)
  assert.equal(await entries(), before, 'no entry')
  assert.deepEqual(await status(ids), was, 'every expense is as it was')

  const real = await shell.api('expense', 'submit', body, thomas)
  assert.deepEqual([real.status, real.called?.applied], [tried.status, tried.called?.applied], 'the real call applies what the dry run said would')
  assert.deepEqual(real.called?.refused, tried.called?.refused, 'and refuses what it said, in the same words')
  assert.equal(await entries(), before + 1, 'the real call logs its one entry')
})

test('a dry run none of whose items would apply is 422, each refused by its place as the real call refuses it, and logs nothing', async () => {
  const body = { form: 'expenses.submit', items: [{ id: 'ex-0005' }, { id: 'ex-0006' }] }
  const before = await entries()
  const tried = await dry('expense', 'submit', body)
  assert.deepEqual([tried.status, tried.done?.state], [422, 'refused'], JSON.stringify(tried))
  assert.deepEqual(tried.called?.applied, [])
  assert.deepEqual(tried.called?.refused.map((r) => r.item), [0, 1])
  assert.equal(await entries(), before, 'no entry')
  const real = await shell.api('expense', 'submit', body, thomas)
  assert.equal(real.status, 422)
  assert.deepEqual(real.called?.refused, tried.called?.refused, 'the real call’s refusal, word for word')
})

test('a dry run of a task’s create settles naming no entry and makes no task; a proof posted to a dry run is refused 400', async () => {
  const title = 'Tried, never made'
  const before = await entries()
  const tried = await dry('task', 'create', { form: 'tasks.create', fields: { title, priority: 'high' } })
  assert.deepEqual([tried.status, tried.done?.op, tried.done?.state], [200, 'task:task:create', 'settled'], JSON.stringify(tried))
  assert.equal(tried.done?.entry, undefined)
  assert.ok(Array.isArray(tried.dry?.unjudged), 'it names what it did not judge')
  assert.equal(await entries(), before, 'no entry')
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM task.task WHERE title = $1', [title])).n, 0, 'no task')

  const asked = await shell.posted('task', 'create', { form: 'tasks.create', fields: { title, priority: 'high' } }, thomas)
  assert.ok(asked.sign, 'the real post asks for a signature')
  const proved = await dry('task', 'create', { run: asked.sign.run, proof: await shell.prove(asked.sign, thomas) })
  assert.equal(proved.status, 400, JSON.stringify(proved))
  assert.match(proved.done?.reason ?? '', /dry run signs nothing/)
  assert.equal(await entries(), before, 'the proof settled nothing')
})
