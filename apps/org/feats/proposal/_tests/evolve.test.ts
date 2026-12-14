// Replay equality on a fixture log (architecture.md, "Replay equality"),
// on a database holding the app's core and this feat, in a transaction
// rolled back after: the log folded by proposal's SQL folds and replayed
// by its evolve gives the same proposals, row for row, each title as its
// commitment, which the fold applies; evolve moves a proposal by its
// lifecycle's step, refusing a move from a state not its as the trigger
// refuses it, and refuses a draft of one there and an event on one not;
// replay starts from the proposals the founding carried, and an erasure
// of a proposal's profile data takes its title's commitment. Run by
// `cella test slice proposal`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { evolve, replay, versions, type Entry, type Evolved } from '../shared/models/index.ts'

const db = new pg.Client()
const sacha = 'sacha@evolved.example'
const ids = ['p-9901', 'p-9902', 'p-9903', 'p-9904']
const title = (c: string) => ({ $commit: c.repeat(32) })
let circle = ''

const entry = (n: number, verb: string, proposal: string, date: string, payload: Record<string, unknown> = {}): Entry => ({
  n,
  op: `proposal:proposal:${verb}`,
  actor: sacha,
  date,
  payload: { proposal, circle, ...payload },
  v: versions,
})
const draft = (n: number, proposal: string, date: string, c: string) => entry(n, 'draft', proposal, date, { joint: null, created: date, title: title(c) })

// The fixture log: four drafted; one published and adopted at its first
// revision by a motion, one published and withdrawn, one withdrawn a
// draft, one left a draft. A revision and an author added change no
// proposal's row.
const log = (): Entry[] => [
  draft(1, 'p-9901', '2041-03-01', 'a1'),
  draft(2, 'p-9902', '2041-03-01', 'a2'),
  draft(3, 'p-9903', '2041-03-02', 'a3'),
  draft(4, 'p-9904', '2041-03-02', 'a4'),
  entry(5, 'publish', 'p-9901', '2041-03-04', { opened: '2041-03-04' }),
  entry(6, 'publish', 'p-9902', '2041-03-04', { opened: '2041-03-04' }),
  { n: 7, op: 'proposal:author:add', actor: sacha, date: '2041-03-05', payload: { proposal: 'p-9901', circle, person: sacha }, v: versions },
  entry(8, 'withdraw', 'p-9902', '2041-03-06', { ended: '2041-03-06' }),
  entry(9, 'withdraw', 'p-9903', '2041-03-06', { ended: '2041-03-06' }),
  entry(10, 'adopt', 'p-9901', '2041-03-10', { revision: 1, motion: 'm-2041-010', adopted: '2041-03-10' }),
]

// Folds each entry by proposal's own folds, as `cella.fold_log` does, but
// an author added, which changes no proposal's row.
async function fold(entries: Entry[]) {
  for (const e of entries.filter((x) => x.op.startsWith('proposal:proposal:'))) {
    await db.query(`SELECT proposal.fold_${e.op.split(':')[2]}($1)`, [{ ...e, cause: null }])
  }
}

// The proposals as `proposal.proposal` holds them, and the titles'
// commitments the fold applied, as evolve makes them.
async function folded(): Promise<Evolved[]> {
  const { rows } = await db.query<Evolved>(
    `SELECT p.circle, p.id, json_build_object('commitment', encode(c.commitment, 'hex'), 'n', c.n::int) AS title, p.joint, p.state,
            p.created::text, p.opened::text, p.ended::text, p.motion, p.adopted
     FROM proposal.proposal p
     LEFT JOIN cella.commitment c ON c.field = 'proposal.proposal.title' AND c.subject = p.id
     WHERE p.id = ANY($1) ORDER BY p.id`,
    [ids],
  )
  return rows
}

before(async () => {
  await db.connect()
  await db.query('BEGIN')
  circle = (await db.query<{ c: string }>('SELECT circle.assembly() AS c')).rows[0].c
  await db.query(`INSERT INTO person.person (circle, address, name) VALUES (circle.assembly(), $1, 'Sacha')`, [sacha])
  await fold(log())
})

after(async () => {
  await db.query('ROLLBACK')
  await db.end()
})

test('a log folded by the SQL folds and replayed by evolve gives the same proposals, row for row', async () => {
  const state = replay(log())
  assert.deepEqual([...state.keys()].sort(), ids)
  assert.deepEqual(
    ids.map((id) => [state.get(id)?.state, state.get(id)?.opened, state.get(id)?.ended, state.get(id)?.motion, state.get(id)?.adopted]),
    [['adopted', '2041-03-04', '2041-03-10', 'm-2041-010', 1], ['withdrawn', '2041-03-04', '2041-03-06', null, null],
      ['withdrawn', null, '2041-03-06', null, null], ['draft', null, null, null, null]],
  )
  assert.deepEqual(await folded(), ids.map((id) => state.get(id)))
})

test('evolve moves a proposal by its lifecycle\'s step, refusing a move from a state not its, as the trigger refuses it', async () => {
  assert.throws(() => replay([...log(), entry(11, 'adopt', 'p-9904', '2041-03-11', { revision: 1, motion: 'm-2041-011' })]), /proposal:proposal:adopt: the proposal is draft, not open/)
  assert.throws(() => replay([...log(), entry(11, 'publish', 'p-9902', '2041-03-11')]), /proposal:proposal:publish: the proposal is withdrawn, not draft/)
  await db.query('SAVEPOINT refused')
  await assert.rejects(fold([entry(11, 'adopt', 'p-9904', '2041-03-11', { revision: 1, motion: 'm-2041-011' })]), /p-9904 is draft, and cannot become adopted/)
  await db.query('ROLLBACK TO SAVEPOINT refused')
})

test('evolve refuses a draft of a proposal there, and an event on one not', () => {
  assert.throws(() => replay([draft(1, 'p-9905', '2041-03-01', 'b1'), draft(2, 'p-9905', '2041-03-02', 'b2')]), /entry 2 drafts p-9905, which is already there/)
  assert.throws(() => evolve(null, { type: 'published', n: 9, proposal: 'p-9906', day: '2041-03-03' }), /entry 9 has p-9906 published, which no draft made/)
})

test('replay starts from the proposals the founding carried, and an erasure of a proposal\'s profile data takes its title\'s commitment', () => {
  const row = {
    circle, id: 'p-9907', title: title('c7'), joint: null, state: 'open', created: '2041-02-01', opened: '2041-02-02', ended: null,
    motion: null, adopted: null, body: null,
  }
  const founding: Entry = { n: 1, op: 'membership-motion:scope:found', actor: sacha, date: '2041-03-01', payload: { carried: { tables: [{ table: 'proposal.proposal', rows: [row] }] } }, v: versions }
  const erasure: Entry = { n: 3, op: 'person:person:forget', actor: sacha, date: '2041-03-03', payload: { $erasure: { subject: 'p-9907', erased: ['profile'] } }, v: versions }
  const state = replay([founding, entry(2, 'withdraw', 'p-9907', '2041-03-02'), erasure])
  const { body: _, ...held } = row
  assert.deepEqual(state.get('p-9907'), { ...held, title: { commitment: null, n: 1 }, state: 'withdrawn', ended: '2041-03-02' })
})
