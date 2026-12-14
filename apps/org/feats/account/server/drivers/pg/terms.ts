import { whole, type Db, type Read } from '@cella/org-db'
import type { Terms } from '../../../shared/models/terms.ts'

const columns = `t.id, t.policy, to_char(t."from", 'YYYY-MM-DD') AS "from", t.currency, cella.minor(t.share) AS share, t.minimum,
  t.instalments, t.delay, t.repayments, t.interest::float8 AS interest, to_char(t.adopted, 'YYYY-MM-DD') AS adopted`

// The statutes' capital clauses, the latest to apply first, each governing
// or replaced as its badge shows it.
export const terms: Read = {
  sql: `SELECT ${columns}, t.circle, CASE WHEN t.id = account.capital_for(cella.verdict_date()) THEN 'governing'
          WHEN t."from" > cella.verdict_date() THEN 'to apply' ELSE 'replaced' END AS state
        FROM account.terms t`,
  order: '"from" DESC, adopted DESC, id',
}

// The terms of the ids it reads, in their order.
export async function term(db: Db, ids: readonly string[]): Promise<Terms[]> {
  const { rows } = await db.query<Terms>(`SELECT ${columns} FROM account.terms t WHERE t.id = ANY($1::text[])`, [ids])
  // The share's value in minor units, read whole, never through a float.
  const by = new Map(rows.map((r) => [r.id, { ...r, share: whole(r.share) }]))
  return ids.flatMap((id) => by.get(id) ?? [])
}
