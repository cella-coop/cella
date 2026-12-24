// Membership-project's handlers, on a database holding the app's core,
// the membership and project feats and this graft: a share is granted
// under the id it claims, in its project's currency on the verdict date,
// and one beyond what is left of the budget refused by the graft's
// trigger; a placing seats its lead and members as tenures of the project
// lead and project member roles naming the project, one written whole
// replacing the one before it, ending the tenures it drops and keeping
// one it names again, and one of no lead and no members leaving none; a
// project not there is refused before anything is written, and one
// archived, or naming a person who is no active member, by the placing's
// rules. Run by `cella test slice membership-project`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import { single, type Deps } from '@cella/org-db'
import { fixture, signer } from '@cella/org-sign'
import * as api from '../server/api/index.ts'

// The graft's writes, each called with one item, answering its write's outcome.
const place = single(api.placeProject)
const share = single(api.shareProject)

const db = new pg.Client()
const scope = 'test.example'
const actor = 'camille@test.example'
const hugo = 'hugo@test.example'
const yusuf = 'yusuf@test.example'
const ines = 'ines@test.example'
const as: Deps = { db, actor, sign: signer(scope, actor, fixture(actor, 'laptop')) }
const reason = (out: { state: string; reason?: string }) => (out.state === 'refused' ? (out.reason ?? '') : `not refused: ${out.state}`)
// The tenures held for a project, running or ended, by seat, each its
// holder, its role, the circle it is held in, and its days.
const tenuresOf = async (project: string) =>
  (await db.query<{ seat: number; holder: string; role: string; circle: string; since: string; until: string | null }>(
    `SELECT id::float8 AS seat, holder, role, circle, to_char(since, 'YYYY-MM-DD') AS since, to_char(until, 'YYYY-MM-DD') AS until
     FROM circle.tenure WHERE held = 'projects/' || $1 ORDER BY id`,
    [project],
  )).rows
const running = async (project: string) =>
  (await tenuresOf(project)).filter((t) => t.until === null).map((t) => `${t.role} ${t.holder}`).sort()

before(async () => {
  await db.connect()
  // Every actor holds every power, in place of core's guard on every power,
  // which reads seats and mandates this test does not make.
  // Every feature is enabled everywhere too, in place of core's guard on
  // enabling, which reads a layout this test does not make.
  await db.query(`DELETE FROM cella.guard WHERE fn IN ('circle_person.empowered(jsonb)'::regprocedure, 'circle.enabling(jsonb)'::regprocedure)`)
  await db.query(`SET cella.clock = '2026-10-24'`)
  await db.query(`SET cella.scope = '${scope}'`)
  // Any device signs for anyone, in place of core person's keyring.
  await db.query(`CREATE FUNCTION public.anyone(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE RETURN NULL`)
  await db.query('DELETE FROM cella.keyring')
  await db.query(`INSERT INTO cella.keyring (fn, owner) VALUES ('public.anyone(text, bytea, text)', 'test')`)
  for (const [address, name] of [[actor, 'Camille Martin'], [hugo, 'Hugo Lefèvre'], [yusuf, 'Yusuf Kaya']]) {
    await db.query(
      `WITH person AS (INSERT INTO person.person (address, name) VALUES ($1, $2) ON CONFLICT DO NOTHING) INSERT INTO membership.member (address, status, since, shares) VALUES ($1, 'active', '2021-03-01', 1)`,
      [address, name],
    )
  }
  await db.query(
    `INSERT INTO project.project (id, title, started, budget, archived) VALUES
       ('ferrand', 'Maison Ferrand, packaging', '2026-09-01', cella.amount(1400000), NULL),
       ('labels', 'Maison Ferrand, labels', '2026-03-01', NULL, '2026-08-31')`,
  )
})

after(async () => {
  await db.end()
})

