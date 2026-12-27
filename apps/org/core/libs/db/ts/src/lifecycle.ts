import { decide, fieldOf, Term, type Declaration } from '@cella/org-models'
import { compiled } from './rules.ts'
import { spaced } from './conformance.ts'
import type { Db } from './index.ts'

// A lifecycle's SQL, as the pg driver writes it (architecture/record-changes.md,
// "Lifecycles"), and what holds it to the lifecycle: the column's CHECK,
// its statuses in order, compiled as a rule's `in` is; and the
// transition its trigger refuses outside, one pair per status a move
// leads from, in the moves' order, then one per status edited in place,
// from it to itself. A move's other rule, over the record as the write
// leaves it, is a guard's `WHEN`, which the guards' conformance holds.

const literal = (v: string) => `'${v.replaceAll("'", "''")}'`

export function lifecycleSql(l: Declaration) {
  const field = fieldOf(l)
  const values = l.states.map((s) => s.value)
  const pairs = [
    ...new Set([
      ...Object.values(l.moves).flatMap((m) => m.from.map((f) => [f, m.to])),
      ...l.editable.map((e) => [e, e]),
    ].map(([f, t]) => `(${literal(f)}, ${literal(t)})`)),
  ]
  if (!pairs.length) {
    throw new Error(`${l.column} declares no move, and its trigger would refuse outside none`)
  }
  return {
    // What its CHECK holds, `status IN ('recorded', 'approved', 'paid')`.
    check: compiled(new Term({ kind: 'field', name: field }).in(values).expr, { [field]: { sql: field, notNull: true } }),
    // Under what its trigger refuses an update of the status.
    moves: `(OLD.${field}, NEW.${field}) NOT IN (${pairs.join(', ')})`,
  }
}

// What of a lifecycle's SQL its slice's migrations `sql` do not write,
// token for token: the CHECK on its column, and its trigger's transition.
export function lifecycleUnheld(sql: string, l: Declaration): string[] {
  const { check, moves } = lifecycleSql(l)
  const text = spaced(sql)
  return [
    ...(text.includes(`CHECK (${check})`) ? [] : [`no migration holds ${l.column} by CHECK (${check})`]),
    ...(text.includes(moves) ? [] : [`no migration's trigger refuses a move of ${l.column} by ${moves}`]),
  ]
}

// The table a lifecycle's column is in, as the database holds it, and
// how its conformance makes a row of it: `table` schema-qualified, its
// key column, and `row`, a row in a status, each other field as a record
// in that status holds it, so that no constraint but the lifecycle's
// refuses it, and rows in two statuses alike but in what a move sets.
export interface Installed {
  table: string
  key: string
  row(status: string): Record<string, unknown>
}

// A status no lifecycle among `values` declares.
export const undeclared = (values: readonly string[]): string => {
  let v = 'undeclared'
  while (values.includes(v)) {
    v = `${v}-`
  }
  return v
}

