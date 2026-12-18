import type { Db } from '@cella/org-db'
import type { Posted } from '../../../shared/models/posting.ts'

// The entries each payslip's run posted, for each of the payslips' ids
// it reads, `<month>~<member>`, in their order: the run's, since pay is
// posted run by run. Its postings read through core's `circle.linked`,
// each of a run its reader reads, so an entry they cannot read is a
// Restricted one after those they read, its event alone, its id and day
// null.
export async function postings(db: Db, ids: readonly string[]): Promise<Posted[][]> {
  const months = ids.map((id) => id.split('~')[0])
  const { rows } = await db.query<Posted & { month: string }>(
    `SELECT p.month, e.id, e.id AS entry, p.event, to_char(e.date, 'YYYY-MM-DD') AS date
     FROM circle.linked(NULL::payslip_transaction.posting) p
     JOIN payslip.runs r ON r.month = p.month
     LEFT JOIN transaction.entries e ON e.id = p.entry
     WHERE p.month = ANY($1::text[]) ORDER BY e.id IS NULL, e.id, p.event`,
    [months],
  )
  return months.map((m) => rows.filter((r) => r.month === m).map(({ month: _, ...r }) => r))
}
