// `person`, the grantee no circle holds, and the holder scope, alone, on
// a database holding only the app's core: a mandate granted to `person`
// is held by every person core's person knows, never an agent, with no
// seat and in no circle; a mandate scoped `holder` covers a record whose
// person, as its op registers it (`circle.lets_own`), is the actor using
// it, in any circle, and nothing else: no read, no one else's record, no
// record of no one's, as `may` is asked for an op registering none,
// which an op registering neither its person nor its record as its
// actor's own is (`circle_person.whose`), while one registered so is
// the actor's (`circle.lets_actor_own`);
// and a mandate granted to `person` reaches only the actor's own record
// where the op registers whose it is.
// Generated actors are and are not the record's person. Run by `cella
// test slice circle-person`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()
const ana = 'ana@example.org'
const bo = 'bo@example.org'
const bot = 'bot@example.org'
const day = '2026-06-01'
const op = 'holder-test:claim:file'

const may = async (who: string, power: string, about: string | null, whose: string | null = null) =>
  (await db.query<{ may: boolean }>('SELECT circle_person.may($1, $2, NULL, $3, $4, $5) AS may', [who, power, about, day, whose])).rows[0].may
const whyNot = async (who: string, power: string, about: string, whose: string | null) =>
  (await db.query<{ r: string | null }>('SELECT circle_person.why_not($1, $2, NULL, $3, $4, $5) AS r', [who, power, about, day, whose])).rows[0].r
const covered = async (who: string, power: string) =>
  (await db.query<{ c: string[] }>('SELECT circle_person.covered($1, $2, $3) AS c', [who, power, day])).rows[0].c
