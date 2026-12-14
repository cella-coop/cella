import { rule } from '@cella/org-models'

// Field's rules, declared once as data (architecture.md, "Rules, enforced
// twice"). Its guards in `server/drivers/pg/` are the authority, run by the notary; its
// driver lists them and compiles each rule to the `WHEN` it refuses under,
// and its conformance test holds the two equal.

// What `field.defines` judges: the circle the payload names, null where
// it names none, the kind whose field socket it plugs, null where none
// does, its type, and the field the write made, null where it made none.
export interface Defining {
  circle: string | null
  socket: string | null
  type: string | null
  made: string | null
}

// What `field.fills` judges: the kind of the record the payload names,
// null where none plugs the field socket.
export interface Filling {
  socket: string | null
}

const define = 'field:field:define'
const fill = 'field:value:fill'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Defining>({
    on: define,
    when: (s) => s.circle.exists(),
    refuse: { reason: 'a field is defined in a circle', fix: 'Name the circle whose records show it.' },
  }),
  rule({
    on: define,
    sqlOnly: 'a pattern, a kind as a Ref names it, which the builder has no term for',
    refuse: { reason: 'a field is on a kind of records', fix: 'Name it as a Ref does, tasks.' },
  }),
  rule<Defining>({
    on: define,
    when: (s) => s.socket.exists(),
    refuse: { reason: 'the kind takes no custom fields', fix: 'Define one on a kind whose feat plugs the field socket.' },
  }),
  rule({
    on: define,
    sqlOnly: 'a pattern, a name not blank, which the builder has no term for, in one WHEN with its length',
    refuse: { reason: 'a field has a name of at most 80 characters', fix: 'Give it one.' },
  }),
  rule<Defining>({
    on: define,
    when: (s) => s.type.in(['text', 'number', 'money', 'date', 'ref']),
    refuse: { reason: 'a field is of one of core\'s types', fix: 'Choose text, number, money, date or ref.' },
  }),
  rule({
    on: define,
    sqlOnly: 'the type one of those its kind\'s socket accepts, a list read from field.socket, which the builder has no term for',
    refuse: { reason: 'the kind takes no field of the type', fix: 'Choose one of the types its socket accepts.' },
  }),
  rule<Defining>({
    on: define,
    when: (s) => s.made.exists(),
    refuse: { reason: 'the write made no field', fix: 'Define it with this write.' },
  }),
  rule<Filling>({
    on: fill,
    when: (s) => s.socket.exists(),
    refuse: { reason: 'the record takes no custom fields', fix: 'Fill one on a record whose feat plugs the field socket.' },
  }),
  rule({
    on: fill,
    sqlOnly: 'field.unfit, its ELSE: the fill the write made on the record in its circle is of a field defined on its kind there, holding a value of its type',
    refuse: { reason: 'the field is not one of the record\'s, or its value not of its type', fix: 'Fill a field defined on its kind in its circle with a value of its type.' },
  }),
]
