import { whole, type Db } from '@cella/org-db'
import type { Pay } from '../../../shared/models/pay.ts'

// Each payslip's worker, by name, by the payslip's id.
export const names = `SELECT month || '~' || member AS id, name, job FROM employment_payslip.slip`

// Each worker's latest salary and their payslips, for each of the
// workers it reads, in their order, in two queries for the call.
export async function pay(db: Db, workers: readonly string[]): Promise<Pay[]> {
  const salary = await db.query<{ member: string; gross: string; currency: string }>(
    `SELECT DISTINCT ON (member) member, cella.minor(gross) AS gross, currency FROM payslip.salaries
     WHERE member = ANY($1::text[]) ORDER BY member, since DESC`,
    [workers],
  )
  const { rows } = await db.query<Pay['payslips'][number] & { member: string }>(
    `SELECT p.member, p.month || '~' || p.member AS id, p.month, p.currency, cella.minor(p.gross) AS gross, cella.minor(p.net) AS net,
            CASE WHEN r.paid IS NOT NULL THEN 'paid' WHEN r.approved IS NOT NULL THEN 'approved' ELSE 'prepared' END AS state
     FROM payslip.slips p JOIN payslip.schedule r ON r.month = p.month
     WHERE p.member = ANY($1::text[]) ORDER BY p.month DESC`,
    [workers],
  )
  const salaries = new Map(salary.rows.map((s) => [s.member, s]))
  return workers.map((w) => ({
    salary: whole(salaries.get(w)?.gross, true),
    currency: salaries.get(w)?.currency ?? null,
    payslips: rows.filter((r) => r.member === w).map(({ member: _, ...r }) => ({ ...r, gross: whole(r.gross), net: whole(r.net) })),
  }))
}

// Each worker's salary in force, by their address, in its own currency,
// `salary_currency`, so no two workers' salaries read as one unit.
export const salaries = `SELECT s.id, s.salary, s.salary_currency FROM (
  SELECT DISTINCT ON (member) member AS id, until, cella.minor(gross) AS salary, currency AS salary_currency FROM payslip.salaries
  WHERE since <= cella.verdict_date() ORDER BY member, since DESC
) s WHERE s.until IS NULL OR s.until >= cella.verdict_date()`
