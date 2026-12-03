// The graft's reads and its slice, which the shell mounts: how the part of
// a surplus's work share that divides by pay would divide among the
// members, by what each was paid that year, until it is approved. Its
// parts, by pay and in equal parts, are made by this graft's trigger in
// the write that approves.
import { whole, type Db, type Slice } from '@cella/org-db'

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

export async function parts(db: Db, distribution: string): Promise<Part[]> {
  const { rows } = await db.query<Part>(
    `SELECT w.member AS id, w.member, w.basis, w.paid_in, w.amount, w.currency
     FROM payslip_returns.work_share w
     JOIN returns.distribution x ON x.id = w.distribution AND x.approved IS NULL
     WHERE w.distribution = $1 ORDER BY w.amount DESC, w.member`,
    [distribution],
  )
  return rows.map((r) => ({ ...r, basis: whole(r.basis), amount: whole(r.amount) }))
}

export const slice: Slice = {
  name: 'payslip-returns',
  extends: {
    distributions: { item: parts },
  },
}
