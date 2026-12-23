// Every table a feat or a graft makes is under row-level security as it
// is made, enabled and forced: one naming its owning circle under the
// policy `circle`, a registry under `registry`, which every reader reads,
// a graft's link table under `ends`, which reads a row where every end
// it names reads, and `ends_links`, by which `circle.linked` reads a row
// where any end reads;
// and `circle.unsecured()`, which fails `cella migrate`, names a table
// that escapes it. On a database holding only the app's core and this
// library, in a transaction rolled back. Run by `cella test slice circle`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import pg from 'pg'

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('a slice\'s table is forced under row-level security as it is made, by its circle or as a registry, and one that escapes is named', async () => {
  await db.query('BEGIN')
  try {
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
    await db.query(`CREATE SCHEMA ledger`)
    await db.query(`CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, amount bigint)`)
    await db.query(`CREATE TABLE ledger.kind (id text PRIMARY KEY)`)
    const made = await db.query<{ t: string; secured: boolean; forced: boolean; policies: string[] }>(`
      SELECT c.relname AS t, c.relrowsecurity AS secured, c.relforcerowsecurity AS forced,
        ARRAY(SELECT p.polname::text FROM pg_policy p WHERE p.polrelid = c.oid ORDER BY 1) AS policies
      FROM pg_class c WHERE c.relnamespace = 'ledger'::regnamespace AND c.relkind = 'r' ORDER BY 1`)
    assert.deepEqual(made.rows, [
      { t: 'kind', secured: true, forced: true, policies: ['registry', 'registry_guards'] },
      { t: 'line', secured: true, forced: true, policies: ['circle', 'circle_guards'] },
    ])
    assert.deepEqual((await db.query('SELECT circle.unsecured() AS t')).rows, [])
    await db.query('ALTER TABLE ledger.line NO FORCE ROW LEVEL SECURITY')
    await db.query('DROP POLICY registry ON ledger.kind')
    assert.deepEqual((await db.query('SELECT circle.unsecured() AS t')).rows.map((r) => r.t), [
      'ledger.kind has no policy the app role reads by',
      'ledger.line does not force row-level security',
    ])
    await db.query('ALTER TABLE ledger.line DISABLE ROW LEVEL SECURITY')
    assert.match((await db.query('SELECT circle.unsecured() AS t')).rows[1].t, /ledger.line is not under row-level security/)
  } finally {
    await db.query('ROLLBACK')
  }
})

test('a link table takes core\'s policy ends, and a row reads where every end it names reads', async () => {
  await db.query('BEGIN')
  try {
    // Two ends, each read by the ids a setting names in place of a
    // mandate, and a link between them, one end of which may be left null.
    for (const [schema, table] of [['ledger', 'line'], ['sale', 'sale']]) {
      await db.query(`CREATE SCHEMA ${schema}`)
      await db.query(`CREATE TABLE ${schema}.${table} (id text PRIMARY KEY)`)
      await db.query(`DROP POLICY registry ON ${schema}.${table}`)
      await db.query(`CREATE POLICY reads ON ${schema}.${table} TO cella_app USING (id = ANY (string_to_array(current_setting('test.reads', true), ',')))`)
      await db.query(`GRANT USAGE ON SCHEMA ${schema} TO cella_app`)
      await db.query(`GRANT SELECT ON ${schema}.${table} TO cella_app`)
    }
    await db.query(`INSERT INTO ledger.line (id) VALUES ('l1'), ('l2')`)
    await db.query(`INSERT INTO sale.sale (id) VALUES ('s1')`)
    await db.query(`CREATE SCHEMA ledger_sale`)
    await db.query(`CREATE TABLE ledger_sale.billed (line text NOT NULL, sale text)`)
    await db.query(`COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.id, sale = sale.sale.id'`)
    await db.query(`GRANT USAGE ON SCHEMA ledger_sale TO cella_app`)
    await db.query(`GRANT SELECT ON ledger_sale.billed TO cella_app`)
    await db.query(`INSERT INTO ledger_sale.billed (line, sale) VALUES ('l1', 's1'), ('l2', NULL)`)
    const policies = await db.query(`SELECT polname::text AS p FROM pg_policy WHERE polrelid = 'ledger_sale.billed'::regclass ORDER BY 1`)
    assert.deepEqual(policies.rows.map((r) => r.p), ['ends', 'ends_guards', 'ends_links'])
    assert.deepEqual((await db.query('SELECT circle.unsecured() AS t')).rows, [])
    const reads = async (ids: string, from = 'ledger_sale.billed') => {
      await db.query(`SELECT set_config('test.reads', $1, true)`, [ids])
      await db.query('SET LOCAL ROLE cella_app')
      try {
        return (await db.query<{ line: string }>(`SELECT line FROM ${from} ORDER BY line`)).rows.map((r) => r.line)
      } finally {
        await db.query('RESET ROLE')
      }
    }
    assert.deepEqual(await reads('l1'), [], 'a reader of one end only reads no row')
    assert.deepEqual(await reads('s1'), [])
    assert.deepEqual(await reads('l1,s1'), ['l1'])
    assert.deepEqual(await reads('l2'), ['l2'], 'an end left null reads where the others do')
    assert.deepEqual(await reads('l1,l2,s1'), ['l1', 'l2'])
    // Through core's `circle.linked`, a row reads where any end reads, as
    // a Ref resolves, each end judged by its own policy as the reader.
    const linked = 'circle.linked(NULL::ledger_sale.billed)'
    assert.deepEqual(await reads('l1', linked), ['l1'], 'a reader of one end reads the link')
    assert.deepEqual(await reads('s1', linked), ['l1'])
    assert.deepEqual(await reads('l2', linked), ['l2'])
    assert.deepEqual(await reads('', linked), [], 'a reader of no end reads no row')
    await db.query('SAVEPOINT nolink')
    await db.query('SET LOCAL ROLE cella_app')
    await assert.rejects(db.query('SELECT * FROM circle.linked(NULL::ledger.line)'), /ledger\.line is no link table/)
    await db.query('ROLLBACK TO SAVEPOINT nolink')
    const refused = async (sql: string, pattern: RegExp) => {
      await db.query('SAVEPOINT refused')
      await assert.rejects(db.query(sql), pattern)
      await db.query('ROLLBACK TO SAVEPOINT refused')
    }
    await db.query(`INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'ag', true) ON CONFLICT DO NOTHING`)
    await db.query(`CREATE TABLE ledger_sale.kept (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, line text NOT NULL)`)
    await refused(`COMMENT ON TABLE ledger_sale.kept IS 'link: line = ledger.line.id'`, /names a circle, so it is no link/)
    await db.query(`CREATE TABLE ledger_sale.copied (line text NOT NULL, owner text REFERENCES circle.circle)`)
    await refused(`COMMENT ON TABLE ledger_sale.copied IS 'link: line = ledger.line.id'`, /keeps a copy of a circle in owner, keyed into circle.circle, so it is no link/)
    await refused(`COMMENT ON TABLE ledger_sale.billed IS 'link: lines = ledger.line.id'`, /names its column lines, which it lacks/)
    await refused(`COMMENT ON TABLE ledger_sale.billed IS 'link: line to ledger.line'`, /declare each end as <column> = <schema>.<table>.<key>/)
    await refused(`COMMENT ON TABLE ledger_sale.billed IS 'the bills'`, /declares no ends would leave it read by none/)
  } finally {
    await db.query('ROLLBACK')
  }
})