interface Tried {
  rows?: number
  error?: { message: string; code?: string; constraint?: string; where?: string }
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`

// Where the database, as installed, and the lifecycle judge a status
// apart, inside the caller's transaction, each probe under a savepoint
// it rolls back to: the CHECK over the status column alone lists the
// statuses the lifecycle declares, and no other; a row in each declared
// status is inserted, and one in a status none declares is refused by
// that CHECK; and from a row in each declared status, an update to each
// status, declared or not, stands where some move's `before` rule lets
// the record stand and leads to it, or it stays in a status edited in
// place, moving that one row there, and is refused otherwise, by a
// trigger where it leads to a declared status.
export async function lifecycleDisagreeing(db: Db, l: Declaration, at: Installed): Promise<string[]> {
  const field = fieldOf(l)
  const values = l.states.map((s) => s.value)
  const none = undeclared(values)
  const problems: string[] = []
  // A statement under a savepoint of its own: what it made, or the
  // error it was refused with, the transaction going on either way.
  const tried = async (sql: string, params: unknown[]): Promise<Tried> => {
    await db.query('SAVEPOINT lifecycle_try')
    try {
      const { rowCount } = await db.query(sql, params)
      await db.query('RELEASE SAVEPOINT lifecycle_try')
      return { rows: rowCount ?? 0 }
    } catch (e) {
      await db.query('ROLLBACK TO SAVEPOINT lifecycle_try')
      await db.query('RELEASE SAVEPOINT lifecycle_try')
      return { error: e as Tried['error'] }
    }
  }
  // A probe, all it wrote rolled back after.
  const probe = async (fn: () => Promise<void>) => {
    await db.query('SAVEPOINT lifecycle_probe')
    try {
      await fn()
    } finally {
      await db.query('ROLLBACK TO SAVEPOINT lifecycle_probe')
      await db.query('RELEASE SAVEPOINT lifecycle_probe')
    }
  }
  const insert = (row: Record<string, unknown>) => {
    const cols = Object.keys(row)
    return tried(`INSERT INTO ${at.table} (${cols.map(quoted).join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row))
  }
  const update = (id: unknown, row: Record<string, unknown>) => {
    const cols = Object.keys(row).filter((c) => c !== at.key)
    return tried(
      `UPDATE ${at.table} SET ${cols.map((c, i) => `${quoted(c)} = $${i + 2}`).join(', ')} WHERE ${quoted(at.key)} = $1`,
      [id, ...cols.map((c) => row[c])],
    )
  }

  // The CHECKs over the status column alone, and what each lists.
  const { rows: checks } = await db.query<{ name: string; def: string }>(
    `SELECT c.conname AS name, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c
     WHERE c.conrelid = $1::regclass AND c.contype = 'c'
       AND c.conkey = ARRAY[(SELECT attnum FROM pg_attribute WHERE attrelid = $1::regclass AND attname = $2)]::int2[]`,
    [at.table, field],
  )
  if (checks.length !== 1) {
    problems.push(`${l.column}: ${checks.length} CHECKs over the status alone, not one`)
  }
  for (const { name, def } of checks) {
    const listed = [...def.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replaceAll("''", "'"))
    if (JSON.stringify(listed) !== JSON.stringify(values)) {
      problems.push(`${l.column}: its CHECK ${name} lists ${listed.join(', ')}, not the lifecycle's ${values.join(', ')}`)
    }
  }

  for (const v of [...values, none]) {
    const declared = v !== none
    await probe(async () => {
      const made = await insert(at.row(v))
      if (declared && made.error) {
        problems.push(`${l.column}: a row ${v} is refused, which the lifecycle declares: ${made.error.message}`)
      } else if (declared && made.rows !== 1) {
        problems.push(`${l.column}: inserting a row ${v} made ${made.rows} rows`)
      } else if (!declared && !made.error) {
        problems.push(`${l.column}: a row ${v} is let stand, which the lifecycle does not declare`)
      } else if (!declared && !(made.error?.code === '23514' && checks.some((c) => c.name === made.error?.constraint))) {
        problems.push(`${l.column}: a row ${v} is refused, but not by its CHECK over the status: ${made.error?.message}`)
      }
    })
  }

  for (const o of values) {
    for (const n of [...values, none]) {
      await probe(async () => {
        const from = at.row(o)
        if ((await insert(from)).error) {
          // Named above, where the row is refused.
          return
        }
        const moved = await update(from[at.key], at.row(n))
        const lets =
          (o === n && l.editable.includes(o)) ||
          Object.entries(l.moves).some(([op, m]) => m.to === n && decide(l.before, op, { [field]: o }) === null)
        if (lets && moved.error) {
          problems.push(`${l.column}: ${o} to ${n} is refused, which the lifecycle's moves let: ${moved.error.message}`)
        } else if (lets) {
          const { rows } = await db.query<{ status: string }>(`SELECT ${quoted(field)} AS status FROM ${at.table} WHERE ${quoted(at.key)} = $1`, [from[at.key]])
          if (moved.rows !== 1 || rows.length !== 1 || rows[0].status !== n) {
            problems.push(`${l.column}: ${o} to ${n} updated ${moved.rows} rows, leaving ${rows.map((r) => r.status).join(', ') || 'none'}`)
          }
        } else if (!moved.error) {
          problems.push(`${l.column}: ${o} to ${n} is let stand, which the lifecycle's moves refuse`)
        } else if (n !== none && !moved.error.where?.includes('PL/pgSQL function')) {
          problems.push(`${l.column}: ${o} to ${n} is refused, but by no trigger: ${moved.error.message}`)
        }
      })
    }
  }
  return problems
}
