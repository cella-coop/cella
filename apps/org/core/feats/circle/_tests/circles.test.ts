// The circles and the mandates' provenance, alone, on a database holding
// only the app's core and this feat: circles never nest and one only is
// the assembly, and a mandate keeps its grant and is a root the assembly
// issued or issued under a parent its issuer holds, narrower than it in
// cap, scope and term, and revoking one revokes every mandate issued
// under it; a role's holder cap counts its holders on each day, and
// two tenures of it written at once are judged one after the other; and a
// coop's layout read from a listing, judged, its groups keeping their
// ids, and a circle's rows of it, each folding as its entry says; and
// a circle reads a setting as its own rule set it, else the assembly's,
// else its default; and the first slice to register a setting owns it,
// two sessions registering one at once the later refused in words; and
// the first slice to register a role template owns it, as a setting, a
// tenure of it held for a record and capped for that record alone.
// Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

const refused = async (sql: string, says: RegExp) => {
  await db.query('BEGIN')
  try {
    await assert.rejects(db.query(sql), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
  } finally {
    await db.query('ROLLBACK')
  }
}

before(async () => {
  await db.connect()
  await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
  for (const id of ['coordination', 'brand', 'marketing']) {
    await db.query('INSERT INTO circle.circle (id, name) VALUES ($1, $1)', [id])
  }
})

after(async () => {
  await db.end()
})

test('circles never nest, and one circle only is the assembly', async () => {
  assert.equal((await db.query<{ a: string }>('SELECT circle.assembly() AS a')).rows[0].a, 'ag')
  await assert.rejects(db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('rival', 'A second assembly', true)`), /one_assembly/)
  const columns = await db.query<{ c: string }>(
    `SELECT column_name AS c FROM information_schema.columns WHERE table_schema = 'circle' AND table_name = 'circle' ORDER BY ordinal_position`,
  )
  assert.deepEqual(columns.rows.map((r) => r.c), ['id', 'name', 'assembly', 'purpose', 'procedure', 'icon'])
  // A circle changes by motion, unguarded, save its icon: a holder of
  // `arrange-features` sets it at once, judged by its power alone.
  // The layout and a circle's rows, by motion, are judged as sound and as
  // the entry says, as a holder's own are; the root, founded once, on an
  // empty log.
  // circle-person's human-only guard is on every command alike, which its
  // own test holds.
  const guards = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text FROM cella.guard WHERE op LIKE 'circle:circle:%' AND fn <> 'circle_person.human(jsonb)'::regprocedure ORDER BY op, fn`)
  assert.deepEqual(guards.rows, [
    { op: 'circle:circle:arrange', fn: 'circle.arranged(jsonb)' },
    { op: 'circle:circle:enable', fn: 'circle.enabled_as(jsonb)' },
    { op: 'circle:circle:found', fn: 'circle.roots(jsonb)' },
    { op: 'circle:circle:hide-item', fn: 'circle.hid(jsonb)' },
    { op: 'circle:circle:icon', fn: 'circle_person.empowered(jsonb)' },
    { op: 'circle:circle:install', fn: 'circle.installs(jsonb)' },
    { op: 'circle:circle:retire', fn: 'circle.retires(jsonb)' },
    { op: 'circle:circle:show', fn: 'circle.showed(jsonb)' },
  ])
})

test('a mandate keeps its grant, and a revoked one stays revoked, from its day or an earlier one', async () => {
  await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('lead', '*', 'Circle lead')`)
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", revoked) VALUES ('lead', 'ag', 'approve-time', 'm-2026-001/1', '2026-01-01', '2026-10-01') RETURNING id`,
  )
  await refused(`UPDATE circle.mandate SET revoked = NULL WHERE id = ${rows[0].id}`, /keeps its grant, and stays revoked/)
  await refused(`UPDATE circle.mandate SET revoked = '2026-11-01' WHERE id = ${rows[0].id}`, /keeps its grant, and stays revoked/)
  // A revocation down the tree may bring its day earlier, never later.
  await db.query(`UPDATE circle.mandate SET revoked = '2026-09-01' WHERE id = ${rows[0].id}`)
  await refused(`UPDATE circle.mandate SET power = 'commit' WHERE id = ${rows[0].id}`, /keeps its grant/)
})

