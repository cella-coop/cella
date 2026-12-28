// Mandates and rights, alone, on a database holding only the app's core:
// a mandate is a policy granted to one grantee, a circle or a role, whose
// values this graft holds sound, copies into `circle.mandate` as it is
// adopted and revokes as it ends, and a right one of its own kind, copied
// into `circle.right`, and a publication of the assembly its parts,
// copied into `circle.publication`, which a person who is no member reads
// by while it stands; its guards refuse a mandate policy adopted without
// its mandate, and an end that leaves it standing. Run by `cella test
// slice circle-policy`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const pays = (cap: string) => `The {role: finance} role holds {power: pay-supplier}, to pay suppliers, up to {limit: ${cap}} a write`
const flaw = async (marked: object) => (await db.query<{ r: string | null }>('SELECT circle_policy.mandate_flaw($1) AS r', [marked])).rows[0].r
const guard = async (fn: string, policy: string) => (await db.query<{ r: string | null }>(`SELECT circle_policy.${fn}($1) AS r`, [{ policy }])).rows[0].r
const adopt = async (kind: string, wording: string, motion: string, n: number, replaces: string | null = null) =>
  (
    await db.query<{ id: string }>(`SELECT policy.adopt('ag', $1, $2, NULL, $3, $4, cella.verdict_date(), NULL, $5) AS id`, [
      kind,
      wording,
      motion,
      n,
      replaces,
    ])
  ).rows[0].id
const mandate = async (policy: string) =>
  (
    await db.query<{ grantee: string; power: string; limit: number; from: string; revoked: string | null }>(
      `SELECT grantee, power, cella.minor("limit")::int AS "limit", to_char("from", 'YYYY-MM-DD') AS "from", to_char(revoked, 'YYYY-MM-DD') AS revoked
       FROM circle.mandate WHERE policy = $1`,
      [policy],
    )
  ).rows[0]

