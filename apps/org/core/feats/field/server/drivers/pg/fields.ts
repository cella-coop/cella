import type { Db } from '@cella/org-db'
import type { Defined } from '../../../shared/models/field.ts'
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
// value on the record, by `field.fields`: asked only once the record's own
// read has found it as the viewer, with the circle that read gave.
export async function fields(db: Db, record: string, circle: string): Promise<Defined[]> {
  const { rows } = await db.query<{ f: Defined[] }>('SELECT field.fields($1, $2) AS f', [record, circle])
  return rows[0]?.f ?? []
}
