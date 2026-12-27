import type { Db } from '@cella/org-db'
import type { Opened } from '../../../shared/models/path.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// candidacies `db`, a folded scope, holds differ from `state`, evolved
// from its log: a worker's candidacy on one side alone, or another on its
// other, by its span, shares or day opened. Every column but a
// candidacy's circle. Where `only` names workers, those alone.
export async function against(db: Db, state: Map<string, Opened>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Opened>(
    `SELECT worker, to_char("from", 'YYYY-MM-DD') AS "from", to_char("to", 'YYYY-MM-DD') AS "to", shares, to_char(opened, 'YYYY-MM-DD') AS opened
     FROM employment_membership.candidacy WHERE $1::text[] IS NULL OR worker = ANY($1) ORDER BY worker`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.worker, r]))
  const said = (c: Opened) => `from ${c.from} to ${c.to}, ${c.shares} shares, opened ${c.opened}`
  const differ: string[] = []
  for (const c of [...state.values()].filter((c) => !only || only.includes(c.worker))) {
    const row = held.get(c.worker)
    if (!row) {
      differ.push(`candidacy ${c.worker}: evolved ${said(c)}, and not folded`)
    } else if (said(row) !== said(c)) {
      differ.push(`candidacy ${c.worker}: evolved ${said(c)}, folded ${said(row)}`)
    }
  }
  for (const worker of held.keys()) {
    if (!state.has(worker)) {
      differ.push(`candidacy ${worker}: folded, and evolved from no entry`)
    }
  }
  return differ
}