test('a mandate the assembly issues is a root; one another circle issues stands under a parent its issuer holds, narrower than it', async () => {
  const overreach = async () => (await db.query<{ r: string | null }>(`SELECT circle.overreach('2026-10-24') AS r`)).rows[0].r
  const outlives = async (id: string) => (await db.query<{ r: string | null }>(`SELECT circle.outlives($1, '2026-10-24') AS r`, [id])).rows[0].r
  // A mandate from 1 January 2026, its cap and term as `cap` says.
  const grant = async (
    grantee: string,
    issuer: string,
    parent: string | null,
    power: string,
    n: number,
    cap: { limit?: string; budget?: string; per?: string; until?: string; scope?: string } = {},
  ) =>
    (
      await db.query<{ id: string }>(
        `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", "limit", budget, per, until, scope)
         VALUES ($1, $2, $3, $4, $5, '2026-01-01', $6, $7, $8, $9, $10) RETURNING id`,
        [grantee, issuer, parent, power, `m-2026-002/${n}`, cap.limit ?? null, cap.budget ?? null, cap.per ?? null, cap.until ?? null, cap.scope ?? null],
      )
    ).rows[0].id
  const revoke = (id: string) => db.query(`UPDATE circle.mandate SET revoked = '2026-10-24' WHERE id = $1`, [id])
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('steward', 'coordination', 'Steward'), ('maker', 'brand', 'Maker')`)
    // The assembly issues coordination pay-supplier up to 5 000 €: a root.
    const root = await grant('coordination', 'ag', null, 'pay-supplier', 1, { limit: '500000' })
    assert.equal(await overreach(), null)
    // Coordination issues Brand's maker 3 000 € under it.
    const maker = await grant('maker', 'coordination', root, 'pay-supplier', 2, { limit: '300000' })
    assert.equal(await overreach(), null)
    // Coordination holds no approve-expense, so it issues none.
    const astray = await grant('maker', 'coordination', null, 'approve-expense', 3)
    assert.match((await overreach()) ?? '', new RegExp(`mandate ${astray} grants approve-expense to maker, issued by coordination, which holds no mandate for approve-expense to issue it under`))
    await revoke(astray)
    // Wider than its parent's cap: 9 000 € a write under 5 000 €.
    const wide = await grant('steward', 'coordination', root, 'pay-supplier', 4, { limit: '900000' })
    assert.match(
      (await overreach()) ?? '',
      new RegExp(`mandate ${wide} grants pay-supplier to steward, issued by coordination, is wider than mandate ${root} it is issued under: its cap, up to 9000.00 EUR a write, is wider than its parent's, up to 5000.00 EUR a write`),
    )
    await revoke(wide)
    // A budget is narrower only than a budget over the same period.
    const monthly = await grant('coordination', 'ag', null, 'approve-expense', 5, { budget: '100000', per: 'month' })
    const yearly = await grant('maker', 'coordination', monthly, 'approve-expense', 6, { budget: '50000', per: 'year' })
    assert.match((await overreach()) ?? '', /its cap, within 500\.00 EUR a year, is wider than its parent's, within 1000\.00 EUR a month/)
    await revoke(yearly)
    // No longer a term: until no later than the parent's, from no earlier.
    const term = await grant('coordination', 'ag', null, 'approve-bill', 7, { until: '2026-12-31' })
    const outlasts = await grant('maker', 'coordination', term, 'approve-bill', 8)
    assert.match((await overreach()) ?? '', /it outlasts its parent, which ends on 2026-12-31/)
    await revoke(outlasts)
    const early = (
      await db.query<{ id: string }>(
        `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", until) VALUES ('maker', 'coordination', $1, 'approve-bill', 'm-2026-002/9', '2025-06-01', '2026-12-01') RETURNING id`,
        [term],
      )
    ).rows[0].id
    assert.match((await overreach()) ?? '', /it applies from 2025-06-01, before its parent, from 2026-01-01/)
    await revoke(early)
    // A parent is one its issuer holds.
    const borrowed = await grant('maker', 'brand', root, 'pay-supplier', 10, { limit: '100000' })
    assert.match((await overreach()) ?? '', new RegExp(`mandate ${borrowed} grants pay-supplier to maker, issued by brand, under mandate ${root}, which is coordination's`))
    await revoke(borrowed)
    // No wider a scope: under one on Brand's resources, Brand's alone, so
    // the whole coop's or another circle's is wider.
    const branded = await grant('coordination', 'ag', null, 'manage-project', 12, { scope: 'brand' })
    const whole = await grant('maker', 'coordination', branded, 'manage-project', 13)
    assert.match((await overreach()) ?? '', new RegExp(`mandate ${whole} .* it covers the whole coop, wider than its parent, which covers brand alone`))
    await revoke(whole)
    const elsewhere = await grant('maker', 'coordination', branded, 'manage-project', 14, { scope: 'marketing' })
    assert.match((await overreach()) ?? '', /it covers marketing, wider than its parent, which covers brand alone/)
    await revoke(elsewhere)
    await grant('maker', 'coordination', branded, 'manage-project', 15, { scope: 'brand' })
    assert.equal(await overreach(), null)
    // Each scope is compared as it resolves, `own` to its grantee's
    // circle: coordination's own covers coordination, so its lead's own
    // is no wider, and its `held` neither, but Brand's lead's own covers
    // Brand, and the `*` lead's own each circle it is held in.
    const owned = await grant('coordination', 'ag', null, 'manage-project', 16, { scope: 'own' })
    await grant('coordination.lead', 'coordination', owned, 'manage-project', 17, { scope: 'own' })
    await grant('coordination.lead', 'coordination', owned, 'manage-project', 18, { scope: 'held' })
    assert.equal(await overreach(), null)
    const brands = await grant('brand.lead', 'coordination', owned, 'manage-project', 19, { scope: 'own' })
    assert.match(
      (await overreach()) ?? '',
      new RegExp(`mandate ${brands} grants manage-project to brand.lead, .* it covers own \\(brand's\\), wider than its parent, which covers own \\(coordination's\\) alone`),
    )
    await revoke(brands)
    const every = await grant('lead', 'coordination', owned, 'manage-project', 20, { scope: 'own' })
    assert.match((await overreach()) ?? '', /it covers own \(each circle it is held in\), wider than its parent, which covers own \(coordination's\) alone/)
    await revoke(every)
    // Brand's lead's own under coordination's mandate on Brand resolves to
    // Brand, the same circle, so it is no wider.
    await grant('brand.lead', 'coordination', branded, 'manage-project', 21, { scope: 'own' })
    assert.equal(await overreach(), null)
    // A parent revoked alone leaves a mandate standing under it, which is
    // refused; `circle.revoke` revokes it on the same day with every
    // mandate issued under it, down the tree, and says each.
    const deep = await grant('steward', 'maker', maker, 'pay-supplier', 11, { limit: '100000' })
    assert.equal(await overreach(), null)
    await db.query('SAVEPOINT alone')
    await revoke(root)
    assert.match((await overreach()) ?? '', new RegExp(`mandate ${maker} grants pay-supplier to maker, issued by coordination, under mandate ${root}, revoked on 2026-10-24, which revokes every mandate issued under it`))
    assert.equal(await outlives(root), `mandate ${maker}, issued under mandate ${root}, is not revoked with it on 2026-10-24`)
    await db.query('ROLLBACK TO SAVEPOINT alone')
    const { rows } = await db.query<{ gone: string[] }>(`SELECT circle.revoke($1, '2026-10-24') AS gone`, [root])
    assert.deepEqual(rows[0].gone, [root, maker, deep])
    assert.equal(await overreach(), null)
    assert.equal(await outlives(root), null)
    assert.deepEqual((await db.query<{ gone: string[] }>(`SELECT circle.revoke($1, '2026-10-24') AS gone`, [root])).rows[0].gone, [], 'none is revoked twice')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a mandate\'s chain reads from its root, the assembly\'s, down to itself', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('maker', 'brand', 'Maker')`)
    const { rows: up } = await db.query<{ id: string }>(
      `INSERT INTO circle.mandate (grantee, issuer, power, policy, "from", "limit") VALUES ('coordination', 'ag', 'set-budget', 'm-2026-003/1', '2026-01-01', '10000') RETURNING id`,
    )
    const { rows: down } = await db.query<{ id: string }>(
      `INSERT INTO circle.mandate (grantee, issuer, parent, power, policy, "from", "limit") VALUES ('maker', 'coordination', $1, 'set-budget', 'm-2026-003/2', '2026-01-01', '8000') RETURNING id`,
      [up[0].id],
    )
    const { rows } = await db.query(`SELECT id::text, grantee, issuer, depth FROM circle.chain($1)`, [down[0].id])
    assert.deepEqual(rows, [
      { id: up[0].id, grantee: 'coordination', issuer: 'ag', depth: 0 },
      { id: down[0].id, grantee: 'maker', issuer: 'coordination', depth: 1 },
    ])
    await refused(`UPDATE circle.mandate SET parent = NULL WHERE id = ${down[0].id}`, /keeps its grant/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a role\'s holder cap counts the holders on each day, never every tenure a new one overlaps', async () => {
  const past = async (sql: string, values: unknown[], says: RegExp) => {
    await db.query('SAVEPOINT past')
    await assert.rejects(db.query(sql, values), (e: Error & { code?: string }) => {
      assert.equal(e.code, '09000', e.message)
      assert.match(e.message, says)
      return true
    })
    await db.query('ROLLBACK TO SAVEPOINT past')
  }
  const tenure = `INSERT INTO circle.tenure (holder, role, circle, since, until) VALUES ($1, 'scribe', 'brand', $2, $3) RETURNING id`
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.role (id, circle, name, holders) VALUES ('scribe', 'brand', 'Scribe', 2)`)
    const ana = (await db.query<{ id: string }>(tenure, ['ana@example.org', '2026-01-01', '2026-03-01'])).rows[0].id
    await db.query(tenure, ['ben@example.org', '2026-03-01', '2026-05-01'])
    // Two at most on any day: the two before it run on different days.
    await db.query(tenure, ['cleo@example.org', '2026-01-01', '2026-05-01'])
    await past(tenure, ['dan@example.org', '2026-02-01', '2026-03-01'],
      /the scribe role is held by 2 at most in brand, and this tenure would make 3 holders on 2026-02-01; a later since, or an earlier end/)
    // An update of until is judged as an insert is.
    await past(`UPDATE circle.tenure SET until = '2026-04-01' WHERE id = $1`, [ana], /would make 3 holders on 2026-03-01/)
    // An open since or until is read as unbounded.
    await db.query(tenure, ['eve@example.org', null, '2025-06-01'])
    await db.query(tenure, ['fay@example.org', null, '2025-06-01'])
    await past(tenure, ['gus@example.org', null, null], /would make 3 holders before the records began/)
  } finally {
    await db.query('ROLLBACK')
  }
})

