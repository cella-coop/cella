import type { Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posting.ts'

// The entries each payslip's run posted, for each of the payslips' ids
// it reads, `<month>~<member>`, in their order: the run's, since pay is
// posted run by run.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const months = ids.map((id) => id.split('~')[0])
  const { rows } = await db.query<Posted & { month: string }>(
    `SELECT p.month, p.entry AS id, p.entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date
     FROM payslip_transaction.posting p JOIN transaction.entry e ON e.id = p.entry
     WHERE p.month = ANY($1::text[]) ORDER BY p.entry`,
    [months],
  )
  return months.map((m) => rows.filter((r) => r.month === m).map(({ month: _, ...r }) => r))
}
