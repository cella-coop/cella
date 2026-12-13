// A lifecycle's SQL, as the driver writes it: its column's CHECK and its
// trigger's transition, found in a slice's migrations token for token or
// named where they are not; and a table installed with them judging, in
// Postgres, every pair of statuses as the lifecycle's states and
// `before` rules do, and named apart where its trigger is dropped, a
// refusal is added or its CHECK lists another status. Run by `cella test
// slice db`.

import { after, afterEach, before, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { lifecycle } from '@cella/org-models'
import { lifecycleDisagreeing, lifecycleSql, lifecycleUnheld, undeclared, type Installed } from '../src/index.ts'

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

// The task's lifecycle with an open task edited in place, its label
// changed while it is open.
const drafted = lifecycle({ column: task.column, states: task.states, moves: task.moves, editable: ['open'] })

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

test("a status edited in place is one more pair its trigger refuses outside, from it to itself, after the moves'", () => {
  assert.equal(
    lifecycleSql(drafted).moves,
    `(OLD.status, NEW.status) NOT IN (('open', 'held'), ('open', 'won''t'), ('held', 'won''t'), ('open', 'done'), ('held', 'done'), ('open', 'open'))`,
  )
})

test('a lifecycle declaring no move writes no transition, since NOT IN () is no SQL', () => {
  assert.throws(() => lifecycleSql({ ...task, moves: {} }), /declares no move/)
})

test('a status no lifecycle declares is chosen outside its statuses', () => {
  assert.equal(undeclared(['open']), 'undeclared')
  assert.equal(undeclared(['undeclared', 'undeclared-']), 'undeclared--')
})

const db = new pg.Client()

// The task table as a slice would install it, in a transaction rolled
// back after each test: its CHECK and its trigger as the driver writes
// them, and a stamp that the CHECKs hold to the status.
const { check, moves } = lifecycleSql(task)
const installed = `
  CREATE TEMP TABLE task (
    id text PRIMARY KEY,
    label text NOT NULL,
    status text NOT NULL DEFAULT 'open' CHECK (${check}),
    finished date,
    CHECK ((status = 'done') = (finished IS NOT NULL))
  );
  CREATE FUNCTION pg_temp.moves() RETURNS trigger LANGUAGE plpgsql AS $$
  BEGIN
    IF ${moves} THEN
      RAISE EXCEPTION '% is %, and cannot become %', OLD.id, OLD.status, NEW.status;
    END IF;
    RETURN NEW;
  END
  $$;
  CREATE TRIGGER moves BEFORE UPDATE ON task FOR EACH ROW EXECUTE FUNCTION pg_temp.moves();
`
const at: Installed = {
  table: 'pg_temp.task',
  key: 'id',
  row: (status) => ({ id: 't-1', label: 'Paint the door', status, finished: status === 'done' ? '2026-12-04' : null }),
}

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

beforeEach(async () => {
  await db.query('BEGIN')
  await db.query(installed)
})

afterEach(async () => {
  await db.query('ROLLBACK')
})

test('the installed CHECK and trigger judge every pair of statuses, and one undeclared, as the lifecycle does', async () => {
  assert.deepEqual(await lifecycleDisagreeing(db, task, at), [])
})

test('with its trigger dropped, the moves the lifecycle refuses are named, let stand', async () => {
  await db.query('DROP TRIGGER moves ON task')
  const named = await lifecycleDisagreeing(db, task, at)
  assert.ok(named.includes(`task.status: done to open is let stand, which the lifecycle's moves refuse`), named.join('\n'))
  assert.ok(named.includes(`task.status: open to open is let stand, which the lifecycle's moves refuse`), named.join('\n'))
})

test('with a refusal the lifecycle has not, the move it refuses is named', async () => {
  await db.query(`CREATE FUNCTION pg_temp.holds() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF OLD.status = 'held' AND NEW.status = 'done' THEN RAISE EXCEPTION 'a held task stays held'; END IF;
      RETURN NEW;
    END $$`)
  await db.query('CREATE TRIGGER holds BEFORE UPDATE ON task FOR EACH ROW EXECUTE FUNCTION pg_temp.holds()')
  assert.deepEqual(await lifecycleDisagreeing(db, task, at), [`task.status: held to done is refused, which the lifecycle's moves let: a held task stays held`])
})

test('with its CHECK listing another status, or dropped, the CHECK is named', async () => {
  const { rows } = await db.query<{ name: string }>(`SELECT conname AS name FROM pg_constraint WHERE conrelid = 'pg_temp.task'::regclass AND pg_get_constraintdef(oid) LIKE '%''held''%'`)
  await db.query(`ALTER TABLE task DROP CONSTRAINT ${rows[0].name}`)
  await db.query(`ALTER TABLE task ADD CONSTRAINT listed CHECK (status IN ('open', 'held', 'won''t', 'done', 'lost'))`)
  assert.deepEqual(await lifecycleDisagreeing(db, task, at), [`task.status: its CHECK listed lists open, held, won't, done, lost, not the lifecycle's open, held, won't, done`])
  await db.query('ALTER TABLE task DROP CONSTRAINT listed')
  const named = await lifecycleDisagreeing(db, task, at)
  assert.equal(named[0], 'task.status: 0 CHECKs over the status alone, not one')
  assert.ok(named.includes('task.status: a row undeclared is let stand, which the lifecycle does not declare'), named.join('\n'))
})

test('a status edited in place is let stay where its trigger lets it, and named where its trigger refuses it or the lifecycle does not declare it', async () => {
  const opened = await lifecycleDisagreeing(db, drafted, at)
  assert.equal(opened.length, 1, opened.join('\n'))
  assert.match(opened[0], /^task.status: open to open is refused, which the lifecycle's moves let: t-1 is open, and cannot become open$/)
  await db.query(`CREATE OR REPLACE FUNCTION pg_temp.moves() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF ${lifecycleSql(drafted).moves} THEN RAISE EXCEPTION '% is %, and cannot become %', OLD.id, OLD.status, NEW.status; END IF;
      RETURN NEW;
    END $$`)
  assert.deepEqual(await lifecycleDisagreeing(db, drafted, at), [])
  assert.deepEqual(await lifecycleDisagreeing(db, task, at), [`task.status: open to open is let stand, which the lifecycle's moves refuse`])
})
