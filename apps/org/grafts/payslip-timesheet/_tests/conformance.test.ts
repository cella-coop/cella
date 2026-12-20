// Payslip-timesheet's conformance: every guard it registers is one its
// pg driver lists, here its one, SQL's alone, which says why; and so no
// rule judges a command no guard from rules runs (core db's suite). Its
// guards, SQL's alone, say their reason and their fix, and no rule's
// words could drift from theirs (core db's `unsaid`). A fixture log
// holding each of its domain events at every version replays through
// its upcaster chain into its evolve (core models' `replays`). Run by
// `cella test conformance payslip-timesheet`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { replays, type Written } from '@cella/org-models'
import { unheld, unlisted, unsaid } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Timed } from '../shared/models/index.ts'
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

test('every guard payslip-timesheet registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'payslip-timesheet'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('its guards are SQL\'s alone and it declares no rule, so no refusal of its says a rule\'s words to drift from', () => {
  assert.equal(rules.length, 0)
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// Payslip-timesheet's fixture log: each of its domain events at every
// version, from 1 to its latest, as the log wrote it.
const log: Written<Event>[] = [
  { v: 1, event: { type: 'timed', n: 1, month: '2026-10', payslips: [{ member: 'lea@test.example', minutes: 'ab' }, { member: 'tom@test.example', minutes: 'cd' }] } },
  { v: 1, event: { type: 'erased', n: 2, member: 'tom@test.example' } },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => evolve(m, e), new Map<string, Timed>())
  const timed = replays({ versions, upcasters, fold }, log)
  assert.deepEqual([...timed.values()], [
    { month: '2026-10', member: 'lea@test.example', minutes: { commitment: 'ab', n: 1 } },
    { month: '2026-10', member: 'tom@test.example', minutes: { commitment: null, n: 1 } },
  ])
})
