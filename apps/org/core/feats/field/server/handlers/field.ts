import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { decide, words, type Declared } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { breaks, event, step, versions, type Evolved, type FieldRow } from '../../shared/models/evolve.ts'
import type { Define, Fill, Filled, Kept } from '../../shared/models/field.ts'
import { plugged, rules, type Defining } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A define and a fill are each a load, a decide, an evolve and an append
// (architecture/code.md, "Handlers"); the guards still judge the write as the
// notary settles it, the authority.

// Field's state before a write: neither loads a field or a fill, since a
// define makes its field from none and a fill its fill.
const none = (): Evolved => ({ fields: new Map(), values: new Map() })

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
const refusing = (rule: Declared, state: object): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// Judges the field evolve leaves, before anything is written: one
// breaking what `field.field` holds is refused in the words of the rule
// it breaks, and the define by field's rules, over the kind's field
// socket as loaded. That the socket accepts its type is SQL's alone, its
// guard's.
const decided = (f: FieldRow, socket: string | null): FieldRow => {
  const judged: Defining = { circle: f.circle, kind: f.kind, socket, types: null, type: f.type, made: f.id }
  const broken = breaks(f)
  if (broken) {
    throw refusing(broken, judged)
  }
  const refused = decide(rules, 'field:field:define', judged)
  if (refused) {
    throw refusing(refused, judged)
  }
  return f
}

// Defines a field on a kind of a circle's records, at once by a holder of
// `arrange-features` over it: a new field of its own id each time. Load:
// its number reserved, the verdict date and the kind's field socket.
// Decide: the define read as the event its entry will be, the field
// evolved from none and judged, so a define its rules refuse is refused
// before the field is written. Append: the field inserted.
const defining = (input: Define, actor: string, open: Open): Write<Kept> => ({
  op: 'field:field:define' satisfies Command,
  request: input,
  state: async (tx) => {
    const port = open(tx)
    const given = { circle: input.circle ?? '', kind: input.kind ?? '', name: input.name ?? '', type: input.type ?? '' }
    const { field, today, socket } = await port.claim(given.kind)
    const e = event({ n: 0, op: 'field:field:define', actor, date: today, payload: { ...given, field }, v: versions })!
    const next = decided(step(none(), e).fields.get(field)!, socket)
    if (!(await port.define(next))) {
      throw refusal(`${field} was not defined`)
    }
    return { field, ...input }
  },
  payload: (v) => ({ ...v }),
})

// Defines fields, a call of them, each its own.
export function define(items: readonly Define[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Kept>> {
  const op = 'field:field:define'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => defining(i, deps.actor, open)))
}

// Sets a field's value on a record, by its Ref, in one write, field's own
// command through the field socket, in the record's circle as its feat
// finds it (`cella.host`); a value of null clears it. Load: the record's
// circle, as its filler reads the record, before the write's transaction,
// then again on the write's transaction, which no version guards.
// Decide: a record of a kind that takes no custom fields, or none there
// is, or one its filler cannot read, is refused before anything is
// filled, in the same words, so a refusal never tells that a record
// exists; circle-person's guard judges the power the record's feat
// names, and `field.fills` the rest. Evolve and append: `filling`.
const setting = (input: Fill, open: Open): Write<Filled, string> => ({
  op: 'field:value:fill' satisfies Command,
  request: input,
  load: async (db) => {
    const circle = await open(db).host(input.record)
    if (!circle) {
      throw refusing(plugged, { socket: null })
    }
    return circle
  },
  state: async (tx) => {
    const circle = await open(tx).host(input.record)
    if (!circle) {
      throw refusing(plugged, { socket: null })
    }
    return filling(tx, { ...input, circle }, open)
  },
  payload: (v) => ({ ...v }),
})

// Sets fields' values on records, a call of fills, whole or not as its
// caller asks, all or nothing where it does not.
export function fillValue(items: readonly Fill[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Filled>> {
  const op = 'field:value:fill'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => setting(i, open)))
}

// Fills a field on a record, by its Ref, in the record's circle, inside
// a fill's write, which `field.fills` judges. A value of
// null clears it. Its number reserved, the fill read as the event its
// entry will be and evolved from none, and the fill inserted; the field's
// key refuses a field there is not.
export async function filling(tx: Db, input: Fill & { circle: string }, open: Open): Promise<Filled> {
  const port = open(tx)
  const filled = await port.reserve()
  const e = event({ n: 0, op: 'field:value:fill', actor: '', date: '', payload: { ...input, filled }, v: versions })!
  const next = step(none(), e).values.get(filled)!
  if (!(await port.fill(next))) {
    throw refusal(`${filled} was not filled`)
  }
  return { filled, ...input, value: next.value }
}
