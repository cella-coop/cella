import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Db, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Define, Fill, Filled, Kept } from '../../shared/models/field.ts'
import type { Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Defines a field on a kind of a circle's records, at once by a holder of
// `arrange-features` over it: a new field of its own id each time. A
// define the table would refuse is kept as no row, and its entry carries
// it as given, for `field.defines` to refuse in words rather than the
// table's checks in their own.
export async function define(input: Define, deps: Deps, open: Open): Out<'field:field:define', Kept> {
  return write(deps, {
    op: 'field:field:define' satisfies Action,
    request: input,
    state: async (tx) => ({ field: await open(tx).define(input, deps.actor), ...input }),
    payload: (v) => ({ ...v }),
  })
}

// Sets a field's value on a record, by its Ref, in one write, field's own
// command through the field socket, in the record's circle as its feat
// finds it (`cella.host`); a value of null clears it. Circle-person's
// guard judges the power the record's feat names, and `field.fills` the
// rest. A record of a kind that takes no custom fields, or none there is,
// is refused before anything is filled.
export async function fill(input: Fill, deps: Deps, open: Open): Out<'field:value:fill', Filled> {
  return write(deps, {
    op: 'field:value:fill' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await open(tx).host(input.record)
      if (!circle) {
        throw refusal('the record takes no custom fields, or there is no such record: fill one on a record whose feat plugs the field socket')
      }
      return filling(tx, { ...input, circle }, open)
    },
    payload: (v) => ({ ...v }),
  })
}

// Fills a field on a record, by its Ref, in the record's circle, inside
// `fill`'s write, which `field.fills` judges by `field.unfit`. A value of
// null clears it.
export async function filling(tx: Db, input: Fill & { circle: string }, open: Open): Promise<Filled> {
  return { filled: await open(tx).fill(input), ...input }
}
