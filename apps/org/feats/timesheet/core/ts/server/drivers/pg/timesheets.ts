import type { Db } from '@cella/org-db'
import type { Open, Timesheets } from '../../ports/index.ts'

// The Timesheets port over `timesheet.entry` and `timesheet.period`, on a
// write's transaction.
export const postgres: Open = (tx: Db): Timesheets => ({
  async log(input) {
    const { rows } = await tx.query<{ id: string; circle: string }>(
      `INSERT INTO timesheet.entry (member, day, minutes, billable, note, circle)
       VALUES ($1, $2, $3, $4, $5, coalesce($6, circle.assembly())) RETURNING id::text AS id, circle`,
      [input.member, input.day, input.minutes, input.billable, input.note ?? '', input.circle ?? null],
    )
    return { entry: rows[0].id, circle: rows[0].circle }
  },

  async correct(input) {
    const { rows } = await tx.query<{ member: string; day: string; circle: string }>(
      `UPDATE timesheet.entry SET minutes = least(minutes, $2) WHERE id::text = $1
       RETURNING member, to_char(day, 'YYYY-MM-DD') AS day, circle`,
      [input.entry, input.minutes],
    )
    return rows[0] ?? null
  },

  async submit(input) {
    const { rows } = await tx.query<{ submitted: string }>(
      `INSERT INTO timesheet.period (member, month, circle, submitted) VALUES ($1, $2, $3, cella.verdict_date())
       ON CONFLICT (member, month, circle) DO UPDATE SET submitted = coalesce(timesheet.period.submitted, excluded.submitted)
       RETURNING to_char(submitted, 'YYYY-MM-DD') AS submitted`,
      [input.member, input.month, input.circle],
    )
    return rows[0].submitted
  },

  async approve(input, approver) {
    const { rows } = await tx.query<{ approved: string }>(
      `UPDATE timesheet.period SET approved = cella.verdict_date(), approver = $4 WHERE member = $1 AND month = $2 AND circle = $3
       RETURNING to_char(approved, 'YYYY-MM-DD') AS approved`,
      [input.member, input.month, input.circle, approver],
    )
    return rows[0]?.approved ?? ''
  },

  async lock(entry) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM timesheet.entry WHERE id = $1 FOR UPDATE`,
      [entry],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(entry, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE timesheet.entry SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('timesheet.entry', 'id', id::text, body) AS snapshot`,
      [entry, snapshot],
    )
    return rows[0] ?? null
  },
})
