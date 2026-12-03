// Expense's rules against its guards: each guard's `WHEN`s are its rules,
// compiled by the pg driver, token for token and in order; and over
// generated states, the compiled SQL, run by Postgres, refuses and allows
// as `decide` does in TypeScript, by the same rule. Run by `cella test
// slice expense`.

import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import pg from 'pg'
import { day, decide } from '@cella/org-models'
import { rules, statuses, type Written } from '../shared/models/index.ts'
import { columns, guard } from '../server/drivers/pg/rules.ts'

const sql = readFileSync(new URL('../../sql/001-expense.sql', import.meta.url), 'utf8')

const ops = ['expense:expense:capture', 'expense:expense:submit', 'expense:expense:approve', 'expense:expense:refuse', 'expense:expense:reimburse']

const spaced = (s: string) => s.replace(/\s+/g, ' ').trim()

// The function guarding an op, by expense's rows of `cella.guard`.
const fn = (op: string) => {
  const m = sql.match(new RegExp(`\\('${op}', 'expense\\.(\\w+)\\(jsonb\\)', 'expense'\\)`))
  assert.ok(m, `no guard on ${op}`)
  return m[1]
}

// A guard's `WHEN`s, in order, as its migration writes them: those of
// the CASE it selects, not of what it selects from.
const whens = (name: string) => {
  const body = sql.match(new RegExp(`CREATE FUNCTION expense\\.${name}\\(payload jsonb\\)[\\s\\S]*?BEGIN ATOMIC\\s+SELECT CASE([\\s\\S]*?)\\n  END\\n  FROM`))
  assert.ok(body, `no function expense.${name}`)
  return [...body[1].matchAll(/\bWHEN\b([\s\S]*?)\bTHEN\b/g)].map((w) => spaced(w[1]))
}

test('each guard\'s WHENs are its rules, compiled, in order', () => {
  for (const op of ops) {
    assert.deepEqual(guard(op).map(spaced), whens(fn(op)), op)
  }
})

test('every rule judges an op some guard runs', () => {
  for (const r of rules) {
    assert.ok(r.on.every((op) => ops.includes(op)), r.refuse.reason)
  }
})

// A seeded generator, so a failure replays.
const random = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

const days = ['2026-10-23', '2026-10-24', '2026-10-25'].map(day)
const people = ['sofia@lanterne.example', 'hugo@lanterne.example']

// States near one the op's guard lets stand, each field changed now and
// then, so both ways are reached and every rule is the first to refuse
// some of them.
const states = (op: string, n: number): Written[] => {
  const r = random(op.length * 7919 + n)
  const pick = <T>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]
  const [sofia, hugo] = people
  const to = op === 'expense:expense:refuse' ? 'refused' : 'approved'
  const status = { capture: 'draft', submit: 'submitted', approve: 'approved', refuse: 'refused', reimburse: 'reimbursed' }[op.split(':')[2]] as Written['status']
  const decided = op.endsWith('approve') || op.endsWith('refuse') || op.endsWith('reimburse')
  const fitting: Written = {
    id: 'ex-0001',
    member: sofia,
    day: day('2026-10-23'),
    status,
    submitted: status === 'draft' ? null : day('2026-10-24'),
    decided: decided ? day('2026-10-24') : null,
    decider: decided ? hugo : null,
    reimbursed: status === 'reimbursed' ? day('2026-10-24') : null,
    currency: 'EUR',
    total: 18000,
    paid: 'EUR',
    amount: 18000,
    to,
    actor: decided ? hugo : sofia,
    today: day('2026-10-24'),
  }
  const others: { [K in keyof Written]?: readonly Written[K][] } = {
    member: people,
    day: days,
    status: statuses,
    submitted: [null, ...days],
    decided: [null, ...days],
    decider: [null, ...people],
    reimbursed: [null, ...days],
    total: [18000, 15000],
    paid: ['EUR', 'ISK'],
    amount: [null, 18000, 15000],
    actor: [null, ...people],
  }
  return Array.from({ length: n }, () => {
    if (r() < 0.1) {
      return { ...fitting, id: null, member: null, day: null, status: null, submitted: null, decided: null, decider: null, reimbursed: null, currency: null, total: null }
    }
    const s: Record<string, unknown> = { ...fitting }
    for (const [k, xs] of Object.entries(others)) {
      if (r() < 0.2) {
        s[k] = pick(xs as unknown[])
      }
    }
    return s as unknown as Written
  })
}

// The same columns, read from a generated row `j` in place of the
// expense, the payload and the notary.
const generated = Object.fromEntries(Object.keys(columns).map((k) => [k, { ...columns[k as keyof Written], sql: `j."${k}"` }])) as typeof columns

const db = new pg.Client()

before(async () => {
  await db.connect()
})

after(async () => {
  await db.end()
})

test('over generated states, the compiled SQL refuses and allows as decide does, by the same rule', async () => {
  for (const op of ops) {
    const judged = states(op, 400)
    const mine = rules.filter((r) => r.on.includes(op))
    const cases = guard(op, generated).map((w, i) => `WHEN ${w} THEN ${i}`).join(' ')
    const { rows } = await db.query<{ n: number; r: number | null }>(
      `SELECT j.n, CASE ${cases} END AS r
       FROM jsonb_to_recordset($1) AS j(n int, id text, member text, day date, status text, submitted date, decided date,
         decider text, reimbursed date, currency text, total bigint, paid text, amount bigint, "to" text, actor text, today date)
       ORDER BY j.n`,
      [JSON.stringify(judged.map((s, n) => ({ n, ...s })))],
    )
    const firsts = new Set<number | null>()
    for (const { n, r } of rows) {
      const ts = decide(rules, op, judged[n])
      assert.equal(ts ? mine.indexOf(ts) : null, r, `${op} over ${JSON.stringify(judged[n])}`)
      firsts.add(r)
    }
    // Both ways are reached, and every rule on the op refuses first some.
    assert.deepEqual([...firsts].sort(), [...mine.keys(), null].sort(), `${op}: the first refusals reached`)
  }
})
