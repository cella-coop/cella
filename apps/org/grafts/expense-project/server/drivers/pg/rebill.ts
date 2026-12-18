import { whole, type Db } from '@cella/org-db'
import type { Filed, Spent } from '../../../shared/models/rebill.ts'

// Each expense's project, by the expense's id: the coop where it is billed
// on to none, and Restricted where its reader cannot read the project it
// is filed under. Its filings read through core's `circle.linked`.
export const projects = `SELECT e.id, CASE WHEN r.expense IS NULL THEN 'the coop' ELSE coalesce(p.title, 'Restricted') END AS project
  FROM expense.claims e
  LEFT JOIN (circle.linked(NULL::expense_project.rebill) r LEFT JOIN project.portfolio p ON p.id = r.project) ON r.expense = e.id`

// The project each expense of the ids it reads is filed under, in their
// order, none where it is under none, each with the live projects it may
// be filed under, read once for the call. Its filings read through core's
// `circle.linked`, each of an expense its reader reads, so a project they
// cannot read is Restricted: filed, its id and title null.
export async function filed(db: Db, expenses: readonly string[]): Promise<Filed[]> {
  const { rows } = await db.query<{ expense: string; project: string | null; title: string | null }>(
    `SELECT r.expense, p.id AS project, p.title FROM circle.linked(NULL::expense_project.rebill) r
     JOIN expense.claims e ON e.id = r.expense LEFT JOIN project.portfolio p ON p.id = r.project
     WHERE r.expense = ANY($1::text[])`,
    [expenses],
  )
  const live = await db.query<{ id: string; title: string }>('SELECT id, title FROM project.portfolio WHERE archived IS NULL ORDER BY title')
  const by = new Map(rows.map((r) => [r.expense, r]))
  return expenses.map((e) => {
    const r = by.get(e)
    return { project: r?.project ?? null, title: r?.title ?? null, restricted: r !== undefined && r.project === null, projects: live.rows }
  })
}

// What the members of each project of the ids it reads spent for it, in
// their order: its totals, every expense's, from the sums it shares, and
// its expenses, read through core's `circle.linked`, each of a project
// its reader reads, so an expense they cannot read is a Restricted row
// after those they read, every field null.
export async function spent(db: Db, projects: readonly string[]): Promise<Spent[]> {
  const total = await db.query<{ project: string; currency: string; approved: string; pending: string }>(
    'SELECT project, currency, approved, pending FROM expense_project.spent WHERE project = ANY($1::text[]) ORDER BY currency',
    [projects],
  )
  const { rows } = await db.query<Spent['expenses'][number] & { project: string }>(
    `SELECT r.project, e.id, e.label, to_char(e.day, 'YYYY-MM-DD') AS day, e.currency, e.total, e.status
     FROM circle.linked(NULL::expense_project.rebill) r JOIN project.portfolio p ON p.id = r.project
     LEFT JOIN expense.claims e ON e.id = r.expense
     WHERE r.project = ANY($1::text[]) ORDER BY e.id IS NULL, e.day DESC`,
    [projects],
  )
  return projects.map((p) => {
    const totals = total.rows.filter((t) => t.project === p)
    return {
      approved: totals.map((t) => ({ currency: t.currency, amount: whole(t.approved) })).filter((t) => t.amount !== 0),
      pending: totals.map((t) => ({ currency: t.currency, amount: whole(t.pending) })).filter((t) => t.amount !== 0),
      expenses: rows.filter((r) => r.project === p).map(({ project: _, ...r }) => ({ ...r, total: whole(r.total, true) })),
    }
  })
}
