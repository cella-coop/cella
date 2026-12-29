import type { Db } from '@cella/org-db'
import { key, type Evolved, type Timed } from '../../../shared/models/evolve.ts'

const field = 'timesheet.entry.minutes'

// An entry's row as the fold writes it: every column but its body, its
// minutes as evolve holds them, the fold opening no commitment.
const written = ({ committed: _, ...t }: Timed) => t

// Each way `held`, rows by their key, differs from `want`, rows evolve
// made, named by `what`: a row on one side alone or one unlike its other.
function unlike(what: string, want: Map<string, Record<string, unknown>>, held: Map<string, Record<string, unknown>>): string[] {
  const differ: string[] = []
  for (const [k, w] of want) {
    const keys = Object.keys(w).sort()
    const row = held.get(k)
    const a = JSON.stringify(w, keys)
    const b = row ? JSON.stringify(row, keys) : 'nothing'
    if (a !== b) {
      differ.push(`${what} ${k}: evolved ${a}, folded ${b}`)
    }
  }
  for (const k of held.keys()) {
    if (!want.has(k)) {
      differ.push(`${what} ${k}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// entries and months `db`, a folded scope, holds differ from `state`,
// evolved from its log: an entry or a month on one side alone or one
// whose row is unlike its other, and a commitment to an entry's minutes
// the fold applied that evolve does not hold, or one evolve holds that
// the fold did not apply, an erasure taking it from both.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const { rows: entries } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT e.circle, e.id::text AS id, e.member, to_char(e.day, 'YYYY-MM-DD') AS day, e.minutes, e.billable, e.note
     FROM timesheet.entry e ORDER BY e.id`,
  )
  const { rows: months } = await db.query<Record<string, unknown> & { member: string; month: string; circle: string }>(
    `SELECT p.circle, p.member, p.month, to_char(p.submitted, 'YYYY-MM-DD') AS submitted,
       to_char(p.approved, 'YYYY-MM-DD') AS approved, p.approver
     FROM timesheet.period p ORDER BY p.member, p.month, p.circle`,
  )
  const differ = [
    ...unlike(
      'entry',
      new Map([...state.entries.values()].map((t) => [t.id, written(t)])),
      new Map(entries.map((r) => [r.id, r])),
    ),
    ...unlike('month', new Map([...state.months].map(([k, m]) => [k, { ...m }])), new Map(months.map((r) => [key(r), r]))),
  ]
  const made = new Set([...state.entries.values()].flatMap((t) => t.committed.map((c) => `${t.member} ${c.n} ${c.commitment}`)))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = $1`,
    [field],
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${field} ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${field} ${c}: evolved, and not folded`)
    }
  }
  return differ
}
