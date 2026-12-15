import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// Each of circle's tables evolve makes, read as evolve holds its rows,
// keyed as it keys them: every column but a circle's icon, which its
// next change evolves, a seat's id and a position as a number and a day
// as `YYYY-MM-DD`.
const tables: { name: string; sql: string; key: string }[] = [
  { name: 'circle.circle', key: 'id', sql: 'SELECT c.id, c.name, c.assembly, c.purpose, c.procedure FROM circle.circle c' },
  { name: 'circle.role', key: 'id', sql: 'SELECT r.id, r.circle, r.name, r.duty, r.holders FROM circle.role r' },
  {
    name: 'circle.member', key: 'id',
    sql: `SELECT m.id::float8 AS id, m.circle, m.person, m.role, to_char(m.since, 'YYYY-MM-DD') AS since, to_char(m.until, 'YYYY-MM-DD') AS until
          FROM circle.member m`,
  },
  {
    name: 'circle.tenure', key: 'id',
    sql: `SELECT t.id::float8 AS id, t.holder, t.role, t.circle, to_char(t.since, 'YYYY-MM-DD') AS since, to_char(t.until, 'YYYY-MM-DD') AS until
          FROM circle.tenure t`,
  },
  { name: 'circle.feature_group', key: 'id', sql: 'SELECT g.id, g.name, g.position FROM circle.feature_group g' },
  { name: 'circle.feature', key: 'feat', sql: 'SELECT f.feat, f."group", f.position FROM circle.feature f' },
  { name: 'circle.known', key: 'feat', sql: 'SELECT k.feat FROM circle.known k' },
]

// Replay equality (architecture.md, "Replay equality"): each way the
// circles, roles, seats and layout `db`, a folded scope, holds differ
// from `state`, evolved from its log: a row on one side alone, or one
// whose columns are unlike its other's, named by its table and key.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const evolved: Record<string, Map<string, object>> = {
    'circle.circle': state.circles,
    'circle.role': state.roles,
    'circle.member': new Map([...state.members].map(([k, v]) => [String(k), v])),
    'circle.tenure': new Map([...state.tenures].map(([k, v]) => [String(k), v])),
    'circle.feature_group': state.groups,
    'circle.feature': state.features,
    'circle.known': new Map([...state.known].map((feat) => [feat, { feat }])),
  }
  const differ: string[] = []
  for (const t of tables) {
    const { rows } = await db.query<Record<string, unknown>>(t.sql)
    const held = new Map(rows.map((r) => [String(r[t.key]), r]))
    const want = evolved[t.name]
    for (const [key, row] of want) {
      const keys = Object.keys(row).sort()
      const w = JSON.stringify(row, keys)
      const h = held.get(key)
      const got = h ? JSON.stringify(h, keys) : 'nothing'
      if (w !== got) {
        differ.push(`${t.name} ${key}: evolved ${w}, folded ${got}`)
      }
    }
    for (const key of held.keys()) {
      if (!want.has(key)) {
        differ.push(`${t.name} ${key}: folded, and evolved from no entry`)
      }
    }
  }
  return differ
}
