import { whole, type Db } from '@cella/org-db'
import type { Open, Payslips } from '../../ports/index.ts'

// The Payslips port over `payslip.run` and `payslip.payslip`, on a
// write's transaction.
export const postgres: Open = (tx: Db): Payslips => ({
  async currency(month) {
    const { rows } = await tx.query<{ currency: string }>(`SELECT payslip.currency($1)`, [month])
    return rows[0].currency
  },

  async prepare(month) {
    const { rows } = await tx.query<{ day: string; circle: string }>(
      `INSERT INTO payslip.run (month, generated) VALUES ($1, cella.verdict_date()) RETURNING to_char(generated, 'YYYY-MM-DD') AS day, circle`,
      [month],
    )
    return rows[0]
  },

  async fill(month) {
    await tx.query(
      `INSERT INTO payslip.payslip (month, member, currency, gross, employee, employer, net)
       SELECT $1, d.member, d.currency, cella.amount(d.gross), cella.amount(d.employee), cella.amount(d.employer), cella.amount(d.net)
       FROM payslip.due($1) d`,
      [month],
    )
  },

  async figures(month) {
    const { rows } = await tx.query<Record<'member' | 'currency' | 'gross' | 'employee' | 'employer' | 'net', string>>(
      `SELECT member, currency, cella.minor(gross) AS gross, cella.minor(employee) AS employee, cella.minor(employer) AS employer, cella.minor(net) AS net
       FROM payslip.payslip WHERE month = $1 ORDER BY member`,
      [month],
    )
    return rows.map((p) => ({
      member: p.member,
      currency: p.currency,
      gross: whole(p.gross),
      employee: whole(p.employee),
      employer: whole(p.employer),
      net: whole(p.net),
    }))
  },

  async tally(month) {
    const { rows } = await tx.query<{ payslips: string; gross: string; currency: string }>(
      `SELECT count(*) AS payslips, coalesce(sum(cella.minor(gross)), 0) AS gross, payslip.currency($1) AS currency
       FROM payslip.payslip WHERE month = $1`,
      [month],
    )
    return { payslips: Number(rows[0].payslips), gross: whole(rows[0].gross), currency: rows[0].currency }
  },

  async time(month, minutes) {
    const { rows } = await tx.query<{ minutes: string }>(
      `WITH timed AS (
         UPDATE payslip.payslip p SET minutes = t.minutes
         FROM jsonb_to_recordset($2::jsonb) AS t(member text, minutes integer)
         WHERE p.month = $1 AND p.member = t.member
         RETURNING p.minutes
       )
       SELECT coalesce(sum(minutes), 0) AS minutes FROM timed`,
      [month, JSON.stringify(minutes)],
    )
    return Number(rows[0].minutes)
  },

  async approve(month, approver) {
    const { rows } = await tx.query<{ day: string; circle: string }>(
      `UPDATE payslip.run SET approved = cella.verdict_date(), approver = $2 WHERE month = $1
       RETURNING to_char(approved, 'YYYY-MM-DD') AS day, circle`,
      [month, approver],
    )
    return rows[0]
  },

  async pay(month) {
    const { rows } = await tx.query<{ day: string; circle: string }>(
      `UPDATE payslip.run SET paid = cella.verdict_date() WHERE month = $1 RETURNING to_char(paid, 'YYYY-MM-DD') AS day, circle`,
      [month],
    )
    return rows[0]
  },

  async lock(payslip) {
    const { rows } = await tx.query<{ replaced: string }>(
      `SELECT coalesce(encode(sha256(body), 'hex'), '') AS replaced FROM payslip.payslip WHERE id = $1 FOR UPDATE`,
      [payslip],
    )
    return rows[0]?.replaced ?? ''
  },

  async save(payslip, snapshot) {
    const { rows } = await tx.query<{ circle: string; snapshot: unknown }>(
      `UPDATE payslip.payslip SET body = $2 WHERE id = $1 RETURNING circle, cella.body_logged('payslip.payslip', 'id', id::text, body) AS snapshot`,
      [payslip, snapshot],
    )
    return rows[0] ?? null
  },
})
