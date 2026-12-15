// Every command over HTTP, end to end on a seeded Lanterne through the
// built shell, as a client with no page posts it: signed in by its
// device's answer to the session's challenge, each command posted as JSON
// to `POST /api/<feat>/<verb>`, answered 202 with what to sign, and the
// proof posted back to the same address until the outcome comes. Thomas
// creates a task, a confluent command; Yusuf budgets his circle's project,
// an ordered one, which settles at once at rung 1, and is refused
// another circle's, with the guard's reason. Thomas submits several
// expenses in one call, by REST and by `send`, signed once and logged as
// one entry: 200 where any applied, each refused one named by its place
// with its reason, and 422 where none did, as where the notary refuses
// the call at its submit, past every item's judgment, or as where Camille
// refuses two in one atomic call, one long approved, every item refused by
// its place, the one rolled back with the call by the call's reason; a call asking `atomic` of a
// command that does not leave it to its caller, an expense's submit and a
// motion's stance, and items posted to a command that takes one at a time,
// meeting's schedule, which no plural call serves, are refused 400. What is
// no command, no JSON,
// no session, or a permission several forms serve with none named, is
// refused before anything runs. Thomas posts a task twice under one
// Idempotency-Key, before and after its proof, answered by the one run,
// and the log holds one entry; the key with another body is refused 422,
// and Yusuf's same key is his own. Every collection and item is read over
// HTTP as JSON at `GET /api/<collection>` and `/api/<collection>/<id>`:
// Chloé and Yusuf, of two circles, each read their own payslips alone,
// and the other's is a 404; the query string takes the page's address's
// layout and filter. Every query a slice serves is read at `GET
// /api/<slice>/<query>`, its argument the query string: the chart of
// accounts and a project's milestones, both published, and a project's
// tasks, a graft's query in SQL, read as the row-level policies allow; a
// query no slice serves is a 404 and an argument its schema refuses a
// 400. Run by `cella test e2e api`.
// covers: account expense meeting motion payslip project project-task task

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { reading, type Reading } from './port.ts'
import { Shell } from './serve.ts'

const su = new pg.Client()
const shell = new Shell(su)

const thomas = 'thomas@lanterne.example'
const yusuf = 'yusuf@lanterne.example'
const chloe = 'chloe@lanterne.example'
const camille = 'camille@lanterne.example'
const ines = 'ines@lanterne.example'

const one = async <R>(sql: string, values: unknown[] = []) => (await su.query(sql, values)).rows[0] as R

// A post with no session's cookie, or with one, as raw as a client sends it.
const raw = (path: string, body: string, headers: Record<string, string>) =>
  fetch(`${shell.base}${path}`, { method: 'POST', body, headers })

// The analytics shell the published queries read through, as the server
// holds one.
let analytics: Reading | undefined

before(async () => {
  await su.connect()
  analytics = await reading(su, 30, '2026-10-24')
  await shell.start('2026-10-24', analytics.env)
})

after(async () => {
  await shell.stop()
  analytics?.stop()
  await su.end()
})

test('Thomas creates a task over HTTP: asked for one signature, 202, then settled, 200, and logged under its permission', async () => {
  const before = await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')
  const created = await shell.api('task', 'create', { form: 'tasks.create', fields: { title: 'Read the API over curl', priority: 'high' } }, thomas)
  assert.deepEqual(created.asked, [202], 'the post that starts it asks for the device’s signature')
  assert.deepEqual([created.status, created.done.op, created.done.state], [200, 'task:task:create', 'settled'], created.done.reason)
  const logged = await one<{ op: string; n: number }>('SELECT l.op, (SELECT count(*)::int FROM cella.log) AS n FROM cella.log l ORDER BY l.n DESC LIMIT 1')
  assert.deepEqual([logged.op, logged.n], ['task:task:create', before.n + 1], 'one entry, the command’s')
  const made = await one<{ title: string }>(`SELECT title FROM task.task WHERE title = 'Read the API over curl'`)
  assert.ok(made, 'the task is made')
})

