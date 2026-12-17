import { whole, type Db } from '@cella/org-db'

export interface Part {
  id: string
  member: string
  minutes: number
  amount: number
}

// How the part of a distribution's work share that divides by time
// worked would divide among the members, by the minutes approved that
// year, until it is approved; for each of the distributions it reads, in
// their order, in one query for the call.
export async function parts(db: Db, distributions: readonly string[]): Promise<Part[][]> {
  const { rows } = await db.query<Part & { distribution: string }>(
    `SELECT s.distribution, s.member AS id, s.member, s.minutes::float8 AS minutes, s.amount
     FROM returns_timesheet.time_share s
     JOIN returns.distribution x ON x.id = s.distribution AND x.approved IS NULL
     WHERE s.distribution = ANY($1::text[])
     ORDER BY s.amount DESC, s.member`,
    [distributions],
  )
  return distributions.map((d) => rows.filter((r) => r.distribution === d).map(({ distribution: _, ...r }) => ({ ...r, amount: whole(r.amount) })))
}