test('a share is granted under the id it claims, in its project\'s currency on the verdict date, and one beyond the budget refused', async () => {
  const out = await share({ project: 'ferrand', member: hugo, amount: 200000 }, as)
  assert.equal(out.state, 'settled', reason(out))
  const { rows: [held] } = await db.query<{ id: string; currency: string; granted: string; circle: string }>(
    `SELECT s.id::text AS id, s.currency, to_char(s.granted, 'YYYY-MM-DD') AS granted, p.circle FROM membership_project.share s JOIN project.project p ON p.id = s.project WHERE s.project = 'ferrand'`,
  )
  assert.deepEqual(out.state === 'settled' && out.value, { project: 'ferrand', member: hugo, amount: 200000, circle: held.circle, currency: held.currency, share: Number(held.id), granted: '2026-10-24' })
  assert.match(reason(await share({ project: 'ferrand', member: hugo, amount: 1200001 }, as)), /exceeds what is left of ferrand's budget, 1200000 of 1400000 cents/)
  assert.equal(reason(await share({ project: 'p-404', member: hugo, amount: 100 }, as)), 'no project p-404')
})

test('a placing seats a lead and two members as tenures naming the project, in its circle, read back so', async () => {
  const out = await place({ project: 'ferrand', lead: hugo, members: [actor, yusuf] }, as)
  assert.equal(out.state, 'settled', reason(out))
  const { circle } = (await db.query<{ circle: string }>(`SELECT circle FROM project.project WHERE id = 'ferrand'`)).rows[0]
  const held = await tenuresOf('ferrand')
  assert.deepEqual(held.map(({ seat: _, ...t }) => t), [
    { holder: hugo, role: 'project-lead', circle, since: '2026-10-24', until: null },
    { holder: actor, role: 'project-member', circle, since: '2026-10-24', until: null },
    { holder: yusuf, role: 'project-member', circle, since: '2026-10-24', until: null },
  ])
  assert.deepEqual(out.state === 'settled' && out.value.tenures, {
    ended: [],
    seated: held.map((t) => ({ seat: t.seat, circle, member: t.holder, role: t.role, held: 'projects/ferrand' })),
  })
  const { rows } = await db.query<{ member: string }>(`SELECT member FROM circle.seated($1, '2026-10-24') AS s(member) WHERE member = ANY($2)`, [circle, [hugo, actor, yusuf]])
  assert.deepEqual(rows, [], 'being placed seats no one in the project\'s circle')
})

test('a second placing replaces the first whole, ending the tenures it drops and keeping one it names again, and one of none leaves none', async () => {
  const kept = (await tenuresOf('ferrand')).find((t) => t.holder === actor)!
  const again = await place({ project: 'ferrand', lead: actor, members: [actor] }, as)
  assert.equal(again.state, 'settled', reason(again))
  assert.deepEqual(await running('ferrand'), [`project-lead ${actor}`, `project-member ${actor}`])
  assert.equal((await tenuresOf('ferrand')).find((t) => t.seat === kept.seat)?.until, null, 'the member named again keeps the tenure she held')
  assert.deepEqual(
    (await tenuresOf('ferrand')).filter((t) => t.until !== null).map((t) => `${t.role} ${t.holder} ${t.since}–${t.until}`),
    [`project-lead ${hugo} 2026-10-24–2026-10-24`, `project-member ${yusuf} 2026-10-24–2026-10-24`],
    'a tenure seated and ended on one day held its role on no day',
  )
  const emptied = await place({ project: 'ferrand', lead: null, members: [] }, as)
  assert.equal(emptied.state, 'settled', reason(emptied))
  assert.deepEqual(await running('ferrand'), [])
})

test('a placing of a project not there is refused before anything is written, and of one archived by its rules', async () => {
  assert.equal(reason(await place({ project: 'p-404', lead: null, members: [] }, as)), 'no project p-404. Name a project the coop holds.')
  assert.equal(reason(await place({ project: 'labels', lead: null, members: [] }, as)), 'labels was archived on 2026-08-31. Set the members of a live project.')
})

test('a placing naming a person who is no active member is refused, and seats no one', async () => {
  assert.match(reason(await place({ project: 'ferrand', lead: hugo, members: [ines] }, as)), /a project member named is no active member/)
  assert.deepEqual(await running('ferrand'), [])
})

