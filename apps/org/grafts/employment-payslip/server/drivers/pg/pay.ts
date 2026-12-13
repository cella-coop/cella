import { whole, type Db } from '@cella/org-db'
import type { Pay } from '../../../shared/models/pay.ts'

// Each payslip's worker, by name, by the payslip's id.
export const names = `SELECT month || '~' || member AS id, name, job FROM employment_payslip.slip`

// A worker's latest salary and their payslips.
export async function pay(db: Db, worker: string): Promise<Pay> {
  const salary = await db.query<{ gross: string; currency: string }>(
    `SELECT cella.minor(gross) AS gross, currency FROM payslip.salary WHERE member = $1 ORDER BY "from" DESC LIMIT 1`,
    [worker],
  )
  const { rows } = await db.query<Pay['payslips'][number]>(
    `SELECT p.month || '~' || p.member AS id, p.month, p.currency, cella.minor(p.gross) AS gross, cella.minor(p.net) AS net,
            CASE WHEN r.paid IS NOT NULL THEN 'paid' WHEN r.approved IS NOT NULL THEN 'approved' ELSE 'prepared' END AS state
     FROM payslip.payslip p JOIN payslip.run r ON r.month = p.month
     WHERE p.member = $1 ORDER BY p.month DESC`,
    [worker],
  )
  return {
    salary: whole(salary.rows[0]?.gross, true),
    currency: salary.rows[0]?.currency ?? null,
    payslips: rows.map((r) => ({ ...r, gross: whole(r.gross), net: whole(r.net) })),
  }
}

// Each worker's salary in force, by their address, in its own currency,
// `salary_currency`, so no two workers' salaries read as one unit.
export const salaries = `SELECT s.id, s.salary, s.salary_currency FROM (
  SELECT DISTINCT ON (member) member AS id, until, cella.minor(gross) AS salary, currency AS salary_currency FROM payslip.salary
  WHERE "from" <= cella.verdict_date() ORDER BY member, "from" DESC
) s WHERE s.until IS NULL OR s.until >= cella.verdict_date()`
