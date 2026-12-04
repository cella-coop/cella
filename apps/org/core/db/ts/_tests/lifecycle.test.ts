// A lifecycle's SQL, as the driver writes it: its column's CHECK and its
// trigger's transition, found in a slice's migrations token for token or
// named where they are not; and, run by Postgres over every pair of
// statuses, judging as the lifecycle's states and `before` rules do. Run
// by `cella test slice db`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { lifecycle } from '@cella/org-models'
import { lifecycleDisagreeing, lifecycleSql, lifecycleUnheld } from '../src/index.ts'

const task = lifecycle({
  column: 'task.status',
  states: [
    { value: 'open', category: 'unstarted' },
    { value: 'held', category: 'backlog' },
    { value: "won't", category: 'cancelled' },
    { value: 'done', category: 'completed' },
  ],
  moves: {
    'task:task:hold': { from: ['open'], to: 'held' },
    'task:task:drop': { from: ['open', 'held'], to: "won't" },
    'task:task:finish': { from: ['open', 'held'], to: 'done', stamp: 'finished' },
  },
})

test('its CHECK lists the statuses in order, and its trigger refuses outside one pair per status a move leads from', () => {
  assert.deepEqual(lifecycleSql(task), {
    check: `status IN ('open', 'held', 'won''t', 'done')`,
    moves: `(OLD.status, NEW.status) NOT IN (('open', 'held'), ('open', 'won''t'), ('held', 'won''t'), ('open', 'done'), ('held', 'done'))`,
  })
})

test('a migration holds the lifecycle where it writes both, and is named where it writes either otherwise', () => {
  const { check, moves } = lifecycleSql(task)
  const sql = `CREATE TABLE task.task (\n  status text NOT NULL DEFAULT 'open' CHECK (${check})\n);\n  IF ${moves.replace(', ', ',\n    ')} THEN`
  assert.deepEqual(lifecycleUnheld(sql, task), [])
  assert.deepEqual(lifecycleUnheld(sql.replace(`'held', `, ''), task), [`no migration holds task.status by CHECK (${check})`])
  assert.match(lifecycleUnheld(sql.replace(`('held', 'done')`, `('done', 'held')`), task)[0], /trigger refuses a move of task.status/)
})

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('Postgres judges every pair of statuses as the lifecycle does', async () => {
  assert.deepEqual(await lifecycleDisagreeing(db, task), [])
})
