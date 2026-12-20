// Payslip-returns' conformance: every guard it registers is one its pg
// driver lists, here its one, SQL's alone, which says why; and so no
// rule judges a command no guard from rules runs (core db's suite). Its
// guards, SQL's alone, say their reason and their fix, and no rule's
// words could drift from theirs (core db's `unsaid`). Run by `cella
// test conformance payslip-returns`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { unheld, unlisted, unsaid } from '@cella/org-db'
import { rules } from '../shared/models/index.ts'
import { guards } from '../server/drivers/pg/rules.ts'

const dir = new URL('../server/drivers/pg/', import.meta.url)
const sql = readdirSync(dir)
  .filter((f) => f.endsWith('.sql'))
  .sort()
  .map((f) => readFileSync(new URL(f, dir), 'utf8'))
  .join('\n')

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('every guard payslip-returns registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'payslip-returns'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('its guards are SQL\'s alone and it declares no rule, so no refusal of its says a rule\'s words to drift from', () => {
  assert.equal(rules.length, 0)
  assert.deepEqual(unsaid(sql, rules, guards), [])
})
