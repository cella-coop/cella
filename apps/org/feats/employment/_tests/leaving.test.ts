// Employment's leaving, on a database holding only the app's core and
// this feat: it writes the contract's last day and ends the circle
// membership the hire gave on the day after it, which the log replays
// to; `employment.ends` lets it stand; a last day after the contract's,
// one before the hire or before the leaving's own day, and a contract
// that ended before the verdict date
// are refused before anything is written; and a call of several is one
// entry, each leaving alone, as its label declares. Run by `cella test
// slice employment`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { atomic, single, type Called, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type End, type Ended, type Entry, type Hire } from '../shared/models/index.ts'
import { actions } from '../shared/models/commands.ts'
import * as hires from '../server/handlers/hire.ts'
import * as ends from '../server/handlers/end.ts'
import { postgres } from '../server/drivers/pg/staff.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'leaving.example'
const camille = 'camille@leaving.example'
const as: Deps = { db, actor: camille, sign: signer(scope, camille, fixture(camille, 'laptop')) }

const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>) => (input: I, deps: Deps, open: Open) => single(command, open)(input, deps)
const hire = once(hires.hire)
const end = once(ends.end)

const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)
const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// A hire of `worker` working in Web, on the contract `over` names, with a
// first device of its own.
const hireOf = (worker: string, key: string, over: Partial<Hire> = {}): Hire => ({
  worker, name: 'Someone', job: 'developer', contract: 'permanent', start: '2026-10-24', minutes: 2100, key, label: 'laptop', working: 'web',
  ...over,
})

const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

const row = async (address: string) =>
  (
    await db.query<{ until: string | null; membership: number }>(
      `SELECT to_char(until, 'YYYY-MM-DD') AS until, membership::float8 AS membership FROM employment.worker WHERE address = $1`,
      [address],
    )
  ).rows[0]

const seatOf = async (id: number) =>
  (await db.query(`SELECT to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until FROM circle.member WHERE id = $1`, [id])).rows[0]

before(async () => {
  await db.connect()
  // Every actor holds every power, and every feature is enabled
  // everywhere, in place of core's guards, which read seats, mandates and
  // a layout this test does not make; any device signs for anyone.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web') ON CONFLICT DO NOTHING`)
})

after(async () => {
  await db.end()
})

test('a leaving writes the last day and ends the circle membership the hire gave on the day after it, which the log replays to', async () => {
  const ines = 'ines@leaving.example'
  settledOf(await hire(hireOf(ines, 'ab'.repeat(32)), as, postgres))
  const { membership } = await row(ines)
  const ended = settledOf<Ended>(await end({ worker: ines, until: '2026-12-31' }, as, postgres))
  assert.deepEqual(ended, { worker: ines, until: '2026-12-31', members: { parted: [{ seat: membership, until: '2027-01-01' }] } })
  assert.deepEqual(await row(ines), { until: '2026-12-31', membership })
  assert.deepEqual(await seatOf(membership), { since: '2026-10-24', until: '2027-01-01' })
  const s = replay(await logged()).get(ines)
  assert.deepEqual([s?.until, s?.membership], ['2026-12-31', membership])
  // A second leaving may end it sooner, and ends the circle membership
  // sooner with it.
  settledOf(await end({ worker: ines, until: '2026-11-30' }, as, postgres))
  assert.deepEqual(await seatOf(membership), { since: '2026-10-24', until: '2026-12-01' })
})

test('a later last day, one before the hire, and a contract that has ended are refused before anything is written', async () => {
  const noor = 'noor@leaving.example'
  settledOf(await hire(hireOf(noor, 'cd'.repeat(32), { contract: 'fixed-term', until: '2027-04-30' }), as, postgres))
  assert.equal(reason(await end({ worker: noor, until: '2027-05-31' }, as, postgres)), 'the last day, 2027-05-31, is after the contract\'s, 2027-04-30. Name a last day on or before it.')
  assert.equal(reason(await end({ worker: noor, until: '2026-10-23' }, as, postgres)), 'the contract ends on 2026-10-23, before it starts on 2026-10-24: end it on its first day or later')
  assert.equal(reason(await end({ worker: 'nobody@leaving.example', until: '2026-12-31' }, as, postgres)), 'no such worker. Name a worker the coop employs.')
  assert.deepEqual((await row(noor)).until, '2027-04-30')
  await db.query(`UPDATE employment.worker SET until = '2026-10-01', start = '2026-09-01', hired = '2026-09-01' WHERE address = $1`, [noor])
  assert.equal(reason(await end({ worker: noor, until: '2026-09-30' }, as, postgres)), 'the contract ended on 2026-10-01. A leaving ends a contract that still runs.')
})

test('a last day before the leaving\'s own day is refused, naming the earliest it may name, and one on that day stands', async () => {
  const sami = 'sami@leaving.example'
  settledOf(await hire(hireOf(sami, '12'.repeat(32), { start: '2026-09-01' }), as, postgres))
  // Hired in September, so a day before the leaving's own is after the hire.
  await db.query(`UPDATE employment.worker SET hired = '2026-09-01' WHERE address = $1`, [sami])
  assert.equal(
    reason(await end({ worker: sami, until: '2026-10-23' }, as, postgres)),
    'the last day, 2026-10-23, is before the leaving\'s own day, 2026-10-24. Name 2026-10-24 or a later day, and correct what was logged or claimed before it by those records\' own commands.',
  )
  assert.equal((await row(sami)).until, null)
  const ended = settledOf<Ended>(await end({ worker: sami, until: '2026-10-24' }, as, postgres))
  assert.equal(ended.until, '2026-10-24')
  assert.deepEqual(await seatOf((await row(sami)).membership), { since: '2026-10-24', until: '2026-10-25' })
})

test('employment.ends refuses a leaving whose circle membership from the hire runs past the day after the last', async () => {
  const lea = 'lea@leaving.example'
  settledOf(await hire(hireOf(lea, 'ef'.repeat(32)), as, postgres))
  await db.query(`UPDATE employment.worker SET until = '2026-12-31' WHERE address = $1`, [lea])
  const ends = async (payload: object) => (await db.query<{ r: string | null }>('SELECT employment.ends($1) AS r', [payload])).rows[0].r
  assert.equal(await ends({ worker: lea, until: '2026-12-31' }), 'the circle membership from the hire runs past the day after the last. End it in the leaving\'s own write.')
  assert.equal(await ends({ worker: lea, until: '2027-01-31' }), 'the write did not end the contract on the day it names. End it on the day the write names.')
})

test('a leaving declares each item alone, and refuses a caller asking it whole', async () => {
  assert.equal(atomic(actions['employment:worker:end']), false)
  await assert.rejects(ends.end([{ worker: 'zoe@leaving.example', until: '2026-12-31' } satisfies End], as, postgres, { atomic: true }), /declares atomic false, not its caller's choice/)
})
