import type { Db } from '@cella/org-db'
import type { Adoption } from '../../../shared/models/adoption.ts'

const columns = `t.id AS terms, t.policy, to_char(t."from", 'YYYY-MM-DD') AS "from", p.motion, d.title,
  to_char(d.closed, 'YYYY-MM-DD') AS closed, to_char(t.adopted, 'YYYY-MM-DD') AS adopted`
const from = `FROM account.adopted_terms t
  JOIN policy.policy p ON p.id = t.policy
  JOIN motion.docket d ON d.id = p.motion`

// The motion that adopted the rule each terms copy, or the terms each
// motion's rules made, for each of the ids it reads, in their order.
export async function adoptions(db: Db, by: 'terms' | 'motion', ids: readonly string[]): Promise<Adoption[][]> {
  const where = by === 'terms' ? 't.id' : 'p.motion'
  const { rows } = await db.query<Adoption>(`SELECT ${columns} ${from} WHERE ${where} = ANY($1::text[]) ORDER BY t."from" DESC`, [ids])
  return ids.map((id) => rows.filter((r) => r[by] === id))
}
