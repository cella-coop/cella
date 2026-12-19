import { whole, type Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import type { By, Open, Payslips } from '../../ports/index.ts'

// Who writes, as the write's transaction reads (`write` sets it; the
// notary's `cella.actor()` names them only as it judges), and the
// verdict date.
const by = `current_setting('cella.actor') AS actor, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`

// A run's columns as evolve holds them.
const run = `r.month, to_char(r.generated, 'YYYY-MM-DD') AS generated, to_char(r.approved, 'YYYY-MM-DD') AS approved,
  r.approver, to_char(r.paid, 'YYYY-MM-DD') AS paid`

type Loaded = Omit<Evolved, 'payslips'>

// The Payslips port over `payslip.run` and `payslip.payslip`, on the
// reader's connection for a load and on a write's transaction for the
// rest.
export const postgres: Open = (tx: Db): Payslips => ({
  async currency(month) {
    const { rows } = await tx.query<{ currency: string }>(`SELECT payslip.currency($1)`, [month])
    return rows[0].currency
  },

  async dues(month) {
    const { rows } = await tx.query<Record<'member' | 'currency' | 'gross' | 'employee' | 'employer' | 'net', string>>(
      `SELECT member, currency, gross, employee, employer, net FROM payslip.due($1) ORDER BY member`,
      [month],
    )
    return rows.map((d) => ({
      member: d.member,
      currency: d.currency,
      gross: whole(d.gross),
      employee: whole(d.employee),
      employer: whole(d.employer),
      net: whole(d.net),
    }))
  },

  // Under the row-level policies of whoever the connection reads as, so a
  // run its reader cannot read is none.
  async load(month) {
    const { rows } = await tx.query<Loaded>(`SELECT ${run} FROM payslip.run r WHERE r.month = $1`, [month])
    return rows[0] ? { ...rows[0], payslips: [] } : null
  },

  async there(payslip) {
    const { rows } = await tx.query('SELECT FROM payslip.payslip WHERE id = $1', [payslip])
    return rows.length === 1
  },

  async by() {
    const { rows } = await tx.query<By>(`SELECT ${by}`)
    return rows[0]
  },

  // A new run inserted, refused by its trigger where the month holds one
  // already and passed over where one lands beside it, with its payslips;
  // a run held updated where its approval and payment are still as
  // loaded, re-read once a write under way on its row settles.
  async append(next, from, dues) {
    if (!from) {
      const { rows } = await tx.query<{ circle: string }>(
        `INSERT INTO payslip.run (month, generated) VALUES ($1, $2) ON CONFLICT (month) DO NOTHING RETURNING circle`,
        [next.month, next.generated],
      )
      if (!rows[0]) {
        return null
      }
      const due = new Map(dues.map((d) => [d.member, d]))
      const slips = next.payslips.map((p) => ({ ...due.get(p.member)!, member: p.member, currency: p.currency }))
      await tx.query(
        `INSERT INTO payslip.payslip (month, member, currency, gross, employee, employer, net)
         SELECT $1, s.member, s.currency, cella.amount(s.gross), cella.amount(s.employee), cella.amount(s.employer), cella.amount(s.net)
         FROM jsonb_to_recordset($2::jsonb) AS s(member text, currency text, gross bigint, employee bigint, employer bigint, net bigint)`,
        [next.month, JSON.stringify(slips)],
      )
      return rows[0].circle
    }
    const values: unknown[] = [next.month, from.approved, from.paid]
    const sets: string[] = []
    if (next.approved !== from.approved) {
      values.push(next.approved, next.approver)
      sets.push(`approved = $${values.length - 1}::date, approver = $${values.length}`)
    }
    if (next.paid !== from.paid) {
      values.push(next.paid)
      sets.push(`paid = $${values.length}::date`)
    }
    const version = `month = $1 AND approved IS NOT DISTINCT FROM $2::date AND paid IS NOT DISTINCT FROM $3::date`
    const { rows } = await tx.query<{ circle: string }>(
      sets.length
        ? `UPDATE payslip.run SET ${sets.join(', ')} WHERE ${version} RETURNING circle`
        : `SELECT circle FROM payslip.run WHERE ${version}`,
      values,
    )
    return rows[0]?.circle ?? null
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
