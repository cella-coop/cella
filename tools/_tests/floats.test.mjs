// The rule "No float path" (tools/floats.mjs): a Number() over an amount
// and a parseFloat over a rate are refused, naming the line and the parser
// to use; a read through minor, decimal or whole passes, and so does a
// Number() over a count or an id.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floats, moneyNames, shownMoney } from '../floats.mjs'

const sql = `CREATE TABLE bill.line (
  circle text NOT NULL,
  n int NOT NULL,
  quantity numeric(12, 3) NOT NULL,
  unit_price cella.amount NOT NULL,
  vat_rate numeric(5, 2) NOT NULL
);
CREATE FUNCTION bill.total(b text) RETURNS numeric LANGUAGE sql AS $$ SELECT sum(x)::numeric AS net FROM bill.line $$;`

test('the money a slice\'s SQL types: its amounts, its numerics and a cast\'s output, never a keyword', () => {
  assert.deepEqual([...moneyNames(sql)].sort(), ['net', 'quantity', 'unit_price', 'vat_rate'])
})

test('the money is read from the parsed SQL: a quoted column and a PL/pgSQL variable count, a comment says none', () => {
  const more = `CREATE TABLE bill.cap ("limit" cella.amount NOT NULL);
-- the cap above numeric limits
/* budget numeric */
CREATE FUNCTION bill.spent(b text) RETURNS void LANGUAGE plpgsql AS $$ DECLARE spent cella.amount; BEGIN END $$;`
  assert.deepEqual([...moneyNames([sql, more])].sort(), ['limit', 'net', 'quantity', 'spent', 'unit_price', 'vat_rate'])
})

test('the money a view shows and a form takes', () => {
  const ts = `export const columns = [{ key: 'total', label: 'Total', kind: 'money' }, { key: 'title', kind: 'text' }]
export const fields = [{ name: 'limit', label: 'Limit', type: 'money' }]`
  assert.deepEqual([...shownMoney(ts, 'views.ts')].sort(), ['limit', 'total'])
})

const names = moneyNames(sql)

test('a Number() over an amount is refused, naming its line and the parser', () => {
  const found = floats('evolve.ts', `const a = 1\nconst price = Number(r.unit_price)\n`, names)
  assert.equal(found.length, 1)
  assert.equal(found[0].line, 2)
  assert.match(found[0].how, /^Number\(r\.unit_price\), over unit_price/)
  assert.match(found[0].fix, /whole\(r\.unit_price\)/)
})

test('a parseFloat over a rate is refused, and over anything else', () => {
  assert.equal(floats('forms.ts', `const rate = parseFloat(form.get('vat_rate'))`, names).length, 1)
  assert.equal(floats('forms.ts', `const x = Number.parseFloat(typed)`, names).length, 1)
})

test('a unary plus over a quantity, a string key and a form\'s field are refused', () => {
  assert.equal(floats('a.ts', `const q = +line.quantity`, names).length, 1)
  assert.equal(floats('a.ts', `const n = Number(rows[0]['l.vat_rate'])`, names).length, 1)
  assert.equal(floats('a.ts', `const n = Number(form.get('unit_price'))`, names).length, 1)
})

test('a Svelte file\'s script and markup are read', () => {
  const svelte = `<script lang="ts">\n  let { line } = $props()\n  const q = Number(line.quantity)\n</script>\n\n<p>{Number(line.vat_rate)}</p>\n`
  assert.deepEqual(floats('Lines.svelte', svelte, names).map((f) => f.line), [3, 6])
})

test('minor, decimal and whole pass, and so does a Number() over a count or an id', () => {
  const ok = `import { decimal, minor, whole } from '@cella/org-db'
const price = minor(String(form.get('unit_price')), currency)
const rate = decimal(String(form.get('vat_rate')), 2)
const net = whole(r.net)
const n = Number(r.n)
const id = Number(rows[0].id)
const sum = a + +b`
  assert.deepEqual(floats('handler.ts', ok, names), [])
})
