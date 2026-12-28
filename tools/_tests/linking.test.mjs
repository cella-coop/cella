// The rule "No graft only links a record to a file" (tools/linking.mjs):
// a graft like employment-file was, every op attaching and its SQL making
// no function but its guard and its fold, is refused; expense-file, which
// carries expense's capture, and file-membership, which opens files by a
// power, pass. Run by `cella test tools`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { linksOnly, opsOf } from '../linking.mjs'

const actions = (...ops) => `export const actions = {\n${ops.map((op) => `  '${op}': confluent({ power: 'x' }),`).join('\n')}\n} satisfies Commands`
const guard = (schema) => `CREATE FUNCTION ${schema}.files(payload jsonb) RETURNS text LANGUAGE sql STABLE BEGIN ATOMIC SELECT NULL; END;
INSERT INTO cella.guard (op, fn, owner) VALUES ('x:y:attach', '${schema}.files(jsonb)', 'x');`
const fold = (schema) => `CREATE FUNCTION ${schema}.fold_attach(entry jsonb) RETURNS void LANGUAGE plpgsql AS $$ BEGIN END $$;
SELECT cella.lets_fold('x:y:attach', 1, '${schema}.fold_attach(jsonb)', 'x');`

test('a graft joining file that only links a record to a file is refused', () => {
  const reason = linksOnly({ name: 'employment-file', ops: opsOf(actions('employment-file:worker:attach')), sql: guard('employment_file') + fold('employment_file') })
  assert.match(reason ?? '', /^employment-file: only links a record to a file/)
})

test('a graft carrying another write beside its attach passes', () => {
  const ops = opsOf(actions('expense-file:expense:attach'))
  const sql = guard('expense_file') + fold('expense_file') + `\nINSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:capture', 'expense_file.attaches(jsonb)', 'expense-file');`
  assert.equal(linksOnly({ name: 'expense-file', ops: [...ops, 'expense:expense:capture'], sql }), null)
})

test('a graft whose SQL makes a function of its own beyond its guards and folds passes', () => {
  const sql = guard('file_membership') + fold('file_membership') + '\nCREATE FUNCTION file_membership.opens(id text, actor text) RETURNS boolean LANGUAGE sql STABLE BEGIN ATOMIC SELECT true; END;'
  assert.equal(linksOnly({ name: 'file-membership', ops: opsOf(actions('file-membership:member:attach')), sql }), null)
})

test('the ops a graft carries are read from its parsed SQL: one in a comment is none', () => {
  const hidden = "\n/* INSERT INTO cella.guard (op, fn, owner) VALUES ('expense:expense:capture', 'employment_file.files(jsonb)', 'x'); */"
  const reason = linksOnly({ name: 'employment-file', ops: opsOf(actions('employment-file:worker:attach')), sql: [guard('employment_file'), fold('employment_file') + hidden] })
  assert.match(reason ?? '', /^employment-file: only links a record to a file/)
})

test('a graft not joining file is no concern of the rule', () => {
  assert.equal(linksOnly({ name: 'expense-project', ops: ['expense-project:expense:attach'], sql: '' }), null)
})
