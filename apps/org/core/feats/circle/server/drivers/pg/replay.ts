import type { Db } from '@cella/org-db'
import { key, type Evolved } from '../../../shared/models/evolve.ts'

// Each of circle's tables evolve makes, read as evolve holds its rows,
// keyed as it keys them: a seat's id and a position as a number, a day as
// `YYYY-MM-DD`, and a circle's row of a group or a feat by both (`key`).
const tables: { name: string; sql: string; key: (r: Record<string, unknown>) => string }[] = [
  { name: 'circle.circle', key: (r) => String(r.id), sql: 'SELECT c.id, c.name, c.assembly, c.purpose, c.procedure, c.icon FROM circle.circle c' },
  { name: 'circle.role', key: (r) => String(r.id), sql: 'SELECT r.id, r.circle, r.name, r.duty, r.holders FROM circle.role r' },
  {
    name: 'circle.member', key: (r) => String(r.id),
    sql: `SELECT m.id::float8 AS id, m.circle, m.person, m.role, to_char(m.since, 'YYYY-MM-DD') AS since, to_char(m.until, 'YYYY-MM-DD') AS until
          FROM circle.member m`,
  },
  {
    name: 'circle.tenure', key: (r) => String(r.id),
    sql: `SELECT t.id::float8 AS id, t.holder, t.role, t.circle, t.held, to_char(t.since, 'YYYY-MM-DD') AS since, to_char(t.until, 'YYYY-MM-DD') AS until
          FROM circle.tenure t`,
  },
  { name: 'circle.feature_group', key: (r) => String(r.id), sql: 'SELECT g.id, g.name, g.position FROM circle.feature_group g' },
  { name: 'circle.feature', key: (r) => String(r.feat), sql: 'SELECT f.feat, f."group", f.position FROM circle.feature f' },
  { name: 'circle.known', key: (r) => String(r.feat), sql: 'SELECT k.feat FROM circle.known k' },
  { name: 'circle.shown', key: (r) => key(String(r.circle), String(r.group)), sql: 'SELECT s.circle, s."group" FROM circle.shown s' },
  { name: 'circle.hidden', key: (r) => key(String(r.circle), String(r.feat)), sql: 'SELECT h.circle, h.feat FROM circle.hidden h' },
  { name: 'circle.enabled_feature', key: (r) => key(String(r.circle), String(r.feat)), sql: 'SELECT e.circle, e.feat FROM circle.enabled_feature e' },
  {
    name: 'circle.installed_feat', key: (r) => String(r.feat),
    sql: `SELECT i.feat, to_char(i.retired, 'YYYY-MM-DD') AS retired FROM circle.installed_feat i`,
  },
  {
    name: 'circle.view', key: (r) => String(r.id),
    sql: 'SELECT v.id, v.circle, v.collection, v.name, v.spec, v.published FROM circle.view v',
  },
]

// A JSON value as text, its keys in order at every depth, as two sides
// holding it alike print it alike: a view's spec the fold keeps as JSON
// whose keys jsonb ordered, and evolve as its entry keeps it.
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v ?? null)

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// circles, roles, seats, layout, features, installs and views `db`, a
// folded scope, holds differ from `state`, evolved from its log: a row
// on one side alone, or one whose columns are unlike its other's, named
// by its table and key.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const evolved: Record<string, Map<string, object>> = {
    'circle.circle': state.circles,
    'circle.role': state.roles,
    'circle.member': new Map([...state.members].map(([k, v]) => [String(k), v])),
    'circle.tenure': new Map([...state.tenures].map(([k, v]) => [String(k), v])),
    'circle.feature_group': state.groups,
    'circle.feature': state.features,
    'circle.known': new Map([...state.known].map((feat) => [feat, { feat }])),
    'circle.shown': state.shown,
    'circle.hidden': state.hidden,
    'circle.enabled_feature': state.enabled,
    'circle.installed_feat': state.installs,
    'circle.view': state.views,
  }
  const differ: string[] = []
  for (const t of tables) {
    const { rows } = await db.query<Record<string, unknown>>(t.sql)
    const held = new Map(rows.map((r) => [t.key(r), r]))
    const want = evolved[t.name]
    for (const [k, row] of want) {
      const w = canon(row)
      const h = held.get(k)
      const got = h ? canon(Object.fromEntries(Object.keys(row).map((c) => [c, h[c]]))) : 'nothing'
      if (w !== got) {
        differ.push(`${t.name} ${k}: evolved ${w}, folded ${got}`)
      }
    }
    for (const k of held.keys()) {
      if (!want.has(k)) {
        differ.push(`${t.name} ${k}: folded, and evolved from no entry`)
      }
    }
  }
  return differ
}