// Each test stages its circles and roles in its own transaction, beside
// the circles test's on the same database, and rolls them back.
const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('operations', 'Operations') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('finance', 'operations', 'Finance'), ('lead', '*', 'Circle lead') ON CONFLICT DO NOTHING`)
}

before(async () => {
  await db.connect()
  await db.query(`SET cella.clock = '2026-11-21'`)
})

after(async () => {
  await db.end()
})

test('a mandate marks one grantee, a role or a circle, a power in lower case and at most one cap, an amount', async () => {
  await staged()
  try {
    assert.equal(await flaw({ role: 'finance', power: 'pay-supplier', limit: '3 000 €' }), null)
    assert.equal(await flaw({ role: 'lead', power: 'approve-expense', budget: '1 000 €', per: 'month' }), null)
    assert.match((await flaw({ power: 'pay-supplier' })) ?? '', /names its grantee/)
    assert.match((await flaw({ role: 'printer', power: 'pay-supplier' })) ?? '', /no role printer/)
    assert.match((await flaw({ role: 'finance', power: 'Pay suppliers' })) ?? '', /power in lower case/)
    assert.match((await flaw({ role: 'finance', power: 'pay-supplier', limit: '3 000 €', budget: '1 000 €', per: 'month' })) ?? '', /not both/)
    assert.match((await flaw({ role: 'finance', power: 'pay-supplier', limit: 'three thousand' })) ?? '', /a limit is an amount/)
    assert.match((await flaw({ role: 'finance', power: 'pay-supplier', limit: '100 KWD' })) ?? '', /a limit is in the coop's base currency, EUR/, 'a cap in another currency is refused, so every cap compares with the writes it caps')
    assert.match((await flaw({ role: 'lead', power: 'approve-expense', budget: '1 000 ISK', per: 'month' })) ?? '', /a budget is in the coop's base currency/)
    assert.equal(await flaw({ role: 'finance', power: 'pay-supplier', limit: '3 000 EUR' }), null)
    assert.match((await flaw({ role: 'finance', power: 'pay-supplier', budget: '1 000 €' })) ?? '', /per month or per year/)
    assert.match((await flaw({ role: 'finance', power: 'pay-supplier', rate: '20 %' })) ?? '', /not rate/)
    assert.equal(await flaw({ role: 'lead', power: 'manage-project', scope: 'own' }), null)
    assert.equal(await flaw({ role: 'lead', power: 'manage-project', scope: 'held' }), null, 'a scope may be the record its holder holds the role for')
    assert.equal(await flaw({ role: 'finance', power: 'pay-supplier', scope: 'operations' }), null)
    assert.match((await flaw({ role: 'lead', power: 'manage-project', scope: 'print' })) ?? '', /scope is a circle, as \{scope: web\}, or its holder's own circle, as \{scope: own\}, or the record they hold the role for, as \{scope: held\}, or its holder's own records, as \{scope: holder\}/)
    assert.equal(await flaw({ members: 'operations', power: 'claim-expense', scope: 'holder' }), null, 'a scope may be its holder\'s own records')
    assert.equal(await flaw({ role: 'finance', power: 'draw-account', scope: 'holder' }), null)
    assert.match((await flaw({ circle: 'operations', power: 'admit-member', scope: 'holder' })) ?? '', /a mandate on a circle as a whole is used by its motions and has no holder of its own/)
    // A collective mandate marks a circle instead: one grantee, whose kind
    // is the one it is marked as.
    assert.equal(await flaw({ circle: 'operations', power: 'admit-member' }), null)
    assert.match((await flaw({ power: 'admit-member' })) ?? '', /names its grantee, a role, as {role: finance}, the members of a circle, as {members: web}, or of every circle, as {members: every}, or a circle, as {circle: ag}/)
    // The members of a circle, or of every circle, are one grantee, each
    // of them holding the mandate alone, never marked beside a role or a
    // circle.
    assert.equal(await flaw({ members: 'operations', power: 'edit-task' }), null)
    assert.equal(await flaw({ members: 'every', power: 'read', scope: 'own' }), null)
    assert.match((await flaw({ members: 'print', power: 'edit-task' })) ?? '', /no circle print whose members a mandate is granted to/)
    assert.match((await flaw({ members: 'operations', role: 'finance', power: 'edit-task' })) ?? '', /the members of a circle, as {members: web}, name no role and no circle beside them/)
    // A role every circle has marked with a circle is that role as it is
    // held there, one grantee; a role of one circle never is.
    assert.equal(await flaw({ role: 'lead', circle: 'operations', power: 'manage-project', scope: 'operations' }), null)
    assert.match((await flaw({ role: 'finance', circle: 'operations', power: 'admit-member' })) ?? '', /one grantee: a role and a circle mark a role every circle has, as held in that circle, and finance is one circle's/)
    assert.match((await flaw({ role: 'lead', circle: 'web', power: 'manage-project' })) ?? '', /no circle web/)
    assert.match((await flaw({ circle: 'web', power: 'admit-member' })) ?? '', /no circle web/)
    assert.match((await flaw({ role: 'operations', power: 'admit-member' })) ?? '', /no role operations/)
    assert.match((await flaw({ circle: 'finance', power: 'admit-member' })) ?? '', /no circle finance/)
    // A person never holds a mandate, and a right is none.
    assert.match((await flaw({ person: 'julien@lanterne.coop', power: 'pay-supplier' })) ?? '', /a person holds no mandate/)
    assert.match((await flaw({ role: 'person', power: 'keep-profile', scope: 'holder' })) ?? '', /person, the grantee no circle holds, holds only what the law gives a person over their own/, 'person is the law\'s grantee, never the coop\'s')
    assert.match((await flaw({ circle: 'person', power: 'keep-profile' })) ?? '', /person, the grantee no circle holds/)
    assert.match((await flaw({ right: 'employee', power: 'claim-expense' })) ?? '', /a right is no mandate/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('adopting a mandate policy copies its values into its mandate, and one replacing it revokes it the day it applies', async () => {
  await staged()
  try {
    const first = await adopt('mandate', pays('3 000 €'), 'm-2026-020', 1)
    assert.match((await guard('grants', first)) ?? '', /m-2026-020\/1 grants no mandate: its values are copied as it is adopted/)
    await db.query('SELECT circle_policy.mandate_from($1)', [first])
    assert.equal(await guard('grants', first), null)
    assert.deepEqual(await mandate(first), { grantee: 'finance', power: 'pay-supplier', limit: 300000, from: '2026-11-21', revoked: null })

    const second = await adopt('mandate', pays('4 000 €'), 'm-2026-020', 2, first)
    await db.query('SELECT circle_policy.mandate_from($1)', [second])
    assert.equal(await guard('grants', second), null)
    assert.equal((await mandate(second)).limit, 400000)
    assert.equal((await mandate(first)).revoked, '2026-11-21')

    // A rule grants no mandate.
    const rule = await adopt('rule', 'Refused clients are named in the internal rules', 'm-2026-020', 3)
    assert.equal(await db.query('SELECT mandate AS m FROM circle_policy.mandate_from($1)', [rule]).then((r) => r.rows[0].m), null)
    assert.equal(await guard('grants', rule), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate policy marking a role every circle has and a circle grants that role as it is held in the circle', async () => {
  await staged()
  try {
    const policy = await adopt('mandate', 'The {role: lead} role of {circle: operations} holds {power: manage-project}, to run its {scope: operations} projects', 'm-2026-022', 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    assert.equal((await mandate(policy)).grantee, 'operations.lead')
    assert.equal(await guard('grants', policy), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('ending a mandate policy revokes its mandate on the day it ends', async () => {
  await staged()
  try {
    const policy = await adopt('mandate', pays('3 000 €'), 'm-2026-020', 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    await db.query(`SELECT policy.end($1, 'm-2026-021', 1)`, [policy])
    assert.match((await guard('revokes', policy)) ?? '', /is not revoked the day it ends/)
    await db.query('SELECT circle_policy.mandate_ended($1)', [policy])
    assert.equal(await guard('revokes', policy), null)
    assert.equal((await mandate(policy)).revoked, '2026-11-21')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a policy whose values grant no mandate is refused as it is copied', async () => {
  await staged()
  try {
    const policy = await adopt('mandate', 'The {role: printer} role holds {power: pay-supplier}', 'm-2026-020', 1)
    await db.query('SAVEPOINT copy')
    await assert.rejects(db.query('SELECT circle_policy.mandate_from($1)', [policy]), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, /no role printer/)
      return true
    })
    await db.query('ROLLBACK TO SAVEPOINT copy')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a collective mandate is on a circle, and the circle holds it itself, not the circle above nor any role', async () => {
  await staged()
  try {
    const holds = async (circle: string, power: string) =>
      (await db.query<{ h: boolean }>(`SELECT circle.holds($1, $2, cella.verdict_date(), $1) AS h`, [circle, power])).rows[0].h
    assert.equal(await holds('operations', 'admit-member'), false)
    const policy = await adopt('mandate', 'The {circle: operations} circle holds {power: admit-member}, to admit members, by motion', 'm-2026-020', 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    assert.equal(await guard('grants', policy), null)
    assert.deepEqual(
      (await db.query(`SELECT m.grantee, g.kind, m.power FROM circle.mandate m JOIN circle.grantee g ON g.id = m.grantee WHERE m.policy = $1`, [policy])).rows,
      [{ grantee: 'operations', kind: 'circle', power: 'admit-member' }],
    )
    assert.equal(await holds('operations', 'admit-member'), true)
    assert.equal(await holds('ag', 'admit-member'), false)
    assert.equal(await holds('operations', 'suspend-member'), false)
    await db.query(`SELECT policy.end($1, 'm-2026-021', 1)`, [policy])
    await db.query('SELECT circle_policy.mandate_ended($1)', [policy])
    assert.equal(await holds('operations', 'admit-member'), false)
    // A grantee is a circle or a role, never a person.
    await db.query('SAVEPOINT holder')
    await assert.rejects(
      db.query(`INSERT INTO circle.mandate (grantee, issuer, power, policy, "from") VALUES ('julien@lanterne.coop', 'ag', 'admit-member', 'm-2026-022/1', '2026-01-01')`),
      /mandate_grantee_fkey/,
    )
    await db.query('ROLLBACK TO SAVEPOINT holder')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate on the members of a circle, or of every circle, is granted to them, a grantee of its own, and no circle holds it as a whole', async () => {
  await staged()
  try {
    const tasks = await adopt('mandate', 'The members of the {members: operations} circle hold {power: edit-task}, to create, assign, file and move tasks', 'm-2026-020', 1)
    const every = await adopt('mandate', 'The members of {members: every} circle hold {power: propose}, to propose a motion of the circle and close it', 'm-2026-020', 2)
    await db.query('SELECT circle_policy.mandate_from($1), circle_policy.mandate_from($2)', [tasks, every])
    assert.equal(await guard('grants', tasks), null)
    assert.deepEqual(
      (await db.query(`SELECT m.grantee, g.kind, g.circle, m.power FROM circle.mandate m JOIN circle.grantee g ON g.id = m.grantee WHERE m.policy IN ($1, $2) ORDER BY m.power`, [tasks, every])).rows,
      [
        { grantee: 'members:operations', kind: 'members', circle: 'operations', power: 'edit-task' },
        { grantee: 'members:*', kind: 'members', circle: null, power: 'propose' },
      ],
    )
    assert.equal((await db.query<{ h: boolean }>(`SELECT circle.holds('operations', 'edit-task', cella.verdict_date(), 'operations') AS h`)).rows[0].h, false)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('every circle, every role and every circle\'s members are a grantee, and a circle and a role never share an id', async () => {
  await staged()
  try {
    assert.deepEqual(
      (await db.query(`SELECT id, kind FROM circle.grantee WHERE id IN ('ag', 'operations', 'finance', 'lead', 'members:operations', 'members:*') ORDER BY kind, id`)).rows,
      [
        { id: 'ag', kind: 'circle' },
        { id: 'operations', kind: 'circle' },
        { id: 'members:*', kind: 'members' },
        { id: 'members:operations', kind: 'members' },
        { id: 'finance', kind: 'role' },
        { id: 'lead', kind: 'role' },
      ],
    )
    await db.query('SAVEPOINT shared')
    await assert.rejects(db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('operations', 'operations', 'Operator')`), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, /operations is a circle already: a circle and a role never share an id/)
      return true
    })
    await db.query('ROLLBACK TO SAVEPOINT shared')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a right is a policy of its own kind, copied into circle.right with no grantee, and ending it revokes it', async () => {
  await staged()
  try {
    const right = async (marked: object) => (await db.query<{ r: string | null }>('SELECT circle_policy.right_flaw($1) AS r', [marked])).rows[0].r
    assert.equal(await right({ right: 'employee', power: 'claim-expense' }), null)
    assert.match((await right({ power: 'claim-expense' })) ?? '', /names who it is given to/)
    assert.match((await right({ right: 'visitor', power: 'keep-profile' })) ?? '', /every person, member or employee, as {right: member}, not visitor/)
    assert.match((await right({ right: 'member', role: 'finance', power: 'draw-account' })) ?? '', /not role/)

    const policy = await adopt('right', 'Every {right: employee} holds {power: log-time}, to log, correct and submit their own time', 'm-2026-020', 1)
    assert.match((await guard('grants', policy)) ?? '', /gives no right: its values are copied as it is adopted/)
    assert.equal(await db.query('SELECT mandate AS m FROM circle_policy.mandate_from($1)', [policy]).then((r) => r.rows[0].m), null, 'a right is no mandate')
    assert.equal(await guard('grants', policy), null)
    assert.deepEqual(
      (await db.query(`SELECT "right", power, to_char(revoked, 'YYYY-MM-DD') AS revoked FROM circle.right WHERE policy = $1`, [policy])).rows,
      [{ right: 'employee', power: 'log-time', revoked: null }],
    )
    assert.equal((await db.query('SELECT count(*)::int AS n FROM circle.mandate WHERE policy = $1', [policy])).rows[0].n, 0)

    await db.query(`SELECT policy.end($1, 'm-2026-021', 1)`, [policy])
    assert.match((await guard('revokes', policy)) ?? '', /right \d+ of m-2026-020\/1 is not revoked the day it ends/)
    await db.query('SELECT circle_policy.mandate_ended($1)', [policy])
    assert.equal(await guard('revokes', policy), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

const books = (contributors: string, largest = '50 %', two = '80 %') =>
  `Open books shares a total of members' own figures with every member where at least {disclosure_contributors: ${contributors} | more is stricter} people put into it, none of them more than {disclosure_largest: ${largest} | less is stricter} of it and no two more than {disclosure_two: ${two} | less is stricter}`
const payroll = (contributors: string, largest = '50 %', two = '80 %') =>
  `A month's payroll is shared where at least {disclosure_payslip__months_contributors: ${contributors} | more is stricter} people put into it, none of them more than {disclosure_payslip__months_largest: ${largest} | less is stricter} of it and no two more than {disclosure_payslip__months_two: ${two} | less is stricter}`
const marks = (wording: string) =>
  db
    .query<{ m: object }>(
      `SELECT jsonb_object_agg(p.name, jsonb_build_object('literal', p.literal, 'stricter', p.stricter)) AS m FROM policy.marks($1) p`,
      [wording],
    )
    .then((r) => r.rows[0].m)
const unsound = async (wording: string, issuer = 'ag') =>
  (await db.query<{ r: string | null }>('SELECT circle_policy.disclosure_flaw($1, $2) AS r', [await marks(wording), issuer])).rows[0].r

test('open books\' disclosure rule is the assembly\'s, marks its three values soundly, and is copied as it is adopted and revoked as it is replaced', async () => {
  await staged()
  try {
    assert.equal(await unsound(books('5')), null)
    assert.equal(await unsound('Refused clients are named in the internal rules'), null, 'a rule marking none is no disclosure rule')
    assert.match((await unsound(books('5'), 'web')) ?? '', /only a motion of the assembly adopts it/)
    assert.match((await unsound(books('0'))) ?? '', /disclosure_contributors is the fewest people a total may count, a whole number from 1 to 200, as 5, not 0/)
    assert.equal(await unsound(books('1', '100 %', '100 %')), null, 'a rule may remove the floor')
    assert.match((await unsound(books('5', '10 %'))) ?? '', /disclosure_largest is the most of a total one person may put in, a share from 20 % to 100 %/)
    assert.match((await unsound(books('5', '60 %', '50 %'))) ?? '', /two people put in at least what one does: disclosure_two, 50 %, is no less than disclosure_largest, 60 %/)
    assert.match((await unsound(books('5').replace('| more is stricter', '| less is stricter'))) ?? '', /more people is stricter/)
    assert.match((await unsound('At least {disclosure_contributors: 5 | more is stricter} people')) ?? '', /marks all three/)
    assert.match((await unsound(`${books('5')}, as {disclosure_noise: 2}`)) ?? '', /and nothing else, not disclosure_noise/)
    assert.equal(await unsound(payroll('8')), null, 'a rule may name one view\'s values alone')
    assert.equal(await unsound(`${books('5')}; ${payroll('8')}`), null, 'or both')
    assert.match((await unsound(payroll('8').replace(/, none of them.*$/, ''))) ?? '', /marks all three of disclosure_payslip__months_contributors, disclosure_payslip__months_largest and disclosure_payslip__months_two/)
    assert.match((await unsound(payroll('8', '10 %'))) ?? '', /disclosure_payslip__months_largest is the most of a total one person may put in, a share from 20 % to 100 %, as 50 %, not 10 %/)

    const first = await adopt('rule', books('5'), 'm-2026-020', 1)
    assert.match((await guard('grants', first)) ?? '', /sets no disclosure values open books reads/)
    await db.query('SELECT circle_policy.mandate_from($1)', [first])
    assert.equal(await guard('grants', first), null)
    const disclosed = async () =>
      (await db.query('SELECT policy, contributors, largest::int AS largest, two::int AS two FROM circle.disclosed(cella.verdict_date())')).rows
    assert.deepEqual(await disclosed(), [{ policy: first, contributors: 5, largest: 50, two: 80 }])

    const second = await adopt('rule', books('7', '40 %', '60 %'), 'm-2026-020', 2, first)
    await db.query('SELECT circle_policy.mandate_from($1)', [second])
    assert.equal(await guard('grants', second), null)
    assert.deepEqual(await disclosed(), [{ policy: second, contributors: 7, largest: 40, two: 60 }])

    await db.query(`SELECT policy.end($1, 'm-2026-021', 1)`, [second])
    assert.match((await guard('revokes', second)) ?? '', /the disclosure values of .* are not revoked the day it ends/)
    await db.query('SELECT circle_policy.mandate_ended($1)', [second])
    assert.equal(await guard('revokes', second), null)
    assert.deepEqual(await disclosed(), [], 'with no rule standing, open books shares nothing')
    const views = async () => (await db.query('SELECT view, contributors, largest::int AS largest, two::int AS two FROM circle.disclosed_views(cella.verdict_date())')).rows
    assert.deepEqual(await views(), [], 'nor for any view')
    const third = await adopt('rule', payroll('8'), 'm-2026-022', 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [third])
    assert.equal(await guard('grants', third), null)
    assert.deepEqual(await disclosed(), [{ policy: third, contributors: null, largest: null, two: null }], 'a rule naming one view alone sets no values for every view')
    assert.deepEqual(await views(), [{ view: 'payslip.months', contributors: 8, largest: 50, two: 80 }])
    await db.query(`SELECT policy.end($1, 'm-2026-023', 1)`, [third])
    await db.query('SELECT circle_policy.mandate_ended($1)', [third])
    assert.deepEqual(await views(), [], 'and they end with it')
  } finally {
    await db.query('ROLLBACK')
  }
})

const publishes = (parts: string) => `The coop publishes its {publish: ${parts}} to every person signed in to the scope, member or not`
const unpublished = async (wording: string, issuer = 'ag') =>
  (await db.query<{ r: string | null }>('SELECT circle.publication_flaw($1, $2) AS r', [await marks(wording), issuer])).rows[0].r

test('a publication is the assembly\'s, names the parts it publishes, and a person signed in who is no member reads exactly those while it stands', async () => {
  await staged()
  try {
    assert.equal(await unpublished(publishes('circles and roles')), null)
    assert.equal(await unpublished(publishes('circles, roles, mandates, seats and register')), null)
    assert.equal(await unpublished('Refused clients are named in the internal rules'), null, 'a rule marking no publish is no publication')
    assert.match((await unpublished(publishes('circles'), 'operations')) ?? '', /only a motion of the assembly adopts it/)
    assert.match((await unpublished(publishes('circles and pay'))) ?? '', /any of circles, roles, mandates, seats and register, as \{publish: circles and roles\}, not pay/)
    assert.match((await unpublished(`${publishes('circles')}, as {publish_noise: 2}`)) ?? '', /marks publish and nothing else, not publish_noise/)

    // Who is signed in, sits nowhere and holds no role reads none of the
    // structure, as the app's role reads it.
    const candidate = 'candidate@denial.example'
    await db.query(`INSERT INTO circle.tenure (holder, role, circle) VALUES ('chloe@lanterne.example', 'finance', 'operations')`)
    const reads = async (actor: string | null = candidate) => {
      await db.query('SAVEPOINT reading')
      try {
        await db.query('SET LOCAL ROLE cella_app')
        await db.query(`SELECT set_config('cella.actor', $1, true)`, [actor ?? ''])
        const n = async (sql: string) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`)).rows[0].n
        return {
          circles: await n('circle.circle'),
          roles: await n('circle.role'),
          grantees: await n('circle.grantee'),
          tenures: await n('circle.tenure'),
          policies: await n('policy.policy'),
        }
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT reading')
      }
    }
    const nothing = { circles: 0, roles: 0, grantees: 0, tenures: 0, policies: 0 }
    assert.deepEqual(await reads(), nothing)

    const ruled = await adopt('rule', publishes('circles and roles'), 'm-2026-030', 1)
    assert.match((await guard('grants', ruled)) ?? '', /publishes nothing the structure's policies read/)
    await db.query('SELECT circle_policy.mandate_from($1)', [ruled])
    assert.equal(await guard('grants', ruled), null)
    const whole = (await db.query<{ circles: number; roles: number; grantees: number }>(
      `SELECT (SELECT count(*) FROM circle.circle)::int AS circles, (SELECT count(*) FROM circle.role)::int AS roles,
              (SELECT count(*) FROM circle.grantee)::int AS grantees`,
    )).rows[0]
    assert.deepEqual(await reads(), { ...whole, tenures: 0, policies: 0 }, 'every circle and role and their grantees, and no seat and no policy')
    assert.deepEqual(await reads(null), nothing, 'no one signed in reads nothing published')

    await db.query(`SELECT policy.end($1, 'm-2026-031', 1)`, [ruled])
    assert.match((await guard('revokes', ruled)) ?? '', /the publication of .* is not revoked the day it ends/)
    await db.query('SELECT circle_policy.mandate_ended($1)', [ruled])
    assert.equal(await guard('revokes', ruled), null)
    assert.deepEqual(await reads(), nothing, 'ended, it publishes nothing')
  } finally {
    await db.query('ROLLBACK')
  }
})

// What adopting a rule refuses, as the write that adopts it would, or
// null where it is copied.
const refused = async (policy: string) => {
  await db.query('SAVEPOINT adopting')
  try {
    await db.query('SELECT circle_policy.mandate_from($1)', [policy])
    await db.query('RELEASE SAVEPOINT adopting')
    return null
  } catch (e) {
    await db.query('ROLLBACK TO SAVEPOINT adopting')
    return (e as Error).message
  }
}

test('one publication and one disclosure rule stand at a time, so ending one revives no earlier one', async () => {
  await staged()
  try {
    const published = async () => {
      await db.query('SAVEPOINT reading')
      try {
        await db.query('SET LOCAL ROLE cella_app')
        await db.query(`SELECT set_config('cella.actor', 'candidate@denial.example', true)`)
        return (await db.query<{ parts: string[] }>(
          `SELECT ARRAY(SELECT p FROM unnest(ARRAY['circles', 'roles', 'mandates', 'seats', 'register']) p WHERE circle.published(p)) AS parts`,
        )).rows[0].parts
      } finally {
        await db.query('ROLLBACK TO SAVEPOINT reading')
      }
    }
    const first = await adopt('rule', publishes('circles'), 'm-2026-040', 1)
    assert.equal(await refused(first), null)
    const beside = await adopt('rule', publishes('circles and roles'), 'm-2026-041', 1)
    assert.match(
      (await refused(beside)) ?? '',
      new RegExp(`^${first} publishes parts of the structure from \\d{4}-\\d{2}-\\d{2}: one publication stands at a time, so one on days that meet its replaces ${first}$`),
    )
    await db.query(`SELECT policy.end($1, 'm-2026-042', 1)`, [beside])
    const next = await adopt('rule', publishes('circles and roles'), 'm-2026-043', 1, first)
    assert.equal(await refused(next), null, 'a publication replacing the one in force stands')
    assert.deepEqual(await published(), ['circles', 'roles'])
    await db.query(`SELECT policy.end($1, 'm-2026-044', 1)`, [next])
    await db.query('SELECT circle_policy.mandate_ended($1)', [next])
    assert.deepEqual(await published(), [], 'ending the later publication publishes nothing the earlier did')

    const disclosed = async () => (await db.query('SELECT policy FROM circle.disclosed(cella.verdict_date())')).rows
    const rule = await adopt('rule', books('5', '50 %', '80 %'), 'm-2026-045', 1)
    assert.equal(await refused(rule), null)
    const other = await adopt('rule', books('7', '40 %', '60 %'), 'm-2026-046', 1)
    assert.match((await refused(other)) ?? '', new RegExp(`^${rule} sets open books' disclosure values from .*: one disclosure rule stands at a time, so one on days that meet its replaces ${rule}$`))
    await db.query(`SELECT policy.end($1, 'm-2026-047', 1)`, [other])
    const stricter = await adopt('rule', books('7', '40 %', '60 %'), 'm-2026-048', 1, rule)
    assert.equal(await refused(stricter), null)
    await db.query(`SELECT policy.end($1, 'm-2026-049', 1)`, [stricter])
    await db.query('SELECT circle_policy.mandate_ended($1)', [stricter])
    assert.deepEqual(await disclosed(), [], 'ending the later rule leaves none standing')
  } finally {
    await db.query('ROLLBACK')
  }
})

const keeps = (commands: string) => `Only a person, never an agent, makes a payment: {human_only: ${commands}}`
const unkept = async (wording: string, issuer = 'ag') =>
  (await db.query<{ r: string | null }>('SELECT circle_policy.human_only_flaw((SELECT jsonb_object_agg(m.name, m.literal) FROM policy.marks($1) m), $2) AS r', [wording, issuer])).rows[0].r

test('a human-only rule is the assembly\'s, names commands by their ids, and is copied as it is adopted and revoked as it ends', async () => {
  await staged()
  try {
    assert.equal(await unkept(keeps('bill:bill:pay, payslip:run:pay')), null)
    assert.equal(await unkept(keeps('ledger:line:close')), null, 'a command of a feat not installed is no flaw')
    assert.equal(await unkept('Refused clients are named in the internal rules'), null, 'a rule marking none is no human-only rule')
    assert.match((await unkept(keeps('bill:bill:pay'), 'operations')) ?? '', /operations is not its assembly: the assembly adopts a human-only rule/)
    assert.match((await unkept(keeps('pay'))) ?? '', /pay is no command: a human-only rule names each by its id, as motion:motion:vote/)
    assert.match((await unkept(keeps(' , '))) ?? '', /names the commands only a person makes/)
    assert.match((await unkept(`${keeps('bill:bill:pay')} from {day: 2026-01-01}`)) ?? '', /marks the commands only a person makes, not day/)

    const commands = async () =>
      (await db.query(`SELECT policy, command, to_char(revoked, 'YYYY-MM-DD') AS revoked FROM circle.human_only ORDER BY id`)).rows
    const first = await adopt('rule', keeps('payslip:run:pay, bill:bill:pay, bill:bill:pay'), 'm-2026-022', 1)
    assert.match((await guard('grants', first)) ?? '', /does not make human-only the commands it marks: its commands are copied as it is adopted/)
    await db.query('SELECT circle_policy.mandate_from($1)', [first])
    assert.equal(await guard('grants', first), null)
    assert.deepEqual(await commands(), [
      { policy: first, command: 'bill:bill:pay', revoked: null },
      { policy: first, command: 'payslip:run:pay', revoked: null },
    ], 'each once, in the order of their ids')
    const by = async (command: string) =>
      (await db.query<{ p: string | null }>('SELECT circle.human_only_by($1, cella.verdict_date()) AS p', [command])).rows[0].p
    assert.equal(await by('bill:bill:pay'), first)
    assert.equal(await by('expense:expense:approve'), null)

    await db.query(`SELECT policy.end($1, 'm-2026-023', 1)`, [first])
    assert.match((await guard('revokes', first)) ?? '', /the human-only commands of .* are not revoked the day it ends/)
    await db.query('SELECT circle_policy.mandate_ended($1)', [first])
    assert.equal(await guard('revokes', first), null)
    assert.deepEqual((await commands()).map((c) => c.revoked), ['2026-11-21', '2026-11-21'])
    assert.equal(await by('bill:bill:pay'), null, 'ended, it keeps nothing from an agent')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a human-only rule replacing another makes its own commands human-only and revokes the other\'s the day it applies, as its guard holds', async () => {
  await staged()
  try {
    const first = await adopt('rule', keeps('bill:bill:pay'), 'm-2026-024', 1)
    await db.query('SELECT circle_policy.mandate_from($1)', [first])
    const second = await adopt('rule', keeps('payslip:run:pay'), 'm-2026-025', 1, first)
    assert.match((await guard('grants', second)) ?? '', /does not make human-only the commands it marks/)
    await db.query('SELECT circle_policy.mandate_from($1)', [second])
    assert.equal(await guard('grants', second), null)
    const kept = async () =>
      (await db.query(`SELECT policy, command, to_char(revoked, 'YYYY-MM-DD') AS revoked FROM circle.human_only WHERE policy IN ($1, $2) ORDER BY id`, [first, second])).rows
    assert.deepEqual(await kept(), [
      { policy: first, command: 'bill:bill:pay', revoked: '2026-11-21' },
      { policy: second, command: 'payslip:run:pay', revoked: null },
    ])
  } finally {
    await db.query('ROLLBACK')
  }
})
