import type { Db } from '@cella/org-db'
import { supportKey, type AgentMandate, type Operator, type SupportMandate } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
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

// The same for the support mandates `db` holds, by person, against
// `state`, evolved from its log. Where `only` names people,
// theirs alone.
export async function supported(db: Db, state: Map<string, SupportMandate>, only?: string[]): Promise<string[]> {
  const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD') AS ${c}`
  const { rows } = await db.query<SupportMandate>(
    `SELECT person, circle, role, organisation, ${day('granted')}, ${day('until')}, ${day('revoked')}
     FROM circle_person.support_mandate WHERE $1::text[] IS NULL OR person = ANY($1) ORDER BY person`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [supportKey(r), r]))
  const differ: string[] = []
  for (const [key, e] of [...state].filter(([, e]) => !only || only.includes(e.person))) {
    const f = held.get(key)
    if (!f) {
      differ.push(`support mandate ${key}: evolved, and not folded`)
      continue
    }
    for (const col of Object.keys(e) as (keyof SupportMandate)[]) {
      if (e[col] !== f[col]) {
        differ.push(`support mandate ${key}: ${col} evolved ${e[col]}, folded ${f[col]}`)
      }
    }
  }
  for (const key of held.keys()) {
    if (!state.has(key)) {
      differ.push(`support mandate ${key}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// The same for the agents' operators `db` holds, by agent, against
// `state`, evolved from its log. Where `only` names agents, theirs alone.
export async function operated(db: Db, state: Map<string, Operator>, only?: string[]): Promise<string[]> {
  const { rows } = await db.query<Operator>(
    `SELECT agent, circle, person, grantee, to_char(added, 'YYYY-MM-DD') AS added
     FROM circle_person.operator WHERE $1::text[] IS NULL OR agent = ANY($1) ORDER BY agent`,
    [only ?? null],
  )
  const held = new Map(rows.map((r) => [r.agent, r]))
  const differ: string[] = []
  for (const e of [...state.values()].filter((e) => !only || only.includes(e.agent))) {
    const f = held.get(e.agent)
    if (!f) {
      differ.push(`operator of ${e.agent}: evolved, and not folded`)
      continue
    }
    for (const col of Object.keys(e) as (keyof Operator)[]) {
      if (e[col] !== f[col]) {
        differ.push(`operator of ${e.agent}: ${col} evolved ${e[col]}, folded ${f[col]}`)
      }
    }
  }
  for (const agent of held.keys()) {
    if (!state.has(agent)) {
      differ.push(`operator of ${agent}: folded, and evolved from no entry`)
    }
  }
  return differ
}
