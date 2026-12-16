import type { Db } from '@cella/org-db'
import type { AgentMandate } from '../../../shared/models/evolve.ts'
import type { Mandates, Open } from '../../ports/index.ts'

const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD')`

// The Mandates port over `circle_person.agent_mandate`, on a write's
// transaction, reading the agent from core's people.
export const postgres: Open = (tx: Db): Mandates => ({
  async load(agent) {
    const { rows } = await tx.query<{ a: { address: string; circle: string } | null; m: AgentMandate | null; actor: string; today: string }>(
      `SELECT (SELECT row_to_json(r) FROM (SELECT p.address, p.circle FROM person.person p WHERE p.address = $1 AND p.kind = 'agent') r) AS a,
         (SELECT row_to_json(r) FROM (SELECT m.agent, m.circle, m.scope, m.term, ${day('m.granted')} AS granted, ${day('m.renewed')} AS renewed,
            ${day('m.until')} AS until, ${day('m.revoked')} AS revoked FROM circle_person.agent_mandate m WHERE m.agent = $1) r) AS m,
         current_setting('cella.actor') AS actor, ${day('cella.verdict_date()')} AS today`,
      [agent],
    )
    const { a, m, actor, today } = rows[0]
    return { agent: a, mandate: m, actor, today }
  },

  async put(next) {
    await tx.query(
      `INSERT INTO circle_person.agent_mandate (circle, agent, scope, term, granted, renewed, until, revoked)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (agent) DO UPDATE SET circle = excluded.circle, scope = excluded.scope, term = excluded.term,
         granted = excluded.granted, renewed = excluded.renewed, until = excluded.until, revoked = excluded.revoked`,
      [next.circle, next.agent, next.scope, next.term, next.granted, next.renewed, next.until, next.revoked],
    )
  },
})

// An agent's operator as its writes name it, `person:<address>`,
// `role:<id>` or `circle:<id>`, or undefined for a person: what the
// shells hand `write` as `Deps.operator` for an agent's session.
export async function operating(db: Db, actor: string): Promise<string | undefined> {
  const { rows } = await db.query<{ o: string | null }>('SELECT circle_person.operator_of($1) AS o', [actor])
  return rows[0]?.o ?? undefined
}
