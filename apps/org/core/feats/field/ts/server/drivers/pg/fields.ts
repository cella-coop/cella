import type { Db } from '@cella/org-db'
import type { Defined } from '../../../shared/models/field.ts'
import type { Fields, Open } from '../../ports/index.ts'

// The Fields port over `field.field` and `field.value`, on a write's
// transaction.
export const postgres: Open = (tx: Db): Fields => ({
  async define(input, actor) {
    const { rows } = await tx.query<{ id: string }>(`SELECT 'fd-' || to_char(nextval('field.number'), 'FM9999999999999990000') AS id`)
    await tx.query(
      `INSERT INTO field.field (id, circle, kind, name, type, definer, defined)
       SELECT $1::text, $2::text, $3::text, $4::text, $5::text, $6::text, cella.verdict_date()
       WHERE $2::text ~ '\\S' AND $3::text ~ '^[a-z][a-z0-9-]{0,39}$' AND $4::text ~ '\\S' AND length($4::text) <= 80
         AND $5::text = ANY (field.types())`,
      [rows[0].id, input.circle, input.kind, input.name, input.type, actor],
    )
    return rows[0].id
  },

  async host(record) {
    const { rows } = await tx.query<{ h: { circle: string | null } | null }>(`SELECT cella.host('field:value:fill', $1) AS h`, [record])
    return rows[0]?.h?.circle ?? null
  },

  async fill(input) {
    const { rows } = await tx.query<{ id: string }>(`SELECT 'fv-' || to_char(nextval('field.filled'), 'FM9999999999999990000') AS id`)
    await tx.query('INSERT INTO field.value (id, field, record, circle, value) VALUES ($1, $2, $3, $4, $5::jsonb)', [
      rows[0].id,
      input.field,
      input.record,
      input.circle,
      input.value === null ? null : JSON.stringify(input.value),
    ])
    return rows[0].id
  },
})

// The fields defined on a record's kind in its circle, each with its
// value on the record, by `field.fields`: asked only once the record's own
// read has found it as the viewer, with the circle that read gave.
export async function fields(db: Db, record: string, circle: string): Promise<Defined[]> {
  const { rows } = await db.query<{ f: Defined[] }>('SELECT field.fields($1, $2) AS f', [record, circle])
  return rows[0]?.f ?? []
}
