import type { Db } from '@cella/org-db'
import type { Ceiling } from '../../../shared/models/ceiling.ts'

// Each distribution's year's rate and art. 14's ceiling at the assembly
// that approves it, the year after, for each of the distributions it
// reads, in their order: its year through returns' `returns.booked`, the
// rate by `account_returns.rate` and the ceiling by account's
// `account.ceiling`, in one query. One the reader cannot read, or that is
// not there, is null.
export async function ceilings(db: Db, distributions: readonly string[]): Promise<(Ceiling | null)[]> {
  const { rows } = await db.query<Ceiling & { distribution: string }>(
    `SELECT d.id AS distribution, d.year, trim_scale(account_returns.rate(d.year))::text AS rate, d.year + 1 AS assembly,
       c.ceiling::text AS ceiling, trim_scale(trunc(c.ceiling, 2))::text AS shown, c.missing
     FROM returns.booked d CROSS JOIN LATERAL account.ceiling(d.year + 1) c
     WHERE d.id = ANY($1::text[])`,
    [distributions],
  )
  const by = new Map(rows.map(({ distribution, ...r }) => [distribution, r]))
  return distributions.map((id) => by.get(id) ?? null)
}
