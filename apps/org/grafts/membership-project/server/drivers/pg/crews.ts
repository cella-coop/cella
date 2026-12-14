import type { Db } from '@cella/org-db'
import type { Crews, OpenCrews } from '../../ports/index.ts'

// The Crews port over `membership_project.lead`, `.member` and `.share`,
// reading the project's circle and currency from `project.project`, on a
// write's transaction.
export const postgres: OpenCrews = (tx: Db): Crews => ({
  async circle(project) {
    const { rows } = await tx.query<{ circle: string }>('SELECT circle FROM project.project WHERE id = $1', [project])
    return rows[0]?.circle ?? null
  },
  async crew(input) {
    await tx.query('DELETE FROM membership_project.lead WHERE project = $1', [input.project])
    if (input.lead) {
      await tx.query('INSERT INTO membership_project.lead (project, member) VALUES ($1, $2)', [input.project, input.lead])
    }
    await tx.query('DELETE FROM membership_project.member WHERE project = $1', [input.project])
    for (const member of input.members) {
      await tx.query('INSERT INTO membership_project.member (project, member) VALUES ($1, $2)', [input.project, member])
    }
  },
  async grant(input) {
    const { rows } = await tx.query<{ id: string; currency: string; granted: string }>(
      `INSERT INTO membership_project.share (project, member, currency, amount, granted)
       VALUES ($1, $2, coalesce((SELECT p.currency FROM project.project p WHERE p.id = $1), cella.base()), cella.amount($3), cella.verdict_date())
       RETURNING id, currency, to_char(granted, 'YYYY-MM-DD') AS granted`,
      [input.project, input.member, input.amount],
    )
    return rows[0]
  },
})