// The other session's write, begun while this one holds the role's row,
// waits on its lock; this one commits, and the other is judged on what
// it committed.
const raced = async (first: string[], second: string, values: unknown[]) => {
  const other = new pg.Client()
  let later: Promise<(Error & { code?: string }) | null> | undefined
  try {
    await other.connect()
    const { pid } = (await other.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
    await db.query('BEGIN')
    for (const sql of first) await db.query(sql)
    later = other.query(second, values).then(
      () => null,
      (e: Error & { code?: string }) => e,
    )
    for (let i = 0; ; i++) {
      const { rows } = await db.query(`SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1`, [pid])
      if (rows[0]?.wait_event_type === 'Lock') break
      if (i === 200) throw new Error(`the other tenure on backend ${pid} never waited on the role's lock`)
      await new Promise((done) => setTimeout(done, 10))
    }
    await db.query('COMMIT')
    return await later
  } finally {
    await db.query('ROLLBACK')
    // A failure before the commit frees the other session: let it settle first.
    await later
    await other.end()
  }
}

test('two tenures of a role capped at one, written at once: one is accepted and the other refused', async () => {
  const tenure = `INSERT INTO circle.tenure (holder, role, circle, since) VALUES ($1, 'warden', 'marketing', '2026-01-01')`
  await db.query(`INSERT INTO circle.role (id, circle, name, holders) VALUES ('warden', 'marketing', 'Warden', 1)`)
  try {
    const e = await raced([tenure.replace('$1', `'ana@example.org'`)], tenure, ['ben@example.org'])
    assert.ok(e, 'the later tenure was not refused')
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, /the warden role is held by 1 at most in marketing, and this tenure would make 2 holders on 2026-01-01/)
    assert.deepEqual((await db.query(`SELECT holder FROM circle.tenure WHERE role = 'warden'`)).rows, [{ holder: 'ana@example.org' }])
  } finally {
    await db.query(`DELETE FROM circle.tenure WHERE role = 'warden'`)
    await db.query(`DELETE FROM circle.role WHERE id = 'warden'`)
  }
})

test('a tenure written while a motion lowers its role\'s cap to one is judged by the lowered cap', async () => {
  await db.query(`INSERT INTO circle.role (id, circle, name, holders) VALUES ('steward', 'marketing', 'Steward', 2)`)
  try {
    await db.query(`INSERT INTO circle.tenure (holder, role, circle, since) VALUES ('ana@example.org', 'steward', 'marketing', '2026-01-01')`)
    // As role.amend does: the row locked, then its cap set.
    const e = await raced(
      [`SELECT holders FROM circle.role WHERE id = 'steward' FOR UPDATE`, `UPDATE circle.role SET holders = 1 WHERE id = 'steward'`],
      `INSERT INTO circle.tenure (holder, role, circle, since) VALUES ($1, 'steward', 'marketing', '2026-02-01')`,
      ['ben@example.org'],
    )
    assert.ok(e, 'the tenure was judged by the cap before it was lowered')
    assert.equal(e.code, '09000', e.message)
    assert.match(e.message, /the steward role is held by 1 at most in marketing, and this tenure would make 2 holders on 2026-02-01/)
  } finally {
    await db.query(`DELETE FROM circle.tenure WHERE role = 'steward'`)
    await db.query(`DELETE FROM circle.role WHERE id = 'steward'`)
  }
})

