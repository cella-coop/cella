import { literal, type Db } from '@cella/org-db'
import type { Defined, Listed, Value } from '../../../shared/models/field.ts'
import type { Claim, Fields, Open } from '../../ports/index.ts'

// The Fields port over `field.field` and `field.value`, on the reader's
// connection for a fill's load and for the rest on a write's
// transaction.
export const postgres: Open = (tx: Db): Fields => ({
  async claim(kind) {
    const { rows } = await tx.query<Claim>(
      `SELECT 'fd-' || to_char(nextval('field.number'), 'FM9999999999999990000') AS field,
         to_char(cella.verdict_date(), 'YYYY-MM-DD') AS today,
         (SELECT s.kind FROM field.socket s WHERE s.kind = $1::text) AS socket`,
      [kind],
    )
    return rows[0]
  },

  async define(next) {
    const { rowCount } = await tx.query(
      'INSERT INTO field.field (id, circle, kind, name, type, definer, defined) VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [next.id, next.circle, next.kind, next.name, next.type, next.definer, next.defined],
    )
    return rowCount === 1
  },

  async host(record) {
    const { rows } = await tx.query<{ h: { circle: string | null } | null }>(`SELECT cella.host('field:value:fill', $1) AS h`, [record])
    return rows[0]?.h?.circle ?? null
  },

  async reserve() {
    const { rows } = await tx.query<{ id: string }>(`SELECT 'fv-' || to_char(nextval('field.filled'), 'FM9999999999999990000') AS id`)
    return rows[0].id
  },

  async fill(next) {
    const { rowCount } = await tx.query('INSERT INTO field.value (id, field, record, circle, value) VALUES ($1, $2, $3, $4, $5::jsonb)', [
      next.id,
      next.field,
      next.record,
      next.circle,
      next.value === null ? null : JSON.stringify(next.value),
    ])
    return rowCount === 1
  },
})

// The fields defined on a record's kind in its circle, each with its
// value on the record, by `field.fields`, which finds the record's circle
// itself and serves them only where the reader reads the record.
export async function fields(db: Db, record: string): Promise<Defined[]> {
  const { rows } = await db.query<{ f: Defined[] }>('SELECT field.fields($1) AS f', [record])
  return rows[0]?.f ?? []
}

// The fields defined on a kind, each in a circle where the reader reads
// the kind's records, by `field.defined`: a collection's custom fields.
export async function defined(db: Db, kind: string): Promise<Listed[]> {
  const { rows } = await db.query<{ f: Listed[] }>('SELECT field.defined($1) AS f', [kind])
  return rows[0]?.f ?? []
}

// The values on the records of a kind some ids name, by `field.valued`,
// each served only where the reader reads its record: by the record's id,
// then by its field's, a record holding none, or one the reader does not
// read, left out.
export async function valued(db: Db, kind: string, ids: readonly string[]): Promise<Record<string, Record<string, Value>>> {
  if (!ids.length) {
    return {}
  }
  const { rows } = await db.query<{ v: Record<string, Record<string, Value>> }>('SELECT field.valued($1::text[]) AS v', [ids.map((id) => `${kind}/${id}`)])
  return Object.fromEntries(Object.entries(rows[0]?.v ?? {}).map(([ref, vs]) => [ref.slice(kind.length + 1), vs]))
}

// The SQL of a row's custom values from the SQL of its JSON, by
// `field.valued` asked of that one row's record, an object of each value
// under its field's id, none where it holds none or the reader does not
// read its record: what a collection's read merges over each row its
// owner's select returned as the reader, to keep, order and count its
// rows by them in SQL.
export function valuing(kind: string): (row: string) => string {
  const ref = (row: string) => `(${literal(`${kind}/`)} || (${row}->>'id'))`
  return (row) => `field.valued(ARRAY[${ref(row)}]) -> ${ref(row)}`
}
