import { whole, type Db, type Read } from '@cella/org-db'
import type { Detail, Distribution, Share } from '../../../shared/models/distribution.ts'

const columns = `d.id, d.year, d.currency, cella.minor(d.surplus) AS surplus, d.basis,
  to_char(d.approved, 'YYYY-MM-DD') AS approved, to_char(d.distributed, 'YYYY-MM-DD') AS distributed,
  returns.share_of(d.id, 'work') AS work, returns.share_of(d.id, 'legal') AS legal,
  returns.share_of(d.id, 'development') AS development, returns.share_of(d.id, 'interest') AS interest`

// A distribution's figures as SQL gives them, minor units as text, read
// whole, never through a float.
const figures = (d: Distribution): Distribution => ({
  ...d,
  surplus: whole(d.surplus),
  work: whole(d.work),
  legal: whole(d.legal),
  development: whole(d.development),
  interest: whole(d.interest),
})

// The distributions as the collection lists them, the latest year first,
// each drafted, approved or distributed as its badge shows it.
export const years: Read = {
  sql: `SELECT ${columns}, d.circle,
          CASE WHEN d.distributed IS NOT NULL THEN 'distributed' WHEN d.approved IS NOT NULL THEN 'approved' ELSE 'draft' END AS state
        FROM returns.distribution d`,
  order: 'year DESC',
}

// Each year's distribution and its split, the latest year first.
export async function distributions(db: Db): Promise<Distribution[]> {
  const { rows } = await db.query<Distribution>(`SELECT ${columns} FROM returns.distribution d ORDER BY d.year DESC`)
  return rows.map(figures)
}

export async function distribution(db: Db, id: string): Promise<Detail | null> {
  const { rows } = await db.query<Distribution>(`SELECT ${columns} FROM returns.distribution d WHERE d.id = $1`, [id])
  if (!rows[0]) {
    return null
  }
  const shares = await db.query<Share>(
    `SELECT kind AS id, kind, percent::float8 AS percent, cella.minor(amount) AS amount
     FROM returns.share WHERE distribution = $1
     ORDER BY array_position(ARRAY['work', 'legal', 'development', 'interest'], kind)`,
    [id],
  )
  return { ...figures(rows[0]), shares: shares.rows.map((s) => ({ ...s, amount: whole(s.amount) })) }
}
