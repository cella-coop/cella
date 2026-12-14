import { whole, type Db, type Read } from '@cella/org-db'
import type { Payslip } from '../../../shared/models/payslip.ts'

const columns = `p.month || '~' || p.member AS id, p.month, p.member, (p.minutes / 60.0)::float8 AS hours,
  cella.minor(p.gross) AS gross, cella.minor(p.employee) AS employee, cella.minor(p.employer) AS employer,
  p.currency, cella.minor(p.net) AS net, cella.minor(p.gross) + cella.minor(p.employer) AS cost,
  CASE WHEN r.paid IS NOT NULL THEN 'paid' WHEN r.approved IS NOT NULL THEN 'approved' ELSE 'prepared' END AS state,
  to_char(r.generated, 'YYYY-MM-DD') AS generated, to_char(r.approved, 'YYYY-MM-DD') AS approved, r.approver,
  to_char(r.paid, 'YYYY-MM-DD') AS paid`

const from = 'FROM payslip.payslip p JOIN payslip.run r ON r.month = p.month'

// A payslip's figures as SQL gives them, minor units as text, read whole,
// never through a float.
const figures = (p: Payslip): Payslip => ({
  ...p,
  gross: whole(p.gross),
  employee: whole(p.employee),
  employer: whole(p.employer),
  net: whole(p.net),
  cost: whole(p.cost),
})

// The payslips as the collection lists them, the latest month first, each
// with its title, the name of the person it pays.
export const listing: Read = {
  sql: `SELECT ${columns}, coalesce((SELECT n.name FROM person.person n WHERE n.address = p.member), p.member) AS label, p.circle ${from}`,
  order: 'month DESC, member',
}

// Every payslip, the latest month first.
export async function payslips(db: Db): Promise<Payslip[]> {
  const { rows } = await db.query<Payslip>(`SELECT ${columns} ${from} ORDER BY p.month DESC, p.member`)
  return rows.map(figures)
}

// The payslips by id, each `<month>~<member>`, in the order asked; one
// the reader cannot read or that is not there is left out.
export async function payslip(db: Db, ids: readonly string[]): Promise<Payslip[]> {
  const { rows } = await db.query<Payslip>(`SELECT ${columns} ${from} WHERE (p.month, p.member) IN (SELECT split_part(i, '~', 1), split_part(i, '~', 2) FROM unnest($1::text[]) i)`, [ids])
  const by = new Map(rows.map((r) => [r.id, figures(r)]))
  return ids.flatMap((id) => by.get(id) ?? [])
}

// The month a new run is for unless finance says otherwise: the first
// month with no run.
export async function next(db: Db): Promise<{ month: string }> {
  const { rows } = await db.query<{ month: string }>(
    `SELECT to_char(coalesce(max(payslip.after(month)), date_trunc('month', cella.verdict_date())::date), 'YYYY-MM') AS month FROM payslip.run`,
  )
  return { month: rows[0].month }
}
