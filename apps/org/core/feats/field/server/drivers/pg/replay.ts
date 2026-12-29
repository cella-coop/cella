import type { Db } from '@cella/org-db'
import type { Evolved } from '../../../shared/models/evolve.ts'

// A JSON value as text, its keys in order at every depth, as two sides
// holding it alike print it alike.
const canon = (v: unknown): string =>
  Array.isArray(v)
    ? `[${v.map(canon).join(',')}]`
    : v && typeof v === 'object'
      ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon((v as Record<string, unknown>)[k])}`).join(',')}}`
      : JSON.stringify(v ?? null)

// Each way the rows of one table, by id, differ from those evolved: a row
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
// fields and fills `db`, a folded scope, holds differ from `state`,
// evolved from its log, every column of `field.field` and of
// `field.value`.
export async function against(db: Db, state: Evolved): Promise<string[]> {
  const fields = await db.query<{ id: string }>(
    `SELECT id, circle, kind, name, type, definer, to_char(defined, 'YYYY-MM-DD') AS defined FROM field.field ORDER BY id`,
  )
  const values = await db.query<{ id: string }>('SELECT id, field, record, circle, value FROM field.value ORDER BY id')
  return [
    ...differs('field', state.fields, new Map(fields.rows.map((r) => [r.id, r]))),
    ...differs('fill', state.values, new Map(values.rows.map((r) => [r.id, r]))),
  ]
}
