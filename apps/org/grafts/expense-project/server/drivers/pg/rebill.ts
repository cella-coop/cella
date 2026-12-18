import { whole, type Db } from '@cella/org-db'
import type { Analytics } from '@cella/org-analytics'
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
// their order: its totals read through the port as the reader of `db`
// reads them, exact where they read every expense in them, else where
// open books shares them, withheld otherwise, and why not where the port
// cannot answer, as a server with no analytics shell; and its expenses, read
// through core's `circle.linked`, each of a project its reader reads, so
// an expense they cannot read is a Restricted row after those they read,
// every field null.
export async function spent(port: Analytics, db: Db, projects: readonly string[]): Promise<Spent[]> {
  const { rows: total, failed } = await port
    .run({
      from: { s: 'expense_project.spent' },
      fields: ['s.project', 's.currency', 's.approved', 's.pending'],
      where: [{ field: 's.project', op: 'in', value: [...projects] }],
      order: ['s.project', 's.currency'],
    })
    .then(
      (r) => ({ rows: r.rows, failed: null }),
      (e: Error) => ({ rows: [], failed: e.message }),
    )
  const { rows } = await db.query<Spent['expenses'][number] & { project: string }>(
    `SELECT r.project, e.id, e.label, to_char(e.day, 'YYYY-MM-DD') AS day, e.currency, e.total, e.status
     FROM circle.linked(NULL::expense_project.rebill) r JOIN project.portfolio p ON p.id = r.project
     LEFT JOIN expense.claims e ON e.id = r.expense
     WHERE r.project = ANY($1::text[]) ORDER BY e.id IS NULL, e.day DESC`,
    [projects],
  )
  return projects.map((p) => {
    const totals = total.filter((t) => t['s.project'] === p && t['s.currency'] !== null)
    const figures = (m: string) => totals.map((t) => ({ currency: String(t['s.currency']), amount: whole(t[m]) })).filter((t) => t.amount !== 0)
    return {
      approved: figures('s.approved'),
      pending: figures('s.pending'),
      // Every project has a row of its own, so one with none is withheld.
      withheld: failed === null && !total.some((t) => t['s.project'] === p),
      failed,
      expenses: rows.filter((r) => r.project === p).map(({ project: _, ...r }) => ({ ...r, total: whole(r.total, true) })),
    }
  })
}
