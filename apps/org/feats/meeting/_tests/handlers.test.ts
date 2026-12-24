// Meeting's handlers, on a database holding only the app's core and this
// feat, each a write signed by a member who holds schedule-meeting,
// discuss and keep-minutes in the root: a schedule, an agenda's add, move
// and remove, a hold and the minutes write the meeting evolve leaves,
// which their entries replay to, row for row; what the triggers and the
// hold's guard would refuse is refused before the append, in their
// words; and a cancel over a meeting another write settled since its
// load is refused. Run by `cella test slice meeting`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Called, type Db, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import { replay, type Added, type Entry, type Scheduled } from '../shared/models/index.ts'
import { add, cancel, hold, minute, move, remove, schedule } from '../server/handlers/meeting.ts'
import { postgres } from '../server/drivers/pg/meetings.ts'
import type { Open } from '../server/ports/index.ts'

const db = new pg.Client()
const scope = 'meetings.example'
const keeper = 'keeper@meetings.example'
const as = (actor: string): Deps => ({ db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) })
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : out.state)

// A command called with one item, answering its write's outcome.
const once = <I, T>(command: (items: I[], deps: Deps, open: Open) => Promise<Called<T>>, input: I, deps: Deps, open: Open) => single(command, open)(input, deps)

const settledOf = <T>(out: { state: string; reason?: string; value?: T }): T => {
  assert.equal(out.state, 'settled', reason(out))
  return out.value as T
}

// The pg driver, each append it makes counted, and `after` run after each
// load, as another write landing between the two.
const counted = (after?: (tx: Db) => Promise<unknown>) => {
  const seen = { appends: 0 }
  const open: Open = (tx) => {
    const port = postgres(tx)
    return {
      ...port,
      load: async (id) => {
        const loaded = await port.load(id)
        await after?.(tx)
        return loaded
      },
      append: async (...args) => {
        seen.appends++
        return port.append(...args)
      },
    }
  }
  return { open, seen }
}

// The log's settled entries, in order, as a fold reads them.
const logged = async (): Promise<Entry[]> =>
  (
    await db.query<Entry>(
      `SELECT l.n::float8 AS n, l.op, l.actor, to_char(l.date, 'YYYY-MM-DD') AS date, i.item AS payload, coalesce(l.form -> '$v', '{}') AS v
       FROM cella.log l CROSS JOIN LATERAL cella.items(l.form) WITH ORDINALITY AS i(item, at)
       WHERE l.settled ORDER BY l.n, i.at`,
    )
  ).rows

// A meeting as its rows hold it, its agenda's presenters as they are.
const row = async (id: string) =>
  (
    await db.query(
      `SELECT m.id, m.circle, m.title, to_char(m.at, 'YYYY-MM-DD"T"HH24:MI') AS at, m.place, m.link, to_char(m.scheduled, 'YYYY-MM-DD') AS scheduled,
         m.status, to_char(m.settled, 'YYYY-MM-DD') AS settled, to_char(m.minuted, 'YYYY-MM-DD') AS minuted,
         coalesce((SELECT json_agg(json_build_object('id', i.id, 'circle', i.circle, 'pos', i.pos, 'title', i.title, 'presenter', i.presenter, 'minutes', i.minutes) ORDER BY i.pos, i.id)
                   FROM meeting.item i WHERE i.meeting = m.id), '[]') AS agenda
       FROM meeting.meeting m WHERE m.id = $1`,
      [id],
    )
  ).rows[0]

let root = ''

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Keeper')`, [keeper])
  await db.query(`INSERT INTO person.device (key, alg, address, label, enrolled) VALUES (decode($1, 'hex'), 'ed25519', $2, 'laptop', '2025-01-01')`, [(await fixture(keeper, 'laptop')).key, keeper])
  root = (await db.query<{ id: string }>('SELECT circle.assembly() AS id')).rows[0].id
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('handlers-secretary', $1, 'Secretary')`, [root])
  for (const power of ['schedule-meeting', 'discuss', 'keep-minutes']) {
    await db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('handlers-secretary', $1, $2, $3, '2025-01-01')`, [root, power, `m-test/${power}`])
  }
  await db.query(`INSERT INTO circle.tenure (circle, holder, role) VALUES ($1, $2, 'handlers-secretary')`, [root, keeper])
  await db.query(`INSERT INTO circle.enabled_feature (circle, feat) VALUES ($1, 'meeting') ON CONFLICT DO NOTHING`, [root])
})

after(async () => {
  await db.end()
})

