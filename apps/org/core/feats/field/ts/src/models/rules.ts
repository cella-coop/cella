import { rule } from '@cella/org-models'

// Field's rules, declared once as data (architecture.md, "Rules, enforced
// twice"). Its guard in `sql/` is the authority, run by the notary; its
// driver lists it and compiles each rule to the `WHEN` it refuses under,
// and its conformance test holds the two equal.

// What `field.defines` judges: the circle the payload names, null where
// it names none, its type, and the field the write made, null where it
// made none.
export interface Defining {
  circle: string | null
  type: string | null
  made: string | null
}

const define = 'field:field:define'

// In the order the guard tries them: the first that refuses says why.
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
  rule<Defining>({
    on: define,
    when: (s) => s.made.exists(),
    refuse: { reason: 'the write made no field', fix: 'Define it with this write.' },
  }),
]
