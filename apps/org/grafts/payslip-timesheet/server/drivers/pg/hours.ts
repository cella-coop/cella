import type { Db } from '@cella/org-db'
import type { Hours, OpenHours } from '../../ports/index.ts'

// The Hours port over `payslip.payslip` and `payslip_timesheet.minutes`,
// on a write's transaction.
export const postgres: OpenHours = (tx: Db): Hours => ({
  async worked(month) {
    const { rows } = await tx.query<{ member: string; minutes: number }>(
      `SELECT p.member, payslip_timesheet.minutes(p.member, p.month) AS minutes FROM payslip.payslip p WHERE p.month = $1 ORDER BY p.member`,
      [month],
    )
    return rows
  },
})