test('Yusuf budgets Web’s project over HTTP, an ordered command that settles at once, and is refused Brand’s with the guard’s reason, 422', async () => {
  const own = await shell.api('project', 'budget', { id: 'clairval-site', fields: { amount: '14000' } }, yusuf)
  assert.deepEqual(own.asked, [202])
  assert.deepEqual([own.status, own.done.op, own.done.state], [200, 'project:project:budget', 'settled'], own.done.reason)
  const brand = await shell.api('project', 'budget', { id: 'velo-identity', fields: { amount: '3400' } }, yusuf)
  assert.deepEqual([brand.status, brand.done.state], [422, 'refused'])
  assert.match(brand.done.reason ?? '', /holds set-budget by no mandate covering brand's records/)
})

test('what is no command, no JSON, no session’s or names no form is refused before anything runs', async () => {
  const cookie = await shell.signIn(thomas)
  const json = { 'content-type': 'application/json', cookie }
  const nothing = await raw('/api/task/fly', '{}', json)
  assert.equal(nothing.status, 404)
  assert.match(((await nothing.json()) as { done: { reason: string } }).done.reason, /no command is served at \/api\/task\/fly/)

  const form = await raw('/api/task/create', 'title=x', { 'content-type': 'application/x-www-form-urlencoded', cookie, origin: shell.base, 'x-forwarded-proto': 'http' })
  assert.equal(form.status, 415, 'a form’s post is no command')

  const unnamed = await raw('/api/task/create', JSON.stringify({ fields: { title: 'x' } }), json)
  assert.equal(unnamed.status, 400)
  assert.match(((await unnamed.json()) as { done: { reason: string } }).done.reason, /task:task:create is served by more than one form: name one as form, .*tasks\.create/)

  const odd = await raw('/api/task/create', JSON.stringify({ form: 'tasks.create', fields: { title: 7 } }), json)
  assert.equal(odd.status, 400)
  assert.match(((await odd.json()) as { done: { reason: string } }).done.reason, /title is a text or a list of texts/)

  for (const body of [JSON.stringify({ form: 'tasks.create', fields: null }), JSON.stringify({ run: 'none', proof: null }), '{"form": "tasks.create", "fields": {']) {
    const malformed = await raw('/api/task/create', body, json)
    assert.equal(malformed.status, 400, `${body} is refused 400, never a 500`)
  }

  const gone = await raw('/api/task/create', JSON.stringify({ run: 'none', proof: { device: 'a', salt: 'b', nonce: 'c', sig: 'd' } }), json)
  assert.equal(gone.status, 409, 'a proof for a run that is not the poster’s')

  const anyone = await raw('/api/task/create', JSON.stringify({ form: 'tasks.create', fields: { title: 'x' } }), { 'content-type': 'application/json' })
  assert.equal(anyone.status, 401, 'no session, no command')
  const count = await one<{ n: number }>(`SELECT count(*)::int AS n FROM task.task WHERE title = 'x'`)
  assert.equal(count.n, 0, 'none of them wrote')
})

test('Thomas posts a task twice under one Idempotency-Key, before and after its proof: one run, one entry, the same outcome, and the key with another body is refused 422', async () => {
  const before = await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')
  const body = { form: 'tasks.create', fields: { title: 'Posted under one key', priority: 'low' } }
  const key = { 'idempotency-key': 'thomas-task-7f3c2a' }
  const first = await shell.posted('task', 'create', body, thomas, key)
  assert.equal(first.status, 202, JSON.stringify(first))
  const again = await shell.posted('task', 'create', { fields: body.fields, form: body.form }, thomas, key)
  assert.equal(again.status, 202, 'a repeat before the proof is asked for the same signature')
  assert.equal(again.sign?.run, first.sign?.run, 'the first’s run, no second')
  const proved = await shell.posted('task', 'create', { run: first.sign!.run, proof: await shell.prove(first.sign!, thomas) }, thomas)
  assert.deepEqual([proved.status, proved.done?.state], [200, 'settled'], JSON.stringify(proved))
  const after = await shell.posted('task', 'create', body, thomas, key)
  assert.deepEqual([after.status, after.done?.entry], [200, proved.done?.entry], 'a repeat after the proof is answered the first’s outcome')
  const logged = await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')
  assert.equal(logged.n, before.n + 1, 'one entry for every post')
  const made = await one<{ n: number }>(`SELECT count(*)::int AS n FROM task.task WHERE title = 'Posted under one key'`)
  assert.equal(made.n, 1, 'one task')

  const other = await shell.posted('task', 'create', { ...body, fields: { ...body.fields, priority: 'high' } }, thomas, key)
  assert.equal(other.status, 422)
  assert.match(other.done?.reason ?? '', /the Idempotency-Key thomas-task-7f3c2a came with another command or body/)
  const odd = await shell.posted('task', 'create', body, thomas, { 'idempotency-key': 'k'.repeat(256) })
  assert.equal(odd.status, 400)
  assert.match(odd.done?.reason ?? '', /an Idempotency-Key is 1 to 255 visible ASCII characters/)
  assert.equal((await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n, before.n + 1, 'neither wrote')

  const yusufs = await shell.posted('task', 'create', body, yusuf, key)
  assert.equal(yusufs.status, 202, 'a key is its person’s: Yusuf’s same key starts his own run')
  assert.notEqual(yusufs.sign?.run, first.sign?.run)
  const his = await shell.posted('task', 'create', { run: yusufs.sign!.run, proof: await shell.prove(yusufs.sign!, yusuf) }, yusuf)
  assert.ok(his.done, JSON.stringify(his))
})

// A read over HTTP, signed in as `actor`, or with no session: the status
// and the JSON it answers.
const get = async (path: string, actor?: string) => {
  const headers: Record<string, string> = { accept: 'application/json', ...(actor ? { cookie: await shell.signIn(actor) } : {}) }
  const res = await fetch(`${shell.base}${path}`, { headers })
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

test('Chloé and Yusuf, of Marketing and Web, each read the payslips collection and an item over HTTP, their own rows only, and the other’s is a 404', async () => {
  const ids = (body: Record<string, unknown>) => (body.rows as { id: string }[]).map((r) => r.id)
  for (const [actor, other] of [[chloe, yusuf], [yusuf, chloe]] as const) {
    const listed = await get('/api/payslips', actor)
    assert.equal(listed.status, 200, `${actor}: ${JSON.stringify(listed.body)}`)
    assert.ok(ids(listed.body).includes(`2026-09~${actor}`), `${actor} reads their September payslip`)
    assert.ok(ids(listed.body).every((id) => id.endsWith(`~${actor}`)), `${actor} reads no one else’s: ${ids(listed.body)}`)
    assert.equal(listed.body.kept, ids(listed.body).length, 'and the count is of their rows alone')
    const own = await get(`/api/payslips/${encodeURIComponent(`2026-09~${actor}`)}`, actor)
    assert.equal(own.status, 200)
    assert.deepEqual([own.body.name, own.body.id], ['payslips', `2026-09~${actor}`], 'the item the page reads, as JSON')
    const theirs = await get(`/api/payslips/${encodeURIComponent(`2026-09~${other}`)}`, actor)
    assert.equal(theirs.status, 404, `${other}’s payslip is none to ${actor}`)
  }
})

test('a collection’s query string takes what its page’s address takes, and what is no collection, no session’s or too long is refused', async () => {
  const all = await get('/api/expenses', chloe)
  assert.equal(all.status, 200)
  const viewed = await get('/api/expenses?view=table', chloe)
  assert.equal(viewed.status, 200)
  assert.equal((viewed.body.spec as { layout: string }).layout, 'table', 'the layout the address names')
  assert.notEqual((all.body.spec as { layout: string }).layout, 'table', 'not the collection’s own')
  const filtered = await get('/api/expenses?across=1&q=ex-0003', chloe)
  assert.deepEqual((filtered.body.rows as { id: string }[]).map((r) => r.id), ['ex-0003'], 'the rows the text filter holds')
  const nowhere = await get('/api/nowhere', chloe)
  assert.equal(nowhere.status, 404)
  assert.match(String(nowhere.body.reason), /There is no collection nowhere/)
  assert.equal((await fetch(`${shell.base}/api/expenses`, { headers: { accept: 'application/json' } })).status, 401, 'no session, no read')
  const long = await get(`/api/expenses?q=${'x'.repeat(5000)}`, chloe)
  assert.equal(long.status, 400)
  assert.match(String(long.body.reason), /search is at most 4096 characters/)
})

test('every query a slice serves is a GET path: Chloé reads the chart of accounts and Yusuf Web’s milestones, both published, and Inès a project’s tasks, a graft’s query in SQL, each as JSON as her reading allows', async () => {
  const rows = (body: unknown) => body as unknown as Record<string, unknown>[]
  const chart = await get('/api/account/chart', chloe)
  assert.equal(chart.status, 200, JSON.stringify(chart.body))
  assert.ok(Array.isArray(chart.body) && rows(chart.body).length > 0, 'the chart’s rows, a list')
  assert.ok(rows(chart.body).every((r) => typeof r.code === 'string' && typeof r.label === 'string'), 'each with its code and its label')
  const milestones = await get('/api/project/milestones', yusuf)
  assert.equal(milestones.status, 200, JSON.stringify(milestones.body))
  assert.deepEqual(
    rows(milestones.body).filter((m) => m.project === 'halles-shop').map((m) => m.title).sort(),
    ['Build', 'Care and handover', 'Design', 'Launch'],
    'the shop’s four milestones, Web’s project',
  )
  const tasks = await get('/api/project-task/tasks?project=halles-shop', ines)
  assert.equal(tasks.status, 200, JSON.stringify(tasks.body))
  assert.ok(rows(tasks.body).some((t) => t.id === 't-6'), 'Inès, in Web, reads the tasks of Web’s shop')
  assert.deepEqual((await get('/api/project-task/tasks?project=nuvola-retainer', ines)).body, [], 'and none of Marketing’s retainer')
})

test('a query no slice serves is a 404, an argument its schema refuses a 400 naming each issue, and a read with no session a 401', async () => {
  const none = await get('/api/account/nothing', chloe)
  assert.equal(none.status, 404)
  assert.match(String(none.body.reason), /account has no query nothing/)
  const nowhere = await get('/api/nowhere/chart', chloe)
  assert.equal(nowhere.status, 404, 'nor a slice no one installed')
  const taken = await get('/api/account/chart?circle=web', chloe)
  assert.equal(taken.status, 400)
  assert.match(String(taken.body.reason), /circle is not asked for/)
  const missing = await get('/api/project-task/tasks', ines)
  assert.equal(missing.status, 400)
  assert.match(String(missing.body.reason), /project is a text/)
  const long = await get(`/api/project-task/tasks?project=${'x'.repeat(5000)}`, ines)
  assert.equal(long.status, 400, 'an argument past what a text holds')
  // A character is a code point, as the description's maxLength counts
  // it: 3800 characters, 4100 UTF-16 units, are read, and 4097 are not.
  const astral = await get(`/api/project-task/tasks?project=${encodeURIComponent('x'.repeat(3500) + '😀'.repeat(300))}`, ines)
  assert.deepEqual([astral.status, astral.body], [200, []], 'an emoji is one character: read, and no project’s')
  const past = await get(`/api/project-task/tasks?project=${encodeURIComponent('x'.repeat(4000) + '😀'.repeat(97))}`, ines)
  assert.equal(past.status, 400, '4097 characters are past what a text holds')
  assert.match(String(past.body.reason), /project is at most 4096 characters/, 'by the query’s own schema, never by the encoded query string’s length')
  assert.equal((await fetch(`${shell.base}/api/account/chart`, { headers: { accept: 'application/json' } })).status, 401, 'no session, no read')
})

const status = async (ids: string[]) =>
  Object.fromEntries((await su.query<{ id: string; status: string }>('SELECT id, status FROM expense.expense WHERE id = ANY($1)', [ids])).rows.map((r) => [r.id, r.status]))
const entries = async () => (await one<{ n: number }>('SELECT count(*)::int AS n FROM cella.log')).n

test('a call whose items passed their judgments and the notary refuses at its submit is refused whole, 422, with the notary’s reason, and logs nothing', async () => {
  const before = await entries()
  const yusufs = (await status(['ex-0005']))['ex-0005']
  // The log refuses the call's entry as the notary refuses one, past
  // every item's judgment.
  await su.query(`
    CREATE FUNCTION public.refuse_submit() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog AS $f$
    BEGIN
      RAISE EXCEPTION 'the notary refuses this call' USING ERRCODE = '09000';
    END
    $f$;
    CREATE TRIGGER refuse_submit BEFORE INSERT ON cella.log FOR EACH ROW WHEN (NEW.op = 'expense:expense:submit') EXECUTE FUNCTION public.refuse_submit();`)
  try {
    const sent = await shell.api('expense', 'submit', { form: 'expenses.submit', items: [{ id: 'ex-0002' }, { id: 'ex-0005' }, { id: 'ex-0011' }] }, thomas)
    assert.deepEqual([sent.status, sent.done.state], [422, 'refused'], JSON.stringify(sent))
    assert.deepEqual(sent.called?.applied, [], 'nothing applied')
    assert.deepEqual(sent.called?.refused.map((r) => r.item), [0, 1, 2], 'every item refused, by its place')
    assert.match(sent.called!.refused[0]!.reason, /the notary refuses this call/, 'an item that passed its judgment, by the call’s reason')
    assert.match(sent.called!.refused[1]!.reason, /ex-0005/, 'the item its judgment refused, by its own')
    assert.match(sent.called!.refused[2]!.reason, /the notary refuses this call/)
    assert.equal(sent.called?.entry, null)
    assert.equal(await entries(), before, 'no entry')
    assert.deepEqual(await status(['ex-0002', 'ex-0005', 'ex-0011']), { 'ex-0002': 'draft', 'ex-0005': yusufs, 'ex-0011': 'draft' }, 'every item is as it was')
  } finally {
    await su.query('DROP TRIGGER refuse_submit ON cella.log; DROP FUNCTION public.refuse_submit()')
  }
})

test('Thomas submits three expenses in one call over HTTP: his two drafts apply and Yusuf’s, long past submitted, is refused by its place, 200, one entry signed once', async () => {
  const before = await entries()
  const yusufs = (await status(['ex-0005']))['ex-0005']
  const sent = await shell.api('expense', 'submit', { form: 'expenses.submit', items: [{ id: 'ex-0002' }, { id: 'ex-0005' }, { id: 'ex-0011' }] }, thomas)
  assert.deepEqual(sent.asked, [202], 'the member signs the call once')
  assert.deepEqual([sent.status, sent.done.op, sent.done.state], [200, 'expense:expense:submit', 'settled'], JSON.stringify(sent))
  assert.deepEqual(sent.called?.applied, [0, 2], 'the items that applied, by their places')
  assert.deepEqual(sent.called?.refused.map((r) => r.item), [1], 'the item refused, by its place')
  assert.match(sent.called!.refused[0]!.reason, /ex-0005/)
  assert.equal(sent.called?.entry, sent.done.entry, 'the entry that logged the call')
  assert.equal(await entries(), before + 1, 'one entry, the call’s')
  assert.deepEqual(await status(['ex-0002', 'ex-0005', 'ex-0011']), { 'ex-0002': 'submitted', 'ex-0005': yusufs, 'ex-0011': 'submitted' }, 'the refused item is as it was')
})

test('a call none of whose items applies is refused whole, 422, each item’s reason by its place, and logs nothing', async () => {
  const before = await entries()
  const sent = await shell.api('expense', 'submit', { form: 'expenses.submit', items: [{ id: 'ex-0005' }, { id: 'ex-0006' }] }, thomas)
  assert.deepEqual([sent.status, sent.done.state], [422, 'refused'], JSON.stringify(sent))
  assert.deepEqual(sent.called?.applied, [])
  assert.deepEqual(sent.called?.refused.map((r) => r.item), [0, 1])
  assert.equal(sent.called?.entry, null)
  assert.match(sent.done.reason ?? '', /item 0: .*ex-0005.*; item 1: .*ex-0006/)
  assert.equal(await entries(), before, 'no entry')
})

test('Camille refuses two expenses in one atomic call over HTTP, one of them long approved: 422, every item refused by its place, the one rolled back with the call by the call’s reason, and logs nothing', async () => {
  assert.deepEqual(await status(['ex-0002']), { 'ex-0002': 'submitted' }, 'Thomas’s submission above stands')
  const before = await entries()
  const yusufs = (await status(['ex-0005']))['ex-0005']
  const sent = await shell.api('expense', 'refuse', { form: 'expenses.refuse', items: [{ id: 'ex-0002' }, { id: 'ex-0005' }] }, camille)
  assert.deepEqual([sent.status, sent.done.state], [422, 'refused'], JSON.stringify(sent))
  assert.deepEqual(sent.called?.applied, [], 'nothing applied')
  assert.deepEqual(sent.called?.refused.map((r) => r.item), [0, 1], 'every item refused, by its place')
  assert.deepEqual(sent.called!.refused[0], { item: 0, reason: 'the call is atomic and item 1 was refused', fix: 'Fix item 1, or call without it.' }, 'the item that passed its judgment, by the call’s reason and fix')
  assert.match(sent.called!.refused[1]!.reason, /ex-0005/, 'the item its judgment refused, by its own')
  assert.equal(sent.called?.entry, null)
  assert.equal(await entries(), before, 'no entry')
  assert.deepEqual(await status(['ex-0002', 'ex-0005']), { 'ex-0002': 'submitted', 'ex-0005': yusufs }, 'every item is as it was')
})

test('Thomas submits by `send` with items, as a page’s script posts a plural call, answered as REST answers it', async () => {
  const sent = await shell.send({ at: { collection: 'expenses' }, write: 'submit', items: [{ id: 'ex-0015', fields: [] }] }, thomas)
  assert.deepEqual([sent.status, sent.done.state], [200, 'settled'], JSON.stringify(sent))
  assert.deepEqual(sent.called?.applied, [0])
  assert.deepEqual(await status(['ex-0015']), { 'ex-0015': 'submitted' })
})

test('atomic asked of a command that does not leave it to its caller, an expense’s submit and a motion’s stance, and items posted to a command that takes one at a time, are refused 400 before anything is signed', async () => {
  const before = await entries()
  const asked = await shell.api('expense', 'submit', { form: 'expenses.submit', items: [{ id: 'ex-0002' }], atomic: true }, thomas)
  assert.deepEqual([asked.status, asked.asked], [400, []], JSON.stringify(asked))
  assert.match(asked.done.reason ?? '', /declares atomic false, not its caller's choice/)
  const motion = (await su.query<{ id: string }>('SELECT id FROM motion.motion ORDER BY id LIMIT 1')).rows[0].id
  const stance = await shell.api('motion', 'vote', { form: 'motions.vote', items: [{ id: motion, fields: { stance: 'consent' } }], atomic: true }, camille)
  assert.deepEqual([stance.status, stance.asked], [400, []], JSON.stringify(stance))
  assert.match(stance.done.reason ?? '', /declares atomic false, not its caller's choice/)
  const one = await shell.api('meeting', 'schedule', { form: 'meetings.schedule', items: [{ fields: { title: 'Two at once' } }] }, thomas)
  assert.equal(one.status, 400)
  assert.match(one.done.reason ?? '', /meeting:meeting:schedule takes one item at a time/)
  const none = await shell.api('expense', 'submit', { form: 'expenses.submit', items: [] }, thomas)
  assert.equal(none.status, 400)
  assert.match(none.done.reason ?? '', /items is a list of at least one item/)
  assert.equal(await entries(), before, 'none of them wrote')
})