const grant = (grantee: string, power: string, scope: string | null, policy: string) =>
  db.query(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, scope, "from") VALUES ($1, 'ag', $2, $3, $4, '2026-01-01')`,
    [grantee, power, policy, scope],
  )

// Ana and Bo are people the org knows, Ana a member of Web; the bot is
// an agent. A scratch schema registers whose a claim is, its payload's
// `member`. Each test stages them in its own transaction and rolls them
// back.
const staged = async () => {
  await db.query('BEGIN')
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true) ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO circle.circle (id, name) VALUES ('web', 'Web'), ('brand', 'Brand') ON CONFLICT DO NOTHING`)
  await db.query(`INSERT INTO person.person (address, name) VALUES ($1, 'Ana'), ($2, 'Bo') ON CONFLICT DO NOTHING`, [ana, bo])
  await db.query(`INSERT INTO person.person (address, name, kind) VALUES ($1, 'Bot', 'agent') ON CONFLICT DO NOTHING`, [bot])
  await db.query(`INSERT INTO circle.member (circle, person, since) VALUES ('web', $1, '2026-01-01')`, [ana])
  await db.query('CREATE SCHEMA holder_test')
  await db.query(`CREATE FUNCTION holder_test.whose(payload jsonb) RETURNS text LANGUAGE sql IMMUTABLE RETURN payload ->> 'member'`)
  await db.query(`SELECT circle.lets_own($1, 'holder_test.whose(jsonb)', 'holder-test')`, [op])
}

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('a mandate granted to person is held by every person the org knows, in no circle, and by no agent', async () => {
  await staged()
  try {
    await grant('person', 'keep-profile', null, 'm-person')
    const held = async (who: string) =>
      (await db.query(`SELECT h.circle, h.within, h.record FROM circle_person.holds($1, $2) h JOIN circle.mandate m ON m.id = h.mandate WHERE m.policy = 'm-person'`, [who, day])).rows
    assert.deepEqual(await held(ana), [{ circle: null, within: null, record: null }], 'Ana holds it, with no seat')
    assert.deepEqual(await held(bo), [{ circle: null, within: null, record: null }], 'Bo, in no circle, holds it too')
    assert.deepEqual(await held(bot), [], 'an agent holds none of what the law gives a person')
    assert.deepEqual(await held('nobody@example.org'), [], 'nor does an address the org does not know')
    await db.query(`UPDATE circle.mandate SET revoked = '2026-05-01' WHERE policy = 'm-person'`)
    assert.deepEqual(await held(ana), [], 'a revoked one is held by no one from its day')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a holder-scoped mandate covers the actor\'s own record in any circle, and no one else\'s', async () => {
  await staged()
  try {
    await grant(`members:web`, 'claim-expense', 'holder', 'm-claim')
    await grant('person', 'erase-own-data', 'holder', 'm-erase')
    for (const about of ['web', 'brand', 'ag']) {
      assert.equal(await may(ana, 'claim-expense', about, ana), true, `Ana's own claim of ${about} is hers to make`)
      assert.equal(await may(ana, 'claim-expense', about, bo), false, `Bo's claim of ${about} is not`)
    }
    assert.equal(await may(ana, 'claim-expense', 'web', null), false, 'a record that is no one\'s, or an op registering none, it covers not')
    assert.equal(await may(ana, 'claim-expense', null), false, 'nor a read, which names no person')
    assert.deepEqual(await covered(ana, 'claim-expense'), [], 'so it opens no circle\'s rows')
    assert.equal(await may(bo, 'claim-expense', 'web', bo), false, 'Bo, no member of Web, holds none of its members\' mandates')
    assert.equal(await may(bo, 'erase-own-data', 'brand', bo), true, 'but holds person\'s, over his own')
    assert.equal(await may(bo, 'erase-own-data', 'brand', ana), false, 'and over no one else\'s')
    assert.equal(await may(bot, 'erase-own-data', 'brand', bot), false, 'an agent holds none of person\'s, even over itself')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('refused, why_not says it is the holder\'s own alone and names no one', async () => {
  await staged()
  try {
    await grant(`members:web`, 'claim-expense', 'holder', 'm-claim')
    await grant('person', 'erase-own-data', 'holder', 'm-erase')
    const id = (await db.query<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE policy = 'm-claim'`)).rows[0].id
    const why = (await whyNot(ana, 'claim-expense', 'web', bo)) ?? ''
    assert.equal(
      why,
      `the actor holds claim-expense by no mandate covering web's records: mandate ${id} grants it to the members in web over its holder's own records alone, and the write concerns another person's; a motion of ag granting it over web's records would allow it`,
    )
    assert.doesNotMatch(why, /bo@|ana@/, 'it names neither person')
    assert.match((await whyNot(ana, 'claim-expense', 'web', null)) ?? '', /and the write concerns a record that is no one's/)
    assert.match((await whyNot(bo, 'erase-own-data', 'web', ana)) ?? '', /grants it to every person over its holder's own records alone, and the write concerns another person's/)
    assert.equal(await whyNot(ana, 'claim-expense', 'web', ana), null, 'her own, it allows')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a support mandate\'s clamp bounds a holder-scoped mandate as any', async () => {
  await staged()
  try {
    const reaches = async (within: string | null, about: string, whose: string | null) =>
      (await db.query<{ r: boolean }>(`SELECT circle_person.reaches('holder', NULL, $1, $2, $3, $4) AS r`, [within, about, ana, whose])).rows[0].r
    assert.equal(await reaches(null, 'brand', ana), true)
    assert.equal(await reaches('web', 'web', ana), true)
    assert.equal(await reaches('web', 'brand', ana), false, 'clamped to Web, it reaches no record of Brand')
    assert.equal(await reaches(null, 'brand', null), false)
    const old = (await db.query<{ r: boolean }>(`SELECT circle_person.reaches('holder', 'web', NULL, NULL) AS r`)).rows[0].r
    assert.equal(old, false, 'asked as before, with no holder and no person, it reaches nothing')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the preview reads whose the record is from the payload, as the guard does', async () => {
  await staged()
  try {
    await grant(`members:web`, 'claim-expense', 'holder', 'm-claim')
    await db.query(`INSERT INTO cella.power (op, power, amount, owner) VALUES ($1, 'claim-expense', NULL, 'holder-test')`, [op])
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [ana])
    const judged = async (payload: object | null) =>
      (await db.query<{ j: string | null }>('SELECT circle_person.judged($1, $2, $3) AS j', [op, 'web', payload])).rows[0].j
    assert.equal(await judged({ member: ana, circle: 'web' }), null, 'her own claim, allowed')
    assert.match((await judged({ member: bo, circle: 'web' })) ?? '', /over its holder's own records alone, and the write concerns another person's/)
    assert.equal(await judged(null), null, 'with no payload, as a page asks, the reader\'s own, the notary judging whose it is once the payload names it')
    assert.equal(
      (await db.query<{ w: string | null }>('SELECT circle.whose($1, $2) AS w', ['holder-test:claim:other', { member: ana }])).rows[0].w,
      null,
      'an op registering none concerns no one\'s record',
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate granted to person, scoped holder, reaches only the actor\'s own record where the op registers whose it is, refused naming no one', async () => {
  await staged()
  try {
    await grant('person', 'claim-expense', 'holder', 'm-claim-person')
    const id = (await db.query<{ id: string }>(`SELECT id::text FROM circle.mandate WHERE policy = 'm-claim-person'`)).rows[0].id
    assert.equal(await may(bo, 'claim-expense', 'web', bo), true, 'Bo\'s mandate covers his own record')
    assert.equal(await may(bo, 'claim-expense', 'web', ana), false, 'and not Ana\'s')
    assert.equal(await may(bo, 'claim-expense', 'web', null), false, 'nor a record that is no one\'s')
    assert.equal(await whyNot(bo, 'claim-expense', 'web', bo), null)
    const why = (await whyNot(bo, 'claim-expense', 'web', ana)) ?? ''
    assert.equal(
      why,
      `the actor holds claim-expense by no mandate covering web's records: mandate ${id} grants it to every person over its holder's own records alone, and the write concerns another person's; a motion of ag granting it over web's records would allow it`,
    )
    assert.doesNotMatch(why, /bo@|ana@/, 'it names neither person')
    assert.equal(
      (await db.query<{ u: boolean }>('SELECT circle_person.uncapped($1, $2, $3, $4, $5) AS u', [bo, 'claim-expense', 'web', day, ana])).rows[0].u,
      false,
      'nor does it lift a limit over another\'s record',
    )
    await db.query(`INSERT INTO cella.power (op, power, amount, owner) VALUES ($1, 'claim-expense', NULL, 'holder-test')`, [op])
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [bo])
    const judged = async (payload: object | null) =>
      (await db.query<{ j: string | null }>('SELECT circle_person.judged($1, $2, $3) AS j', [op, 'web', payload])).rows[0].j
    assert.equal(await judged({ member: bo, circle: 'web' }), null, 'his own claim, the preview allows')
    assert.match((await judged({ member: ana, circle: 'web' })) ?? '', /grants it to every person over its holder's own records alone, and the write concerns another person's/)
    assert.equal(await judged(null), null, 'with no payload, as a page asks, the reader\'s own, the notary judging whose it is once the payload names it')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('an op registering no person is the actor\'s own only where its slice registers it so, and reached by no holder-scoped mandate otherwise', async () => {
  await staged()
  try {
    const bare = 'holder-test:claim:edit'
    const whose = async (o: string) =>
      (await db.query<{ w: string | null }>('SELECT circle_person.whose($1, $2, $3) AS w', [ana, o, { claim: 'c-1' }])).rows[0].w
    assert.equal(await whose(op), null, 'an op registering its person reads it from the payload, here naming none')
    assert.equal(await whose(bare), null, 'an op registering neither concerns no one\'s record, so a holder-scoped mandate reaches none of it')
    await grant(`members:web`, 'claim-expense', 'holder', 'm-claim')
    await db.query(`INSERT INTO cella.power (op, power, amount, owner) VALUES ($1, 'claim-expense', NULL, 'holder-test')`, [bare])
    await db.query(`SELECT set_config('cella.actor', $1, true)`, [ana])
    const judged = async (payload: object | null) =>
      (await db.query<{ j: string | null }>('SELECT circle_person.judged($1, $2, $3) AS j', [bare, 'web', payload])).rows[0].j
    assert.match((await judged({ claim: 'c-1', circle: 'web' })) ?? '', /over its holder's own records alone, and the write concerns a record that is no one's/)
    assert.match((await judged(null)) ?? '', /over its holder's own records alone/, 'nor does the preview offer it')
    await db.query(`SELECT circle.lets_actor_own($1, 'holder-test')`, [bare])
    assert.equal(await whose(bare), ana, 'registered as its actor\'s own, the actor, its feat\'s guard holding the rest')
    assert.equal(await judged({ claim: 'c-1', circle: 'web' }), null)
    await db.query('SAVEPOINT s')
    await assert.rejects(db.query(`SELECT circle.lets_actor_own($1, 'other')`, [op]), /other registers whose record holder-test:claim:file concerns, which holder-test registered; an op registers it once/)
    await db.query('ROLLBACK TO SAVEPOINT s')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('lets_own takes an IMMUTABLE sql function of the payload, once an op', async () => {
  await staged()
  try {
    const refused = async (sql: string, why: RegExp) => {
      await db.query('SAVEPOINT s')
      await assert.rejects(db.query(sql), why)
      await db.query('ROLLBACK TO SAVEPOINT s')
    }
    await refused(
      `SELECT circle.lets_own('holder-test:claim:file', 'holder_test.whose(jsonb)', 'other')`,
      /other registers whose record holder-test:claim:file concerns, which holder-test registered; an op registers it once/,
    )
    await db.query(`CREATE FUNCTION holder_test.stable(payload jsonb) RETURNS text LANGUAGE sql STABLE RETURN payload ->> 'member'`)
    await refused(`SELECT circle.lets_own('holder-test:claim:a', 'holder_test.stable(jsonb)', 'holder-test')`, /which is no IMMUTABLE function \(payload jsonb\) RETURNS text/)
    await db.query(`CREATE FUNCTION holder_test.plain(payload jsonb) RETURNS text LANGUAGE plpgsql IMMUTABLE AS $$ BEGIN RETURN payload ->> 'member'; END $$`)
    await refused(`SELECT circle.lets_own('holder-test:claim:b', 'holder_test.plain(jsonb)', 'holder-test')`, /which is no LANGUAGE sql function with a BEGIN ATOMIC body/)
    await refused(`INSERT INTO circle.role (id, circle, name) VALUES ('person', 'ag', 'Person')`, /person is a person already/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a holder-scoped mandate is no wider than one on the whole org or another holder-scoped one, and under one only holder is', async () => {
  await staged()
  try {
    await grant('web', 'claim-expense', null, 'm-whole')
    await grant('brand', 'claim-expense', 'holder', 'm-holder')
    await grant('ag', 'claim-expense', 'web', 'm-web')
    const id = async (policy: string) => (await db.query<{ id: string }>('SELECT id::text FROM circle.mandate WHERE policy = $1', [policy])).rows[0].id
    const wider = async (scope: string | null, parent: string) =>
      (await db.query<{ w: string | null }>(
        `SELECT circle.wider('claim-expense', 'members:web', NULL, NULL, NULL, $1, '2026-02-01', NULL, $2) AS w`,
        [scope, await id(parent)],
      )).rows[0].w
    assert.equal(await wider('holder', 'm-whole'), null, 'under the whole org')
    assert.equal(await wider('holder', 'm-holder'), null, 'under another holder-scoped one')
    assert.equal(await wider('holder', 'm-web'), 'it covers its holder\'s own records, wider than its parent, which covers web alone', 'its own records may be of any circle')
    assert.equal(await wider('web', 'm-holder'), 'it covers web, wider than its parent, which covers its holder\'s own records alone')
    assert.equal(await wider(null, 'm-holder'), 'it covers the whole org, wider than its parent, which covers its holder\'s own records alone')
  } finally {
    await db.query('ROLLBACK')
  }
})
