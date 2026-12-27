import type { Read } from '@cella/org-db'

// The expenses waiting on a member: each submitted by someone else that
// they may approve today, holding approve-expense within its limit for
// the expense's total, and each approved that they may reimburse,
// holding reimburse-expense. A limit is in the coop's base, so an expense
// in another currency waits only on a mandate with no limit, as
// `circle_person.empowered` judges it, never on its total compared with
// a limit in another currency. Whether the approval stays within their
// month's budget is `expense_membership.within`'s, judged when they
// approve. It reads the expenses through `expense.claims` and the
// members through `membership.roster`, each as its reader reads them.
export const expenses: Read = {
  sql: `SELECT 'expense/' || e.id AS id, 'approval' AS kind,
               CASE e.status WHEN 'submitted' THEN 'Approve ' ELSE 'Reimburse ' END || e.label AS what,
               coalesce(mp.name, e.member) || ' · ' || e.id AS about,
               to_char(coalesce(e.decided, e.submitted), 'YYYY-MM-DD') AS since, NULL AS due, '/expenses/' || e.id AS href,
               e.id AS expense
        FROM expense.claims e
        LEFT JOIN (membership.roster m JOIN person.person mp ON mp.address = m.address) ON m.address = e.member
        WHERE (e.status = 'submitted' AND e.member <> cella.reader() AND (CASE WHEN e.currency = cella.base() THEN circle_person.may(cella.reader(), 'approve-expense', e.total, e.circle, cella.verdict_date())
                 ELSE circle_person.uncapped(cella.reader(), 'approve-expense', e.circle, cella.verdict_date()) END))
           OR (e.status = 'approved' AND (CASE WHEN e.currency = cella.base() THEN circle_person.may(cella.reader(), 'reimburse-expense', e.total, e.circle, cella.verdict_date())
                 ELSE circle_person.uncapped(cella.reader(), 'reimburse-expense', e.circle, cella.verdict_date()) END))`,
  order: 'expense',
}
