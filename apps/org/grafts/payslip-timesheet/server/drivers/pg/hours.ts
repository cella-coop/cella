import type { Db } from '@cella/org-db'
import type { By, Hours, OpenHours } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// The Hours port over `payslip.slips`, `payslip_timesheet.minutes` and
// `timesheet.periods`, on a write's transaction.
export const postgres: OpenHours = (tx: Db): Hours => ({
  async load(month) {
    const { rows } = await tx.query<{ worked: { member: string; minutes: number }[]; months: string[] } & By>(
      `SELECT coalesce((SELECT json_agg(json_build_object('member', p.member, 'minutes', payslip_timesheet.minutes(p.member, p.month)) ORDER BY p.member)
                        FROM payslip.slips p WHERE p.month = $1), '[]') AS worked,
         coalesce((SELECT json_agg(k.months ORDER BY k.months)
                   FROM (SELECT DISTINCT s.month || '~' || s.circle AS months
                         FROM payslip.slips p JOIN timesheet.periods s ON s.member = p.member AND s.month = p.month
                         WHERE p.month = $1) k), '[]') AS months,
         ${by}`,
      [month],
    )
    const { worked, months, actor, today } = rows[0]
    return { worked, months, by: { actor, today } }
  },
})
