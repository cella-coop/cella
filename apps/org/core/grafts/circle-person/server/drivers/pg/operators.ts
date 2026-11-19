import type { Db } from '@cella/org-db'
import type { OpenOperators, Operators } from '../../ports/index.ts'

// The Operators port over `circle_person.operator`, on a write's
// transaction, reading who holds an address from core's people and what
// an operator names from core's people and circles.
export const postgres: OpenOperators = (tx: Db): Operators => ({
  async load(agent, operated, circle) {
    const { rows } = await tx.query<{ taken: string | null; operator: string | null; agent: boolean; answers: boolean; circle: string | null; today: string }>(
      `SELECT (SELECT p.kind FROM person.person p WHERE p.address = $1) AS taken,
         CASE split_part($2, ':', 1)
           WHEN 'person' THEN (SELECT p.kind FROM person.person p WHERE p.address = substr($2, 8))
           WHEN 'role' THEN (SELECT g.kind FROM circle.grantee g WHERE g.kind = 'role' AND g.id = substr($2, 6))
           WHEN 'circle' THEN (SELECT g.kind FROM circle.grantee g WHERE g.kind = 'circle' AND g.id = substr($2, 8))
         END AS operator,
         circle_person.agent(current_setting('cella.actor')) AS agent,
         circle_person.answers_for(current_setting('cella.actor'), $2, cella.verdict_date()) AS answers,
         (SELECT c.id FROM circle.circle c WHERE c.id = coalesce($3, circle.assembly())) AS circle, to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today`,
      [agent, operated, circle],
    )
    const r = rows[0]
    return { taken: r.taken, operator: r.operator, agentActor: r.agent, answers: r.answers, circle: r.circle, today: r.today }
  },

  async put(next) {
    const { rowCount } = await tx.query(
      `INSERT INTO circle_person.operator (circle, agent, person, grantee, added) VALUES ($1, $2, $3, $4, $5::date)
       ON CONFLICT (agent) DO NOTHING`,
      [next.circle, next.agent, next.person, next.grantee, next.added],
    )
    return rowCount === 1
  },
})
