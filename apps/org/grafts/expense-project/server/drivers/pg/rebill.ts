import { whole, type Db } from '@cella/org-db'
import type { Filed, Spent } from '../../../shared/models/rebill.ts'

// Each expense's project, by the expense's id: the coop where it is billed
// on to none.
export const projects = `SELECT e.id, coalesce(p.title, 'the coop') AS project
  FROM expense.expense e LEFT JOIN (expense_project.rebill r JOIN project.project p ON p.id = r.project) ON r.expense = e.id`

// The project each expense of the ids it reads is filed under, in their
// order, none where it is under none, each with the live projects it may
// be filed under, read once for the call.
export async function filed(db: Db, expenses: readonly string[]): Promise<Filed[]> {
  const { rows } = await db.query<{ expense: string; project: string; title: string }>(
    'SELECT r.expense, r.project, p.title FROM expense_project.rebill r JOIN project.project p ON p.id = r.project WHERE r.expense = ANY($1::text[])',
    [expenses],
  )
  const live = await db.query<{ id: string; title: string }>('SELECT id, title FROM project.project WHERE archived IS NULL ORDER BY title')
  const by = new Map(rows.map((r) => [r.expense, r]))
  return expenses.map((e) => ({ project: by.get(e)?.project ?? null, title: by.get(e)?.title ?? null, projects: live.rows }))
}

// What the members of each project of the ids it reads spent for it, in
// their order.
export async function spent(db: Db, projects: readonly string[]): Promise<Spent[]> {
  const total = await db.query<{ project: string; currency: string; approved: string; pending: string }>(
    'SELECT project, currency, approved, pending FROM expense_project.spent WHERE project = ANY($1::text[]) ORDER BY currency',
    [projects],
  )
  const { rows } = await db.query<Spent['expenses'][number] & { project: string }>(
    `SELECT r.project, e.id, e.label, to_char(e.day, 'YYYY-MM-DD') AS day, e.currency, expense.total(e) AS total, e.status
     FROM expense_project.rebill r JOIN expense.expense e ON e.id = r.expense
     WHERE r.project = ANY($1::text[]) ORDER BY e.day DESC`,
    [projects],
  )
  return projects.map((p) => {
    const totals = total.rows.filter((t) => t.project === p)
    return {
      approved: totals.map((t) => ({ currency: t.currency, amount: whole(t.approved) })).filter((t) => t.amount !== 0),
      pending: totals.map((t) => ({ currency: t.currency, amount: whole(t.pending) })).filter((t) => t.amount !== 0),
      expenses: rows.filter((r) => r.project === p).map(({ project: _, ...r }) => ({ ...r, total: whole(r.total) })),
    }
  })
}
