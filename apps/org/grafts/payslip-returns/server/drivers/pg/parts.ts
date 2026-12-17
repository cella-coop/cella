import { whole, type Db } from '@cella/org-db'

export interface Part {
  id: string
  member: string
  // What they were paid that year, in the currency of their pay.
  basis: number
  paid_in: string
  // Their part, in the distribution's currency.
  amount: number
  currency: string
}

// How the part of a distribution's work share that divides by pay would
// divide among the members, by what each was paid that year, until it is
// approved; for each of the distributions it reads, in their order, in
// one query for the call.
export async function parts(db: Db, distributions: readonly string[]): Promise<Part[][]> {
  const { rows } = await db.query<Part & { distribution: string }>(
    `SELECT w.distribution, w.member AS id, w.member, w.basis, w.paid_in, w.amount, w.currency
     FROM payslip_returns.work_share w
     JOIN returns.distribution x ON x.id = w.distribution AND x.approved IS NULL
     WHERE w.distribution = ANY($1::text[]) ORDER BY w.amount DESC, w.member`,
    [distributions],
  )
  return distributions.map((d) =>
    rows.filter((r) => r.distribution === d).map(({ distribution: _, ...r }) => ({ ...r, basis: whole(r.basis), amount: whole(r.amount) })),
  )
}
