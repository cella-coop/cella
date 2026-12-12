import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Db, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { Define, Defined, Fill, Filled, Kept } from '../models/field.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Defines a field on a kind of a circle's records, at once by a holder of
// `arrange-features` over it: a new field of its own id each time. A
// define the table would refuse is kept as no row, and its entry carries
// it as given, for `field.defines` to refuse in words rather than the
// table's checks in their own.
export async function define(input: Define, deps: Deps): Out<'field:field:define', Kept> {
  return write(deps, {
    op: 'field:field:define' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ id: string }>(`SELECT 'fd-' || to_char(nextval('field.number'), 'FM9999999999999990000') AS id`)
      await tx.query(
        `INSERT INTO field.field (id, circle, kind, name, type, definer, defined)
         SELECT $1::text, $2::text, $3::text, $4::text, $5::text, $6::text, cella.verdict_date()
         WHERE $2::text ~ '\\S' AND $3::text ~ '^[a-z][a-z0-9-]{0,39}$' AND $4::text ~ '\\S' AND length($4::text) <= 80
           AND $5::text = ANY (field.types())`,
        [rows[0].id, input.circle, input.kind, input.name, input.type, deps.actor],
      )
      return { field: rows[0].id, ...input }
    },
    payload: (v) => ({ ...v }),
  })
}

// Sets a field's value on a record, by its Ref, in one write, field's own
// command through the field socket, in the record's circle as its feat
// finds it (`cella.host`); a value of null clears it. Circle-person's
// guard judges the power the record's feat names, and `field.fills` the
// rest. A record of a kind that takes no custom fields, or none there is,
// is refused before anything is filled.
export async function fill(input: Fill, deps: Deps): Out<'field:value:fill', Filled> {
  return write(deps, {
    op: 'field:value:fill' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ h: { circle: string | null } | null }>(`SELECT cella.host('field:value:fill', $1) AS h`, [input.record])
      const circle = rows[0]?.h?.circle
      if (!circle) {
        throw refusal('the record takes no custom fields, or there is no such record: fill one on a record whose feat plugs the field socket')
      }
      return filling(tx, { ...input, circle })
    },
    payload: (v) => ({ ...v }),
  })
}

// Fills a field on a record, by its Ref, in the record's circle, inside
// `fill`'s write, which `field.fills` judges by `field.unfit`. A value of
// null clears it.
export async function filling(tx: Db, input: Fill & { circle: string }): Promise<Filled> {
  const { rows } = await tx.query<{ id: string }>(`SELECT 'fv-' || to_char(nextval('field.filled'), 'FM9999999999999990000') AS id`)
  await tx.query('INSERT INTO field.value (id, field, record, circle, value) VALUES ($1, $2, $3, $4, $5::jsonb)', [
    rows[0].id,
    input.field,
    input.record,
    input.circle,
    input.value === null ? null : JSON.stringify(input.value),
  ])
  return { filled: rows[0].id, ...input }
}

// The fields defined on a record's kind in its circle, each with its
// value on the record, by `field.fields`: asked only once the record's own
// read has found it as the viewer, with the circle that read gave.
export async function fields(db: Db, record: string, circle: string): Promise<Defined[]> {
  const { rows } = await db.query<{ f: Defined[] }>('SELECT field.fields($1, $2) AS f', [record, circle])
  return rows[0]?.f ?? []
}
