import type { Db } from '@cella/org-db'
import type { Copy, Evolved, Mandate } from '../../../shared/models/evolve.ts'

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// mandates and copies `db`, a folded scope, holds differ from `state`,
// evolved from its log: a mandate a policy granted, or a copy, on one
// side alone, or a column of it other on the other. Every column of a
// mandate but its parent, cap and currency, and of a copy its policy and
// its days, the values the register types left out; a circle's copies of
// the default bundle, granted by no policy, are none of the graft's.
// Where `only` names policies, theirs alone.
export async function against(db: Db, state: Evolved, only?: string[]): Promise<string[]> {
  const day = (c: string) => `to_char(${c}, 'YYYY-MM-DD') AS "${c.replaceAll('"', '')}"`
  const { rows: mandates } = await db.query<Mandate & { id: string }>(
    `SELECT id, policy, issuer, grantee, power, per, procedure, scope, ${day('"from"')}, ${day('until')}, ${day('revoked')}
     FROM circle.mandate WHERE policy IS NOT NULL AND ($1::text[] IS NULL OR policy = ANY($1)) ORDER BY id`,
    [only ?? null],
  )
  const { rows: copies } = await db.query<Copy>(
    `SELECT t.* FROM (
       SELECT 'right' AS "table", policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.right
       UNION ALL SELECT 'disclosure', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.disclosure
       UNION ALL SELECT 'publication', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.publication
       UNION ALL SELECT 'particulars', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.particulars
       UNION ALL SELECT 'setting_value', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.setting_value
       UNION ALL SELECT DISTINCT 'human_only', policy, ${day('"from"')}, ${day('until')}, ${day('revoked')} FROM circle.human_only
     ) t WHERE $1::text[] IS NULL OR t.policy = ANY($1) ORDER BY t."table", t.policy`,
    [only ?? null],
  )
  const mine = <T extends { policy: string }>(xs: Iterable<T>) => [...xs].filter((x) => !only || only.includes(x.policy))
  const differ: string[] = []
  const compare = <T extends object>(what: string, evolved: Map<string, T>, folded: Map<string, T>) => {
    for (const [k, e] of evolved) {
      const f = folded.get(k)
      if (!f) {
        differ.push(`${what} ${k}: evolved, and not folded`)
        continue
      }
      for (const col of Object.keys(e) as (keyof T)[]) {
        if (e[col] !== f[col]) {
          differ.push(`${what} ${k}: ${String(col)} evolved ${JSON.stringify(e[col])}, folded ${JSON.stringify(f[col])}`)
        }
      }
    }
    for (const k of folded.keys()) {
      if (!evolved.has(k)) {
        differ.push(`${what} ${k}: folded, and evolved from no entry`)
      }
    }
  }
  compare(
    'mandate',
    new Map(mine(state.mandates.values()).map((m) => [String(m.id), m as unknown as Record<string, unknown>])),
    new Map(mandates.map((m) => [m.id, { ...m, id: Number(m.id) } as unknown as Record<string, unknown>])),
  )
  compare(
    'copy',
    new Map(mine(state.copies.values()).map((c) => [`${c.table}/${c.policy}`, c])),
    new Map(copies.map((c) => [`${c.table}/${c.policy}`, c])),
  )
  return differ
}
