import type { Db } from '@cella/org-db'
import type { By, Hours, OpenHours } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Hours port over `payslip.payslip` and `payslip_timesheet.minutes`,
// on a write's transaction.
export const postgres: OpenHours = (tx: Db): Hours => ({
  async load(month) {
    const { rows } = await tx.query<{ worked: { member: string; minutes: number }[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('member', p.member, 'minutes', payslip_timesheet.minutes(p.member, p.month)) ORDER BY p.member)
                        FROM payslip.payslip p WHERE p.month = $1), '[]') AS worked,
         ${by}`,
      [month],
    )
    const { worked, actor, today } = rows[0]
    return { worked, by: { actor, today } }
  },
})
