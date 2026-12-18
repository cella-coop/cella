// Report's conformance: every guard it registers is one its pg driver
// lists, from its rules or SQL's alone; each guard's WHENs are its rules,
// compiled, token for token and in order, and each THEN its rule's words;
// and over generated states, the compiled SQL, run by Postgres, refuses
// and allows as `decide` does in TypeScript, by the same rule and in the
// same words (core db's suite); and a fixture log
// holding each of its domain events at every version replays through its
// upcaster chain into its evolve (core models' `replays`). Run by `cella
// test conformance report`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'
import { day, replays, type Written } from '@cella/org-models'
import { caseWhens, disagreeing, judging, seedOf, unheld, unlisted, unsaid, vary } from '@cella/org-db'
import { evolve, rules, upcasters, versions, type Event, type Evolved, type Saving } from '../shared/models/index.ts'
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

test('every guard report registers is listed, from rules or sqlOnly', async () => {
  const { rows } = await db.query<{ op: string; fn: string }>(`SELECT op, fn::text AS fn FROM cella.guard WHERE owner = 'report'`)
  assert.deepEqual(unlisted(rows, guards), [])
})

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  assert.deepEqual(unheld(sql, rules, guards), [])
})

test('each guard\'s THENs are its rules\' words, so a refusal reads the same in the preview and from the notary', () => {
  assert.deepEqual(unsaid(sql, rules, guards), [])
})

// What a definition reads from is JSON, which its guard compares as jsonb
// by a sqlOnly rule: one JSON has many texts, `{ }` as `{}`. The save
// guard refuses a report reading from an empty object however it is
// written, and lets one reading a view stand.
test('what a definition reads from, the guard compares as jsonb', async () => {
  const at = rules.flatMap((r, i) => ('sqlOnly' in r ? [i] : []))
  const written = caseWhens(sql, 'report.saves') ?? []
  assert.deepEqual(at.map((i) => written[i]), ['(r.definition -> \'from\')::jsonb = \'{}\'::jsonb'])
  const saves = async (from: string) => {
    await db.query(
      `INSERT INTO report.report (id, title, definition, owner, saved) VALUES ('reads-from', 'Reads from', $1::json, $2, cella.verdict_date())
       ON CONFLICT (id) DO UPDATE SET definition = excluded.definition`,
      [`{"from": ${from}}`, sofia],
    )
    return judging(db, 'report.saves', sofia, { report: 'reads-from' })
  }
  await db.query('BEGIN')
  try {
    assert.equal(await saves('{ }'), 'reads-from reads no view. Read at least one view.')
    assert.equal(await saves('{}'), 'reads-from reads no view. Read at least one view.')
    assert.equal(await saves('{"view": "hours"}'), null)
  } finally {
    await db.query('ROLLBACK')
  }
})

const [sofia, hugo] = ['sofia@lanterne.example', 'hugo@lanterne.example']
const today = day('2026-10-24')

// States near one each command's guard lets stand: a member's own report,
// saved by them today, reading a view.
const fitting: Saving = {
  named: 'hours-by-project',
  drawn: null,
  id: 'hours-by-project',
  owner: sofia,
  saved: today,
  reads: 'object',
  actor: sofia,
  today,
}
const near: Record<string, Parameters<typeof vary<Saving>>[0]> = {
  'report:report:save': {
    fitting,
    others: {
      named: [null, 'income'],
      drawn: ['income'],
      owner: [hugo],
      actor: [null, hugo],
      saved: [day('2026-10-23')],
      reads: [null, 'array', 'string'],
    },
    absent: { id: null, owner: null, saved: null, reads: null },
  },
}

const states = (op: string) => vary(near[op], 400, seedOf(op))

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule and in the same words', async () => {
  for (const g of guards) {
    assert.deepEqual(await disagreeing(db, rules, g, states), [], g.fn)
  }
})

// Each domain event at every version, v1 for each today, on one report:
// saved by sofia, saved again by her, and hugo's save of the same id,
// which its own owner's row keeps.
const log: Written<Event>[] = [
  {
    v: 1,
    event: {
      type: 'saved',
      n: 1,
      report: { id: 'rp-1', title: 'Hours by project', caption: 'Hours logged by project', definition: { view: 'hours' }, owner: sofia, saved: today },
    },
  },
  {
    v: 1,
    event: {
      type: 'saved',
      n: 2,
      report: {
        id: 'rp-1',
        title: 'Hours by project, revised',
        caption: 'Hours logged by project',
        definition: { view: 'hours' },
        owner: sofia,
        saved: day('2026-10-25'),
      },
    },
  },
  {
    v: 1,
    event: { type: 'saved', n: 3, report: { id: 'rp-1', title: 'Hacked', caption: '', definition: {}, owner: hugo, saved: today } },
  },
]

test('its fixture log replays through every upcaster chain into evolve', () => {
  const fold = (events: readonly Event[]) => events.reduce((m, e) => m.set(e.report.id, evolve(m.get(e.report.id) ?? null, e)), new Map<string, Evolved>())
  const reports = replays({ versions, upcasters, fold }, log)
  assert.equal(reports.get('rp-1')?.title, 'Hours by project, revised')
  assert.equal(reports.get('rp-1')?.owner, sofia)
})
