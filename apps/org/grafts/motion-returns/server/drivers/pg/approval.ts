import { numbered, type Db } from '@cella/org-db'
import type { Approval } from '../../../shared/models/approval.ts'

const columns = `a.distribution AS id, a.distribution, l.year, a.motion, d.title, to_char(d.closed, 'YYYY-MM-DD') AS closed,
  to_char(l.approved, 'YYYY-MM-DD') AS approved`
const from = `FROM motion_returns.approval a
  JOIN returns.distribution l ON l.id = a.distribution
  JOIN motion.motion d ON d.id = a.motion`

// The motions approving each distribution, or the distributions each
// motion approves, for each of the ids it reads, in their order.
export async function approvals(db: Db, by: 'distribution' | 'motion', ids: readonly string[]): Promise<Approval[][]> {
  const where = by === 'distribution' ? 'a.distribution' : 'a.motion'
  const { rows } = await db.query<Approval>(`SELECT ${columns} ${from} WHERE ${where} = ANY($1::text[]) ORDER BY l.year DESC, d.proposed DESC, ${numbered('d.id', 'DESC')}`, [ids])
  return ids.map((id) => rows.filter((r) => r[by] === id))
}

// The drafted distributions a new motion may move to approve, as its
// New form offers them.
export async function drafts(db: Db): Promise<{ value: string; label: string }[]> {
  const { rows } = await db.query<{ value: string; label: string }>(
    `SELECT l.id AS value, l.year || ' distribution' AS label FROM returns.distribution l WHERE l.approved IS NULL ORDER BY l.year`,
  )
  return rows
}
