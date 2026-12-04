import { decide, fieldOf, Term, type Lifecycle } from '@cella/org-models'
import { compiled } from './rules.ts'
import { spaced } from './conformance.ts'
import type { Db } from './index.ts'

// A lifecycle's SQL, as the pg driver writes it (architecture.md,
// "Lifecycles"), and what holds it to the lifecycle: the column's CHECK,
// its statuses in order, compiled as a rule's `in` is; and the
// transition its trigger refuses outside, one pair per status a move
// leads from, in the moves' order. A move's other rule, over the record
// as the write leaves it, is a guard's `WHEN`, which the guards'
// conformance holds.

const literal = (v: string) => `'${v.replaceAll("'", "''")}'`

export function lifecycleSql(l: Lifecycle, rows: { old: string; new: string } = { old: 'OLD', new: 'NEW' }) {
  const field = fieldOf(l)
  const values = l.states.map((s) => s.value)
  const pairs = [
    ...new Set(Object.values(l.moves).flatMap((m) => m.from.map((f) => `(${literal(f)}, ${literal(m.to)})`))),
  ]
  return {
    // What its CHECK holds, `status IN ('recorded', 'approved', 'paid')`.
    check: compiled(new Term({ kind: 'field', name: field }).in(values).expr, { [field]: { sql: field, notNull: true } }),
    // Under what its trigger refuses an update of the status.
    moves: `(${rows.old}.${field}, ${rows.new}.${field}) NOT IN (${pairs.join(', ')})`,
  }
}

// What of a lifecycle's SQL its slice's migrations `sql` do not write,
// token for token: the CHECK on its column, and its trigger's transition.
export function lifecycleUnheld(sql: string, l: Lifecycle): string[] {
  const { check, moves } = lifecycleSql(l)
  const text = spaced(sql)
  return [
    ...(text.includes(`CHECK (${check})`) ? [] : [`no migration holds ${l.column} by CHECK (${check})`]),
    ...(text.includes(moves) ? [] : [`no migration's trigger refuses a move of ${l.column} by ${moves}`]),
  ]
}

// Where Postgres and the lifecycle judge a status apart: over every pair
// of the statuses it declares, and one it does not, the CHECK fits the
// status the write leaves as the lifecycle declares it, and the trigger's
// transition lets the pair stand where some move's `before` rule lets
// the record stand and leads to the status it leaves.
export async function lifecycleDisagreeing(db: Db, l: Lifecycle): Promise<string[]> {
  const field = fieldOf(l)
  const values = [...l.states.map((s) => s.value), 'undeclared']
  const pairs = values.flatMap((o) => values.map((n) => ({ o, n })))
  const { check, moves } = lifecycleSql(l, { old: 'o', new: 'n' })
  const { rows } = await db.query<{ i: number; fits: boolean; moves: boolean }>(
    `SELECT j.i, (SELECT ${check} FROM (SELECT j.n AS ${field}) c) AS fits, NOT (${moves}) AS moves
     FROM jsonb_to_recordset($1) AS j(i int, o text, n text), LATERAL (SELECT j.o AS ${field}) o, LATERAL (SELECT j.n AS ${field}) n
     ORDER BY j.i`,
    [JSON.stringify(pairs.map((p, i) => ({ i, ...p })))],
  )
  const problems: string[] = []
  for (const { i, fits, moves: stands } of rows) {
    const { o, n } = pairs[i]
    const declared = values.indexOf(n) < l.states.length
    if (fits !== declared) {
      problems.push(`${l.column}: its CHECK ${fits ? 'fits' : 'refuses'} ${n}, which the lifecycle ${declared ? 'declares' : 'does not declare'}`)
    }
    const moved = Object.entries(l.moves).some(([op, m]) => m.to === n && decide(l.before, op, { [field]: o }) === null)
    if (stands !== moved) {
      problems.push(`${l.column}: its trigger ${stands ? 'lets' : 'refuses'} ${o} to ${n}, which the lifecycle's moves ${moved ? 'let' : 'refuse'}`)
    }
  }
  return problems
}
