import { rule } from '@cella/org-models'

// Field's rules, declared once as data (architecture/record-changes.md, "Rules, enforced
// twice"). Its guards in `server/drivers/pg/` are the authority, run by the notary; its
// driver lists them and compiles each rule to the `WHEN` it refuses under,
// and its conformance test holds the two equal. Each rule refuses in the
// words its guard says, its reason and its fix, a `{field}` in them the
// value read (architecture/record-changes.md, "Conformance").

// What `field.defines` judges: the circle the payload names, null where
// it names none, the kind it names, the kind whose field socket it plugs,
// null where none does, and the types that socket accepts, its type, and
// the field the write made, null where it made none.
export interface Defining {
  circle: string | null
  kind: string | null
  socket: string | null
  types: string | null
  type: string | null
  made: string | null
}

// What `field.fills` judges: the kind of the record the payload names,
// null where none plugs the field socket; and the fill the write made, by
// its field, the kind of its record, its circle and its field's type,
// each null where there is none.
export interface Filling {
  socket: string | null
  field: string | null
  kind: string | null
  circle: string | null
  type: string | null
}

const define = 'field:field:define'
const fill = 'field:value:fill'

// What `field.field` holds of a field, which a define breaking it is
// refused by before it writes, each in its guard's words.
export const inCircle = rule<Defining>({
  on: define,
  when: (s) => s.circle.exists(),
  refuse: { reason: 'a field is defined in a circle', fix: 'Name the circle whose records show it.' },
})
export const onKind = rule({
  on: define,
  sqlOnly: 'a pattern, a kind as a Ref names it, which the builder has no term for',
  refuse: { reason: 'a field is on a kind of records', fix: 'Name it as a Ref does, tasks.' },
})
export const withName = rule({
  on: define,
  sqlOnly: 'a pattern, a name not blank, which the builder has no term for, in one WHEN with its length',
  refuse: { reason: 'a field has a name of at most 80 characters', fix: 'Give it one.' },
})
export const ofCoreType = rule<Defining>({
  on: define,
  when: (s) => s.type.in(['text', 'number', 'money', 'date', 'ref']),
  refuse: { reason: 'a field is of one of core\'s types', fix: 'Choose text, number, money, date or ref.' },
})

// A fill on a record of a kind that takes none, which its handler refuses
// before anything is filled, in its guard's words.
export const plugged = rule<Filling>({
  on: fill,
  when: (s) => s.socket.exists(),
  refuse: { reason: 'the record takes no custom fields', fix: 'Fill one on a record whose feat plugs the field socket.' },
})

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  inCircle,
  onKind,
  rule<Defining>({
    on: define,
    when: (s) => s.socket.exists(),
    refuse: { reason: '{kind} take no custom fields', fix: 'Define one on a kind whose feat plugs the field socket.' },
  }),
  withName,
  ofCoreType,
  rule({
    on: define,
    sqlOnly: 'the type one of those its kind\'s socket accepts, a list read from field.socket, which the builder has no term for',
    refuse: { reason: '{socket} take fields of {types} alone', fix: 'Choose one of them.' },
  }),
  rule<Defining>({
    on: define,
    when: (s) => s.made.exists(),
    refuse: { reason: 'the write made no field', fix: 'Define it with this write.' },
  }),
  plugged,
  rule({
    on: fill,
    sqlOnly: 'the fill as the write leaves it, on the record and in the circle it names, a row of field.value the handler never loads: the notary alone reads it',
    refuse: { reason: 'the write filled no field on the record', fix: 'Fill it with this write.' },
  }),
  rule({
    on: fill,
    sqlOnly: 'its field defined on the record\'s kind in its circle, rows of field.value and field.field the handler never loads: the notary alone reads them',
    refuse: { reason: '{field} is not a field of {kind} in {circle}', fix: 'Fill one defined there.' },
  }),
  rule({
    on: fill,
    sqlOnly: 'its value of its field\'s type, by field.fits over a field the handler never loads: the notary alone reads it',
    refuse: { reason: '{field} holds a {type}', fix: 'Give it one.' },
  }),
]
