import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'
import { valued } from '../../../shared/models/evolve.ts'

// A row as text, its keys in order, as two sides holding it alike print
// it alike.
const canon = (r: unknown): string =>
  JSON.stringify(Object.fromEntries(Object.entries(r as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))))

// Each way the rows of one table, by key, differ from those evolved: a row
// on one side alone or one unlike its other.
const differs = (what: string, evolved: Map<string, unknown>, held: Map<string, unknown>): string[] => {
  const differ: string[] = []
  for (const [id, r] of evolved) {
    const want = canon(r)
    const got = held.has(id) ? canon(held.get(id)) : 'nothing'
    if (want !== got) {
      differ.push(`${what} ${id}: evolved ${want}, folded ${got}`)
    }
  }
  for (const id of held.keys()) {
    if (!evolved.has(id)) {
      differ.push(`${what} ${id}: folded, and evolved from no entry`)
    }
  }
  return differ
}

// Replay equality (architecture/getting-there.md, "Replay equality"): each way the
// register `db`, a folded scope, holds differs from `state`, evolved from
// its log, every column of `policy.policy`, `policy.wording` and
// `policy.value`, a hash as hex and a value as the JSON Postgres prints.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const policies = await db.query<{ id: string }>(
    `SELECT id, circle, kind, motion, n, encode(hash, 'hex') AS hash, to_char(adopted, 'YYYY-MM-DD') AS adopted,
            to_char(applies, 'YYYY-MM-DD') AS applies, to_char(ends, 'YYYY-MM-DD') AS ends, replaces, ended_by, protected, takes
     FROM policy.policy ORDER BY id`,
  )
  const wordings = await db.query<{ policy: string }>('SELECT policy, legal, friendly FROM policy.wording ORDER BY policy')
  const values = await db.query<{ policy: string; name: string }>(
    'SELECT policy, n, name, type, literal, value::text AS value, currency::text AS currency, stricter FROM policy.value ORDER BY policy, n',
  )
  return [
    ...differs('policy', state.policies, new Map(policies.rows.map((r) => [r.id, r]))),
    ...differs('wording', state.wordings, new Map(wordings.rows.map((r) => [r.policy, r]))),
    ...differs('value', state.values, new Map(values.rows.map((r) => [valued(r), r]))),
  ]
}
