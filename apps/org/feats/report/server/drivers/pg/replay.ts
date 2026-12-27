import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// A JSON value as text, its keys in order at every depth, as two sides
// holding it alike print it alike: a definition the fold keeps as JSON
// whose keys jsonb ordered, and evolve as its entry keeps it.
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v ?? null)

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// reports `db`, a folded scope, holds differ from `state`, evolved from
// its log: a report on one side alone or one whose row is unlike its
// other, every column but its body and circle.
export async function against(db: Db, state: Map<string, Evolved>): Promise<string[]> {
  const { rows } = await db.query<Record<string, unknown> & { id: string }>(
    `SELECT r.id, r.title, r.caption, r.definition, r.owner, to_char(r.saved, 'YYYY-MM-DD') AS saved
     FROM report.report r ORDER BY r.id`,
  )
  const held = new Map(rows.map((r) => [r.id, r]))
  const differ: string[] = []
  for (const r of state.values()) {
    const want = canon(r)
    const row = held.get(r.id)
    const got = row ? canon(row) : 'nothing'
    if (want !== got) {
      differ.push(`${r.id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!state.has(id)) {
      differ.push(`${id}: folded, and evolved from no entry`)
    }
  }
  return differ
}