test('each handler writes the meeting evolve leaves, which its entries replay to, row for row', async () => {
  const { open } = counted()
  const made = settledOf<Scheduled>(await once(schedule, { circle: root, title: 'Handlers', day: '2026-10-24', time: '09:30', place: 'Studio' }, as(keeper), open))
  assert.deepEqual(made, { meeting: `${root}-2026-10-24`, circle: root, at: '2026-10-24T09:30' })
  const again = settledOf<Scheduled>(await once(schedule, { circle: root, title: 'Handlers, later', day: '2026-10-24', time: '15:00', link: 'https://meet.example/h' }, as(keeper), open))
  assert.equal(again.meeting, `${root}-2026-10-24-2`, 'a second meeting that day is numbered')
  const items: Added[] = []
  for (const [title, presenter, minutes] of [['Pipeline', 'Camille', 20], ['Staffing', undefined, undefined], ['Rate card', 'Yusuf', 10]] as const) {
    items.push(settledOf<Added>(await once(add, { meeting: made.meeting, title, presenter, minutes }, as(keeper), open)))
  }
  assert.deepEqual(items.map((i) => i.pos), [1, 2, 3], 'each item after the last')
  settledOf(await once(move, { meeting: made.meeting, item: items[2].item, to: 0 }, as(keeper), open))
  settledOf(await once(remove, { meeting: made.meeting, item: items[1].item }, as(keeper), open))
  settledOf(await once(hold, { meeting: made.meeting }, as(keeper), open))
  settledOf(await once(minute, { meeting: made.meeting }, as(keeper), open))
  settledOf(await once(minute, { meeting: made.meeting }, as(keeper), open))
  const held = await row(made.meeting)
  assert.deepEqual(
    held.agenda.map((i: { title: string; pos: number }) => [i.title, i.pos]),
    [['Rate card', 0], ['Pipeline', 1]],
  )
  assert.deepEqual([held.status, held.settled, held.minuted, held.scheduled], ['held', '2026-10-24', '2026-10-24', '2026-10-24'])
  const { struck, ...evolved } = replay(await logged()).get(made.meeting)!
  assert.ok(evolved.agenda.every((i) => i.presenter.commitment), 'each entry commits to its presenter')
  assert.deepEqual(struck.map((i) => i.id), [items[1].item], 'the item removed keeps its presenter\'s commitment')
  assert.deepEqual(
    { ...evolved, agenda: evolved.agenda.map((i) => ({ ...i, presenter: held.agenda.find((h: { id: number }) => h.id === i.id)?.presenter })) },
    held,
  )
})

test('what the triggers and the hold\'s guard would refuse is refused before the append, in their words', async () => {
  const { open, seen } = counted()
  const made = `${root}-2026-10-24`
  const later = `${root}-2026-10-24-2`
  const ahead = settledOf<Scheduled>(await once(schedule, { circle: root, title: 'Ahead', day: '2026-11-20', time: '10:00' }, as(keeper), open))
  seen.appends = 0
  assert.equal(reason(await once(hold, { meeting: ahead.meeting }, as(keeper), open)), `meeting ${ahead.meeting} meets on 2026-11-20, and is not held before its day. Hold it on 2026-11-20 or after.`)
  assert.equal(reason(await once(add, { meeting: made, title: 'Any other business' }, as(keeper), open)), `${made} was held on 2026-10-24: its agenda is fixed`)
  assert.equal(reason(await once(cancel, { meeting: made }, as(keeper), open)), `${made} was held on 2026-10-24`)
  assert.equal(reason(await once(move, { meeting: ahead.meeting, item: 999999, to: 0 }, as(keeper), open)), `${ahead.meeting} has no item 999999`)
  assert.equal(reason(await once(hold, { meeting: 'nowhere' }, as(keeper), open)), 'no meeting nowhere. Name a meeting the coop holds.')
  assert.equal(seen.appends, 0, 'no refused write reached the append')
  settledOf(await once(cancel, { meeting: later }, as(keeper), open))
  assert.equal(reason(await once(minute, { meeting: later }, as(keeper), open)), `${later} was cancelled: it has no minutes`)
})

test('a cancel over a meeting another write held since its load is refused', async () => {
  const made = settledOf<Scheduled>(await once(schedule, { circle: root, title: 'Raced', day: '2026-10-24', time: '18:00' }, as(keeper), postgres))
  const { open } = counted((tx) => tx.query(`UPDATE meeting.meeting SET status = 'held', settled = cella.verdict_date() WHERE id = $1`, [made.meeting]))
  assert.equal(reason(await once(cancel, { meeting: made.meeting }, as(keeper), open)), `${made.meeting} moved on since it was read`)
})
