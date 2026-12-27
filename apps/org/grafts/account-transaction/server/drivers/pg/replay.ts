import type { Db } from '@cella/org-db'
import type { Carry } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// carries `state`, evolved from a log, differ from what `db`, its folded
// scope, holds of them, the graft holding no table of its own: a carry's
// entry not in the journal, or on another day, and an account it opened
// not in the chart, or of another kind than its class makes it. Where
// `only` names entries, those alone.
export async function against(db: Db, state: Map<string, Carry>, only?: string[]): Promise<string[]> {
  const carries = [...state.values()].filter((c) => !only || only.includes(c.entry))
  const { rows: entries } = await db.query<{ id: string; date: string }>(
    `SELECT e.id, to_char(e.date, 'YYYY-MM-DD') AS date FROM transaction.entries e WHERE e.id = ANY($1)`,
    [carries.map((c) => c.entry)],
  )
  const { rows: accounts } = await db.query<{ code: string; kind: string | null; of: string | null }>(
    `SELECT o.code, a.kind, account.kind_of(o.code) AS of FROM unnest($1::text[]) o (code) LEFT JOIN account.accounts a ON a.code = o.code`,
    [carries.flatMap((c) => c.opened)],
  )
  const dated = new Map(entries.map((e) => [e.id, e.date]))
  const charted = new Map(accounts.map((a) => [a.code, a]))
  const differ: string[] = []
  for (const c of carries) {
    const date = dated.get(c.entry)
    if (date === undefined) {
      differ.push(`carry ${c.entry}: evolved on ${c.date}, and not folded into the journal`)
    } else if (date !== c.date) {
      differ.push(`carry ${c.entry}: evolved on ${c.date}, folded on ${date}`)
    }
    for (const code of c.opened) {
      const a = charted.get(code)
      if (!a?.kind) {
        differ.push(`carry ${c.entry}: evolved opening ${code}, and not folded into the chart`)
      } else if (a.kind !== a.of) {
        differ.push(`carry ${c.entry}: evolved opening ${code}, folded as ${a.kind}, not the ${a.of ?? 'no'} kind its class makes it`)
      }
    }
  }
  return differ
}