test('the coop\'s layout is read from a listing in order, under its groups, spelt one way, judged before it is arranged, keeps a renamed group\'s id, and its fold and a circle\'s rows fold as they say', async () => {
  const listed = await db.query(`SELECT feat, position, "group" FROM circle.listed($1)`, [' Books:account ,transaction; contact,, ; Pay: bill '])
  assert.deepEqual(listed.rows, [
    { feat: 'account', position: 0, group: 'Books' },
    { feat: 'transaction', position: 1, group: 'Books' },
    { feat: 'contact', position: 2, group: null },
    { feat: 'bill', position: 3, group: 'Pay' },
  ])
  const spelt = async (listing: string | null) => (await db.query<{ s: string }>('SELECT circle.spelt($1) AS s', [listing])).rows[0].s
  assert.equal(await spelt(' Books:account ,transaction; contact,, ; Pay: bill '), 'Books: account, transaction; contact; Pay: bill')
  assert.equal(await spelt('a; b, c; G: d; G: e'), 'a, b, c; G: d, e', 'a run of one group, or of none, is spelt once')
  assert.equal(await spelt(''), '')
  assert.equal(await spelt(null), '')
  const installed = (await db.query<{ i: string }>('SELECT i FROM circle.installed() i')).rows.map((r) => r.i)
  for (const core of ['circle', 'person', 'policy']) {
    assert.ok(installed.includes(core), `core's ${core} is a feature every coop has`)
  }
  assert.ok(!installed.some((i) => i.includes('-') || i.includes('_')), 'no graft is a feature')

  await db.query('BEGIN')
  try {
    const features = async (circle = 'ag') => (await db.query<{ f: string }>(`SELECT circle.features($1) AS f`, [circle])).rows[0].f
    const ids = async () => (await db.query<{ g: string[] }>(`SELECT circle.groups() AS g`)).rows[0].g
    const all = (await db.query<{ i: string }>('SELECT i FROM circle.installed() i')).rows.map((r) => r.i)
    assert.equal(await features(), `New: ${all.join(', ')}`, 'a coop never arranged has every feature waiting in the default group')
    const flaw = async (listing: string, was = '', circle = 'ag', waiting: string[] = []) =>
      (await db.query<{ f: string | null }>(`SELECT circle.listing_flaw($3, $1, $2, $4) AS f`, [listing, was, circle, waiting])).rows[0].f
    const layout = 'Work: circle.circles, person.people; Rules: circle.mandates'
    assert.equal(await flaw(layout), null, 'a sound listing of menu items of installed features, circle\'s apart')
    assert.match((await flaw('W: circle.circles, people.people')) ?? '', /people\.people is no menu item of a feature the coop has installed: name one as feature\.collection, of .*circle/)
    assert.match((await flaw('W: circle.circles, person')) ?? '', /person is a feature, no menu item: list the menu items that place it, as person\.collection$/)
    assert.match((await flaw('W: circle', layout)) ?? '', /circle is a feature, no menu item: list the menu items that place it, as circle\.collection, as the layout does: circle\.circles, circle\.mandates/)
    assert.match((await flaw('W: circle.circles, person.people, circle.circles')) ?? '', /the features of ag name circle\.circles twice: list each once/)
    assert.match((await flaw(' : circle.circles; W: person.people')) ?? '', /a group of ag's features has a blank name/)
    assert.match((await flaw('W: circle.circles; person.people')) ?? '', /the features of ag put person\.people under no group: list it under one/)
    assert.match((await flaw('W: circle.circles; V: person.people; W: circle.mandates')) ?? '', /the features of ag list the W group's apart: list them together/)
    assert.match((await flaw('W: circle.circles ,person.people', 'W: circle.circles, person.people')) ?? '', /the arrangement of ag changes nothing: its features are W: circle\.circles, person\.people already/)
    assert.equal(await flaw('W: circle.circles ,person.people', 'W: circle.circles, person.people', 'ag', ['policy']), null, 'spelt as the layout, it changes what the layout knows while a feature waits')
    assert.match((await flaw('W: circle.circles', '', 'brand')) ?? '', /brand is no root: the coop's features are arranged at ag, and brand shows groups of them and hides menu items in them \(show-group, hide-item\)/)
    assert.match((await flaw('W: circle.circles', '', 'nowhere')) ?? '', /no circle nowhere/)
    const fold = (payload: object) => db.query('SELECT circle.fold_arrange($1)', [{ n: 7, date: '2026-11-14', payload: { circle: 'ag', motion: 'm-1', ...payload } }])
    await fold({ features: layout, groups: ['work', 'rules'], was: '', installed: all, waiting: all })
    assert.equal(await features(), layout, 'arranged, it knows every feature installed, and none waits')
    assert.deepEqual(await ids(), ['work', 'rules'])
    await db.query('SAVEPOINT stale')
    await assert.rejects(fold({ features: 'W: person.people', groups: ['w'], was: 'W: person.people', installed: all, waiting: [] }), /entry 7 says the features of ag were W: person\.people, where the fold has Work: circle\.circles, person\.people; Rules: circle\.mandates/)
    await db.query('ROLLBACK TO SAVEPOINT stale')

    // A feature waiting in the default group is dismissed alone: its
    // items left out of the menu and nothing else changed, the layout
    // then knows it, and it waits no more; arranged again so, the
    // listing changes nothing.
    await db.query(`DELETE FROM circle.known WHERE feat = 'policy'`)
    assert.equal(await features(), `${layout}; New: policy`, 'a feature the layout did not know waits')
    const dismiss = { circle: 'ag', features: layout, groups: ['work', 'rules'], was: layout, installed: all, waiting: ['policy'] }
    assert.equal(await flaw(layout, layout, 'ag', ['policy']), null)
    await db.query('SAVEPOINT waited')
    await assert.rejects(fold({ ...dismiss, waiting: [] }), /entry 7 says \[\] waited in the default group, where the fold has policy/)
    await db.query('ROLLBACK TO SAVEPOINT waited')
    // An entry a build that had not installed policy wrote folds as it did.
    await db.query('SAVEPOINT built')
    await fold({ ...dismiss, installed: all.filter((i) => i !== 'policy'), waiting: [] })
    await db.query('ROLLBACK TO SAVEPOINT built')
    await fold(dismiss)
    assert.equal(await features(), layout, 'dismissed, policy waits no more')
    assert.equal((await db.query<{ r: string | null }>(`SELECT circle.arranged($1) AS r`, [dismiss])).rows[0].r, null, 'its guard lets the dismissal through as its entry says it waited')
    assert.match((await db.query<{ r: string | null }>(`SELECT circle.arranged($1) AS r`, [{ ...dismiss, waiting: [] }])).rows[0].r ?? '', /the arrangement of ag changes nothing/)
    assert.match((await flaw(layout, layout)) ?? '', /the arrangement of ag changes nothing: its features are Work: circle\.circles, person\.people; Rules: circle\.mandates already/, 'with none waiting, the same listing changes nothing')

    // A circle shows a group and hides a menu item in it, row by row; the
    // root shows the whole layout, and a circle never moves what it shows.
    const row = (fn: string, payload: object) => db.query(`SELECT circle.${fn}($1)`, [{ n: 8, date: '2026-11-14', payload: { circle: 'brand', ...payload } }])
    assert.equal(await features('brand'), '', 'a circle shows no group until it says so')
    await row('fold_show', { group: 'work', shown: true, was: false })
    await row('fold_show', { group: 'rules', shown: true, was: false })
    await row('fold_hide', { item: 'circle.circles', hidden: true, was: false })
    await db.query('SAVEPOINT row')
    await assert.rejects(row('fold_show', { group: 'work', shown: false, was: false }), /entry 8 says that before it brand showing work was false, where the fold has the opposite/)
    await db.query('ROLLBACK TO SAVEPOINT row')
    const guard = async (fn: string, payload: object) => (await db.query<{ r: string | null }>(`SELECT circle.${fn}($1) AS r`, [{ circle: 'brand', ...payload }])).rows[0].r
    assert.match((await guard('showed', { group: 'work', shown: true, was: true })) ?? '', /the circle brand shows the group work so already\. Show or hide another group\./, 'a stale was, as one changing nothing, is refused')
    assert.match((await guard('showed', { group: 'work', shown: false, was: false })) ?? '', /the circle brand does not show the group work so already\. Show or hide another group\./, 'one saying false says the row is not shown')
    assert.match((await guard('hid', { item: 'circle.circles', hidden: true })) ?? '', /says whether it was hidden before/)
    assert.equal(await guard('hid', { item: 'circle.circles', hidden: true, was: false }), null)
    assert.match((await guard('hid', { item: 'circle.circles', hidden: true, was: true })) ?? '', /the circle brand hides the menu item circle\.circles so already\. Hide or show another menu item\./)
    assert.match((await guard('hid', { item: 'circle.circles', hidden: false, was: false })) ?? '', /the circle brand does not hide the menu item circle\.circles so already\. Hide or show another menu item\./, 'one saying false says the item is not hidden')
    assert.equal(await features('brand'), 'Work: person.people; Rules: circle.mandates')
    const flawed = async (circle: string, group: string | null) =>
      (await db.query<{ f: string | null }>(`SELECT circle.row_flaw($1, $2) AS f`, [circle, group])).rows[0].f
    assert.match((await flawed('ag', 'work')) ?? '', /ag is the root, which shows every feature/)
    assert.match((await flawed('brand', 'nope')) ?? '', /no group nope in the coop's layout: show one of work, rules/)
    const itemFlaw = async (item: string) => (await db.query<{ f: string | null }>(`SELECT circle.item_flaw('brand', $1) AS f`, [item])).rows[0].f
    assert.match((await itemFlaw('task.tasks')) ?? '', /task\.tasks is no menu item of the coop's layout: hide one of circle\.circles, person\.people, circle\.mandates/)

    // A circle hides a menu item, never a feature.
    assert.match((await itemFlaw('circle')) ?? '', /circle is no menu item: name one as feature\.collection$/)

    // Renamed, a group keeps its id and every circle's choice of it; an
    // item moved shows where its new group is shown, still hidden where it
    // was; a group dropped drops every circle's row of it.
    const grouped = async (listing: string) => (await db.query<{ g: string[] }>(`SELECT circle.grouped($1) AS g`, [listing])).rows[0].g
    assert.deepEqual(await grouped('Rules: circle.mandates; People: circle.circles, person.people'), ['rules', 'work'], 'Work renamed People keeps its id')
    assert.deepEqual(await grouped('Rules: circle.mandates; Work Two: circle.circles; Work: person.people'), ['rules', 'work-two', 'work'], 'a new group is minted from its name')
    await fold({ features: 'Rules: circle.mandates; People: circle.circles, person.people', groups: ['rules', 'work'], was: layout, installed: all })
    assert.equal(await features('brand'), 'Rules: circle.mandates; People: person.people', 'brand still shows the renamed group, in the layout\'s order')
    await fold({ features: 'Rules: circle.mandates, circle.circles, person.people', groups: ['rules'], was: 'Rules: circle.mandates; People: circle.circles, person.people', installed: all })
    assert.equal(await features('brand'), 'Rules: circle.mandates, person.people', 'circle.circles moved into Rules stays hidden in brand; People dropped')
    assert.deepEqual((await db.query(`SELECT "group" FROM circle.shown WHERE circle = 'brand'`)).rows, [{ group: 'rules' }])
    await row('fold_hide', { item: 'circle.circles', hidden: false, was: true })
    await row('fold_show', { group: 'rules', shown: false, was: true })
    assert.equal(await features('brand'), '')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a circle reads a setting as its own rule set it, else as the assembly did, else as its default', async () => {
  const of = async (circle: string) =>
    (await db.query<{ v: string; by: string }>(`SELECT circle.setting_of($1, 'reactions') AS v, (SELECT set_by FROM circle.settings($1) WHERE name = 'reactions') AS by`, [circle])).rows[0]
  await db.query('BEGIN')
  try {
    assert.deepEqual(await of('coordination'), { v: 'on', by: 'default' })
    await db.query(`INSERT INTO circle.setting_value (policy, circle, setting, value, "from") VALUES ('m-2000-001/1', 'ag', 'reactions', 'off', '2000-01-01')`)
    assert.deepEqual(await of('coordination'), { v: 'off', by: 'assembly' })
    assert.deepEqual(await of('ag'), { v: 'off', by: 'circle' })
    await db.query(`INSERT INTO circle.setting_value (policy, circle, setting, value, "from") VALUES ('m-2000-002/1', 'coordination', 'reactions', 'on', '2000-01-01')`)
    assert.deepEqual(await of('coordination'), { v: 'on', by: 'circle' })
    assert.deepEqual(await of('brand'), { v: 'off', by: 'assembly' })
    // A value its rule's end revoked is read no more.
    await db.query(`UPDATE circle.setting_value SET revoked = '2000-01-02' WHERE policy = 'm-2000-002/1'`)
    assert.deepEqual(await of('coordination'), { v: 'off', by: 'assembly' })
    assert.equal((await db.query(`SELECT circle.setting_of('coordination', 'nothing') AS v`)).rows[0].v, null)
    assert.match(
      (await db.query<{ why: string }>(`SELECT circle.setting_overlap('ag', 'reactions', '2001-01-01', NULL, NULL, NULL) AS why`)).rows[0].why,
      /^m-2000-001\/1 sets reactions off for ag from 2000-01-01: one rule sets a setting for a circle at a time, so one on days that meet its replaces m-2000-001\/1$/,
    )
    assert.equal((await db.query(`SELECT circle.setting_overlap('ag', 'reactions', '2001-01-01', NULL, 'm-2000-001/1', NULL) AS why`)).rows[0].why, null)
  } finally {
    await db.query('ROLLBACK')
  }
  await db.query(`INSERT INTO circle.setting_value (policy, circle, setting, value, "from") VALUES ('m-2000-003/1', 'brand', 'reactions', 'off', '2000-01-01')`)
  await refused(`UPDATE circle.setting_value SET value = 'on' WHERE policy = 'm-2000-003/1'`, /keeps its grant, and stays revoked/)
})

test('the first slice to register a setting owns it: it may change its default, and another slice is refused', async () => {
  const held = async () => (await db.query(`SELECT "default", owner FROM circle.setting WHERE name = 'reactions'`)).rows[0]
  await db.query('BEGIN')
  try {
    assert.deepEqual(await held(), { default: 'on', owner: 'circle' })
    await db.query('SAVEPOINT taken')
    await assert.rejects(db.query(`SELECT circle.register_setting('reactions', 'off', 'comment')`), (e: Error & { code?: string }) => {
      assert.equal(e.code, '23505', e.message)
      assert.match(e.message, /^setting reactions is registered by circle: comment cannot register it, and registers its own setting by another name$/)
      return true
    })
    await db.query('ROLLBACK TO SAVEPOINT taken')
    assert.deepEqual(await held(), { default: 'on', owner: 'circle' })
    await db.query(`SELECT circle.register_setting('reactions', 'off', 'circle')`)
    assert.deepEqual(await held(), { default: 'off', owner: 'circle' })
  } finally {
    await db.query('ROLLBACK')
  }
})

test('two slices registering one new setting at once: the later is refused in words, never a bare unique violation', async () => {
  const other = new pg.Client()
  let later: Promise<(Error & { code?: string }) | null> | undefined
  try {
    await other.connect()
    const { pid } = (await other.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
    await db.query('BEGIN')
    await db.query(`SELECT circle.register_setting('pinning', 'on', 'circle')`)
    // The other session's insert waits on this one's, held open until it is.
    later = other.query(`SELECT circle.register_setting('pinning', 'off', 'comment')`).then(
      () => null,
      (e: Error & { code?: string }) => e,
    )
    for (let i = 0; ; i++) {
      const { rows } = await db.query(`SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1`, [pid])
      if (rows[0]?.wait_event_type === 'Lock') break
      if (i === 200) throw new Error(`the other registration on backend ${pid} never waited on a lock`)
      await new Promise((done) => setTimeout(done, 10))
    }
    await db.query('COMMIT')
    const e = await later
    assert.ok(e, 'the later registration was not refused')
    assert.equal(e.code, '23505', e.message)
    assert.match(e.message, /^setting pinning is registered by circle: comment cannot register it, and registers its own setting by another name$/)
    assert.deepEqual((await db.query(`SELECT "default", owner FROM circle.setting WHERE name = 'pinning'`)).rows, [
      { default: 'on', owner: 'circle' },
    ])
  } finally {
    await db.query('ROLLBACK')
    // A failure before the commit frees the other session: let it settle first.
    await later
    await db.query(`DELETE FROM circle.setting WHERE name = 'pinning'`)
    await other.end()
  }
})

test('an install names feats and categories of the catalogue, and folds the feats its entry names from those it says were installed', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.catalogue (feat, category, builtin) VALUES ('project', 'work', false), ('task', 'work', false), ('motion', 'governance', true)`)
    const set = async (sql: string, args: unknown[] = []) => (await db.query<{ f: string }>(sql, args)).rows.map((r) => r.f)
    const flaw = async (names: string, installed: string[] = []) =>
      (await db.query<{ f: string | null }>('SELECT circle.install_flaw($1, $2) AS f', [names, installed])).rows[0].f
    assert.deepEqual(await set('SELECT f FROM circle.available() f'), ['project', 'task'])
    assert.deepEqual(await set('SELECT f FROM circle.categories() f'), ['work'])
    assert.deepEqual(await set('SELECT f FROM circle.named($1) f', [' work ']), ['project', 'task'], 'a category names each of its feats')
    assert.ok((await set('SELECT f FROM circle.installed() f')).includes('motion'), 'a builtin feat is always installed')
    assert.equal(await flaw('work'), null)
    assert.equal(await flaw('task', ['project']), null)
    assert.equal(await flaw('motion'), 'motion is always installed: install one of project, task, or a category, work')
    assert.equal(await flaw('policy, task'), 'policy is always installed: install one of project, task, or a category, work')
    assert.equal(await flaw('garden'), 'garden is no feat or category the build holds: install one of project, task, or a category, work')
    assert.equal(await flaw(''), 'name a feat or a category to install: install one of project, task, or a category, work')
    assert.equal(await flaw('work', ['project', 'task']), 'work is installed already: every feat the build holds is installed')

    const fold = (payload: object) => db.query('SELECT circle.fold_install($1)', [{ n: 7, date: '2026-11-14', payload: { motion: 'm-1', ...payload } }])
    await fold({ names: 'task', feats: ['task'], was: [] })
    await db.query('SAVEPOINT stale')
    await assert.rejects(fold({ names: 'work', feats: ['project', 'task'], was: [] }), /entry 7 says the coop had \[\] installed before it, where the fold has \{task\}/)
    await db.query('ROLLBACK TO SAVEPOINT stale')
    await fold({ names: 'work', feats: ['project'], was: ['task'] })
    assert.deepEqual(await set('SELECT f FROM circle.available() f'), [])
    assert.ok((await set('SELECT f FROM circle.installed() f')).includes('project'))
  } finally {
    await db.query('ROLLBACK')
  }
})

test('an install, or a category\'s, of a feat keeping jurisdiction data and holding none for the coop\'s country is refused, and one keeping none installs anywhere', async () => {
  await db.query('BEGIN')
  try {
    const { country } = (await db.query<{ country: string }>('SELECT country FROM cella.jurisdiction')).rows[0]
    const other = country === 'ES' ? 'FR' : 'ES'
    await db.query(
      `INSERT INTO circle.catalogue (feat, category, builtin, countries) VALUES
        ('ledger', 'finance', false, $1), ('books', 'finance', false, $2), ('task', 'work', false, NULL)`,
      [[other, 'IT'], [country]],
    )
    const flaw = async (names: string) => (await db.query<{ f: string | null }>('SELECT circle.install_flaw($1, $2) AS f', [names, []])).rows[0].f
    const lacks = `ledger holds no data for ${country}, the coop's country, only for ${other}, IT: add its jurisdictions/${country.toLowerCase()}.ts, or install another feat`
    assert.equal(await flaw('ledger'), lacks)
    assert.equal(await flaw('finance'), lacks, 'a category is refused where one of its feats lacks the country')
    assert.equal(await flaw('books'), null, 'a feat holding the coop\'s country installs')
    assert.equal(await flaw('task'), null, 'a feat keeping no jurisdiction data installs in every country')
    assert.equal((await db.query<{ f: string | null }>('SELECT circle.install_flaw($1, $2) AS f', ['finance', ['ledger']])).rows[0].f, null, 'a feat installed already is not judged again')
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a retire never names core, a builtin feat, one not installed or one an installed feat requires, and folds keeping the feats it retired', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.catalogue (feat, category, requires, builtin) VALUES
      ('project', 'work', '{}', false), ('task', 'work', '{project}', false), ('report', 'office', '{}', false), ('motion', 'governance', '{}', true)`)
    const set = async (sql: string, args: unknown[] = []) => (await db.query<{ f: string }>(sql, args)).rows.map((r) => r.f)
    const flaw = async (names: string, installed: string[]) =>
      (await db.query<{ f: string | null }>('SELECT circle.retire_flaw($1, $2) AS f', [names, installed])).rows[0].f
    const all = ['project', 'report', 'task']
    assert.equal(await flaw('report', all), null)
    assert.equal(await flaw('work', all), null, 'a category retires each of its feats installed')
    assert.equal(await flaw('task, project', all), null, 'a feat goes with the one requiring it')
    assert.equal(await flaw('project', ['project']), null, 'a feat no installed feat requires')
    assert.equal(await flaw('motion', all), 'motion is always installed and never retired: retire one of project, report, task, or a category, office, work')
    assert.equal(await flaw('circle', all), 'circle is always installed and never retired: retire one of project, report, task, or a category, office, work')
    assert.equal(await flaw('garden', all), 'garden is no feat or category the build holds: retire one of project, report, task, or a category, office, work')
    assert.equal(await flaw(' ', all), 'name a feat or a category to retire: retire one of project, report, task, or a category, office, work')
    assert.equal(await flaw('report', ['project']), 'report is not installed: retire one of project, or a category, work')
    assert.equal(await flaw('report', []), 'report is not installed: the coop has installed no feat it can retire')
    assert.equal(await flaw('project', all), 'task requires project: name task in the retire too, or retire it first')

    // The grafts joining a feat, by the owners the notary's registries name.
    await db.query(`INSERT INTO cella.guard (op, fn, owner) VALUES ('project:task:link', 'circle.installs(jsonb)'::regprocedure, 'project-task')`)
    assert.deepEqual(await set('SELECT f FROM circle.joints($1) f', [['task']]), ['project-task'])
    assert.deepEqual(await set('SELECT f FROM circle.joints($1) f', [['report']]), [])

    const fold = (op: string, n: number, payload: object) =>
      db.query(`SELECT circle.fold_${op}($1)`, [{ n, date: '2026-12-13', payload: { motion: 'm-1', ...payload } }])
    await fold('install', 7, { names: 'work, report', feats: all, was: [] })
    await fold('retire', 8, { names: 'work', feats: ['project', 'task'], grafts: ['project-task'], was: all })
    assert.deepEqual(await set('SELECT f FROM circle.live() f'), ['report'])
    assert.deepEqual(await set('SELECT f FROM circle.retired() f'), ['project', 'task'])
    assert.deepEqual(await set(`SELECT retired::text AS f FROM circle.installed_feat WHERE feat = 'task'`), ['2026-12-13'], 'kept with the day it retired')
    assert.deepEqual(await set('SELECT f FROM circle.available() f'), [], 'a retired feat is not available')
    assert.ok((await set('SELECT f FROM circle.installed() f')).includes('task'), 'a retired feat stays a feature')
    await db.query('SAVEPOINT stale')
    await assert.rejects(fold('retire', 9, { names: 'report', feats: ['report'], grafts: [], was: all }), /entry 9 says the coop had \["project", "report", "task"\] installed before it, where the fold has \{report\}/)
    await db.query('ROLLBACK TO SAVEPOINT stale')
    await fold('install', 9, { names: 'project', feats: ['project'], was: ['report'] })
    assert.deepEqual(await set('SELECT f FROM circle.live() f'), ['project', 'report'], 'an install reinstates a retired feat')
    assert.deepEqual(await set('SELECT f FROM circle.retired() f'), ['task'])
  } finally {
    await db.query('ROLLBACK')
  }
})

test('the first slice to register a role template owns it: it may change its duty and cap, another slice is refused, and a tenure of it is held for a record', async () => {
  const held = async () =>
    (await db.query(`SELECT circle, name, duty, holders, owner FROM circle.role WHERE id = 'warden-of'`)).rows[0]
  const taken = async (sql: string, says: RegExp) => {
    await db.query('SAVEPOINT taken')
    await assert.rejects(db.query(sql), (e: Error & { code?: string }) => {
      assert.equal(e.code, '23505', e.message)
      assert.match(e.message, says)
      return true
    })
    await db.query('ROLLBACK TO SAVEPOINT taken')
  }
  await db.query('BEGIN')
  try {
    await db.query(`SELECT circle.register_role('warden-of', 'Warden', 'keeps one record', 1, 'held-test')`)
    assert.deepEqual(await held(), { circle: '*', name: 'Warden', duty: 'keeps one record', holders: 1, owner: 'held-test' })
    // Every working circle holds it as a grantee of its own, as any `*` role.
    assert.equal((await db.query(`SELECT count(*)::int AS n FROM circle.grantee WHERE role = 'warden-of' AND circle = 'brand'`)).rows[0].n, 1)
    await db.query(`SELECT circle.register_role('warden-of', 'Warden', 'keeps one record, two at once', 2, 'held-test')`)
    assert.deepEqual(await held(), { circle: '*', name: 'Warden', duty: 'keeps one record, two at once', holders: 2, owner: 'held-test' })
    await taken(`SELECT circle.register_role('warden-of', 'Warden', 'another', NULL, 'comment')`,
      /^role warden-of is registered by held-test: comment cannot register it, and registers its own role by another id$/)
    await taken(`SELECT circle.register_role('participant', 'Participant', 'another', NULL, 'comment')`,
      /^role participant is registered by circle: comment cannot register it/)
    await db.query(`INSERT INTO circle.role (id, circle, name) VALUES ('crafted', 'brand', 'Crafted')`)
    await taken(`SELECT circle.register_role('crafted', 'Crafted', '', NULL, 'held-test')`,
      /^role crafted is the coop's, made by motion: held-test cannot register it, and registers its own role by another id$/)
    assert.deepEqual(await held(), { circle: '*', name: 'Warden', duty: 'keeps one record, two at once', holders: 2, owner: 'held-test' })
    // A tenure of it is held in a working circle for a record of a kind a
    // slice keeps, its cap counted for that record alone.
    await db.query(`INSERT INTO cella.ref_kind (kind, owner) VALUES ('wards', 'held-test') ON CONFLICT DO NOTHING`)
    const tenure = `INSERT INTO circle.tenure (holder, role, circle, held, since) VALUES ($1, 'warden-of', 'brand', $2, '2026-01-01')`
    await db.query(tenure, ['ana@example.org', 'wards/w-1'])
    await db.query(tenure, ['ben@example.org', 'wards/w-1'])
    await db.query(tenure, ['cleo@example.org', 'wards/w-2'])
    await db.query('SAVEPOINT past')
    await assert.rejects(db.query(tenure, ['dan@example.org', 'wards/w-1']), /the warden-of role is held by 2 at most in brand for wards\/w-1/)
    await db.query('ROLLBACK TO SAVEPOINT past')
    assert.deepEqual(
      (await db.query(`SELECT holder, held FROM circle.tenure WHERE role = 'warden-of' ORDER BY holder`)).rows,
      [{ holder: 'ana@example.org', held: 'wards/w-1' }, { holder: 'ben@example.org', held: 'wards/w-1' }, { holder: 'cleo@example.org', held: 'wards/w-2' }],
    )
  } finally {
    await db.query('ROLLBACK')
  }
})

test('two slices registering one new role at once: the later is refused in words, never a bare unique violation', async () => {
  const other = new pg.Client()
  let later: Promise<(Error & { code?: string }) | null> | undefined
  try {
    await other.connect()
    const { pid } = (await other.query<{ pid: number }>('SELECT pg_backend_pid() AS pid')).rows[0]
    await db.query('BEGIN')
    await db.query(`SELECT circle.register_role('keeper-of', 'Keeper', '', NULL, 'held-test')`)
    // The other session's insert waits on this one's, held open until it is.
    later = other.query(`SELECT circle.register_role('keeper-of', 'Keeper', '', NULL, 'comment')`).then(
      () => null,
      (e: Error & { code?: string }) => e,
    )
    for (let i = 0; ; i++) {
      const { rows } = await db.query(`SELECT wait_event_type FROM pg_stat_activity WHERE pid = $1`, [pid])
      if (rows[0]?.wait_event_type === 'Lock') break
      if (i === 200) throw new Error(`the other registration on backend ${pid} never waited on a lock`)
      await new Promise((done) => setTimeout(done, 10))
    }
    await db.query('COMMIT')
    const e = await later
    assert.ok(e, 'the later registration was not refused')
    assert.equal(e.code, '23505', e.message)
    assert.match(e.message, /^role keeper-of is registered by held-test: comment cannot register it, and registers its own role by another id$/)
    assert.deepEqual((await db.query(`SELECT owner FROM circle.role WHERE id = 'keeper-of'`)).rows, [{ owner: 'held-test' }])
  } finally {
    await db.query('ROLLBACK')
    // A failure before the commit frees the other session: let it settle first.
    await later
    await db.query(`DELETE FROM circle.role WHERE id = 'keeper-of'`)
    await db.query(`DELETE FROM circle.grantee WHERE id = 'keeper-of' OR role = 'keeper-of'`)
    await other.end()
  }
})
