// The SQL check's link tables: a graft's table is a link table declaring
// its ends, a record of its own commented 'record: why', or a registry;
// a link table names no circle and carries no reading policy of its own,
// since core's circles make its policy `ends`, and each end names a
// column of its row and a table of a feat the graft joins; none is
// excepted (architecture/grafts.md, "Link tables").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkSql, links, unowned } from '../sql-check.mjs'

const ledger = `CREATE SCHEMA ledger;
CREATE TABLE ledger.line (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY, amount bigint);
`

const sale = `CREATE SCHEMA sale;
CREATE TABLE sale.sale (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
`

// The check's errors, its owning rule's and its link tables', over the
// feats ledger and sale, a feat stock, and the graft ledger-sale joining
// the first two.
async function check(graft, { feat = '' } = {}) {
  const repo = mkdtempSync(join(tmpdir(), 'cella-links-'))
  try {
    const at = (p) => join(repo, 'apps/org', p)
    const stock = `CREATE SCHEMA stock;
CREATE TABLE stock.item (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, id text PRIMARY KEY);
${feat}`
    for (const [name, sql] of [['feats/ledger', ledger], ['feats/sale', sale], ['feats/stock', stock], ['grafts/ledger-sale', graft]]) {
      mkdirSync(at(`${name}/server/drivers/pg`), { recursive: true })
      writeFileSync(at(`${name}/feat.toml`), `name = "${name.split('/')[1]}"\n`)
      writeFileSync(at(`${name}/server/drivers/pg/001.sql`), sql)
    }
    writeFileSync(at('app.toml'), 'name = "org"\n')
    const found = { powers: [], guards: [], cites: [], stances: [], personal: [], impersonal: [], columns: [], foreign: [] }
    const errors = await checkSql(repo, ['apps/org'], new Set(['cella', 'ledger', 'sale', 'stock', 'ledger_sale', 'circle']), found)
    return [...errors, ...unowned(found), ...links(found)].join('\n')
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
}

const graft = (body) => `CREATE SCHEMA ledger_sale;
${body}`

const link = `CREATE TABLE ledger_sale.billed (line text NOT NULL, sale text);
COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.id, sale = sale.sale.id';
`

const kept = `CREATE TABLE ledger_sale.billed (circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle, line text, sale text);
`

test('a link table declaring its ends, naming no circle, passes', async () => {
  assert.equal(await check(graft(link)), '')
})

test('a record of its own, naming its circle and commented record, passes', async () => {
  assert.equal(await check(graft(`${kept}COMMENT ON TABLE ledger_sale.billed IS 'record: a bill the graft keeps';
`)), '')
})

test('a graft\'s table naming its circle and not a record is refused', async () => {
  assert.match(await check(graft(kept)), /ledger_sale\.billed is neither a link, a record of its own nor a registry/)
})

test('a link table that names a circle is refused', async () => {
  assert.match(await check(graft(`${kept}COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.id';
`)), /ledger_sale\.billed is a link and names a circle: a link keeps no circle of its own/)
})

test('a link table that keeps a copy of a circle in a column of any name keyed into circle.circle is refused', async () => {
  const said = `COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.id';\n`
  const refusal = /ledger_sale\.billed is a link and keeps a copy of a circle in owner, keyed into circle\.circle/
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL, owner text REFERENCES circle.circle);\n${said}`)), refusal, 'by the column')
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL, owner text, FOREIGN KEY (owner) REFERENCES circle.circle);\n${said}`)), refusal, 'by a constraint of the table')
  assert.match(await check(graft(`${link}ALTER TABLE ledger_sale.billed ADD COLUMN owner text REFERENCES circle.circle;\n`)), refusal, 'by a column added after')
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL, owner text);\n${said}ALTER TABLE ledger_sale.billed ADD FOREIGN KEY (owner) REFERENCES circle.circle;\n`)), refusal, 'by a constraint added after')
})

test('a link table with a reading policy of its own is refused, and a guards role\'s is not', async () => {
  const errors = await check(graft(`${link}CREATE POLICY mine ON ledger_sale.billed FOR SELECT TO cella_app USING ((SELECT cella.sees('ledger')));
CREATE POLICY whole ON ledger_sale.billed FOR SELECT TO cella_guards USING (true);
`))
  assert.match(errors, /the policy mine on ledger_sale\.billed, a link, reads by a policy of its own/)
  assert.doesNotMatch(errors, /the policy whole/)
})

test('an end naming a feat the graft does not join, a column its table lacks, or no end at all is refused', async () => {
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL, item text);
COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.id, item = stock.item.id';
`)), /ends at stock\.item, of no feat ledger-sale joins/)
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL);
COMMENT ON TABLE ledger_sale.billed IS 'link: lines = ledger.line.id';
`)), /names its column lines, which ledger_sale\.billed lacks/)
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL);
COMMENT ON TABLE ledger_sale.billed IS 'link: line = ledger.line.code';
`)), /ends at ledger\.line\.code, no column of a table ledger makes/)
  assert.match(await check(graft(`CREATE TABLE ledger_sale.billed (line text NOT NULL);
COMMENT ON TABLE ledger_sale.billed IS 'link: line to ledger.line';
`)), /declare each end as <column> = <schema>\.<table>\.<key>/)
})

test('a link or a record declared in a feat is refused', async () => {
  assert.match(await check(graft(link), { feat: `COMMENT ON TABLE stock.item IS 'link: id = ledger.line.id';
` }), /declares stock\.item a link: only a graft names two feats/)
  assert.match(await check(graft(link), { feat: `COMMENT ON TABLE stock.item IS 'record: an item';
` }), /comments stock\.item a record of its own: a feat's table is its record already/)
})
