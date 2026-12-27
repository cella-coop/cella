import { whole, type Db } from '@cella/org-db'
import type { Evolved, Journal } from '../../../shared/models/evolve.ts'

// An entry as the fold writes it: every column but its receipt, body and
// circle, its lines in order, a person's figure with no amount.
const written = (e: Evolved) => ({
  ...e,
  lines: e.lines.map((l) => ({ ...l, amount: typeof l.amount === 'number' ? l.amount : null })),
})

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// journal `db`, a folded scope, holds differs from `state`, evolved from
// its log: an entry on one side alone or one whose row or lines are
// unlike its other, the journal's counter at another number, and a
// commitment to a person's figure the fold applied that evolve does not
// hold, or one evolve holds that the fold did not apply, an erasure
// taking it from both.
export async function against(db: Db, state: Journal): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date, e.label, e.corrects, e.currency
     FROM transaction.entry e ORDER BY e.id`,
  )
  const { rows: booked } = await db.query<Record<string, unknown> & { entry: string }>(
    `SELECT l.entry, l.n, l.account, l.side, cella.minor(l.amount) AS amount, l.person
     FROM transaction.line l ORDER BY l.entry, l.n`,
  )
  const lines = new Map<string, Record<string, unknown>[]>()
  for (const { entry, ...l } of booked) {
    lines.set(entry, [...(lines.get(entry) ?? []), { ...l, amount: whole(l.amount, true) }])
  }
  const held = new Map(rows.map((r) => [r.id, { ...r, lines: lines.get(r.id) ?? [] }]))
  const differ: string[] = []
  for (const e of state.entries.values()) {
    const keys = [...new Set([...Object.keys(written(e)), 'n', 'account', 'side', 'amount', 'person'])].sort()
    const want = JSON.stringify(written(e), keys)
    const row = held.get(e.id)
    const got = row ? JSON.stringify(row, keys) : 'nothing'
    if (want !== got) {
      differ.push(`${e.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.entries.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  const { rows: counter } = await db.query<{ last: number }>('SELECT last FROM transaction.journal')
  if (counter.length !== 1) {
    differ.push(`journal: folded ${counter.length} counter rows, not one`)
  } else if (counter[0].last !== state.last) {
    differ.push(`journal: evolved its last entry ${state.last}, folded ${counter[0].last}`)
  }
  const made = new Set(state.commitments.map((k) => `transaction.line.amount ${k.subject} ${k.n} ${k.commitment}`))
  const { rows: applied } = await db.query<{ c: string }>(
    `SELECT field || ' ' || subject || ' ' || n || ' ' || encode(commitment, 'hex') AS c FROM cella.commitment WHERE field = 'transaction.line.amount'`,
  )
  const folded = new Set(applied.map((r) => r.c))
  for (const c of folded) {
    if (!made.has(c)) {
      differ.push(`commitment ${c}: folded, and evolved from no entry`)
    }
  }
  for (const c of made) {
    if (!folded.has(c)) {
      differ.push(`commitment ${c}: evolved, and not folded`)
    }
  }
  return differ
}
