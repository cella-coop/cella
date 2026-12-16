import type { Db } from '@cella/org-db'
import type { AgentMandate } from '../../../shared/models/evolve.ts'

// Replay equality (architecture.md, "Replay equality"): each way the
// agents' mandates `db`, a folded scope, holds differ from `state`,
// evolved from its log, column by column. Where `only` names agents,
// theirs alone.
export async function against(db: Db, state: Map<string, AgentMandate>, only?: string[]): Promise<string[]> {
  const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD') AS ${c}`
  const { rows } = await db.query<AgentMandate>(
    `SELECT agent, circle, scope, term, ${day('granted')}, ${day('renewed')}, ${day('until')}, ${day('revoked')}
     FROM circle_person.agent_mandate WHERE $1::text[] IS NULL OR agent = ANY($1) ORDER BY agent`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.agent, r]))
  const differ: string[] = []
  for (const e of [...state.values()].filter((e) => !only || only.includes(e.agent))) {
    const f = held.get(e.agent)
    if (!f) {
      differ.push(`agent's mandate ${e.agent}: evolved, and not folded`)
      continue
    }
    for (const col of Object.keys(e) as (keyof AgentMandate)[]) {
      if (e[col] !== f[col]) {
        differ.push(`agent's mandate ${e.agent}: ${col} evolved ${e[col]}, folded ${f[col]}`)
      }
    }
  }
  for (const agent of held.keys()) {
    if (!state.has(agent)) {
      differ.push(`agent's mandate ${agent}: folded, and evolved from no entry`)
    }
  }
  return differ
}
