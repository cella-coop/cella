import { rule, type Day } from '@cella/org-models'

// Returns-transaction's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the books, so a rule reads the distribution's posting as the
// write leaves it. Whether the entry posts the split's lines, and no
// other, reads several records: those rules are SQL's alone. Each rule
// refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What `returns_transaction.posted` judges: the posting of the
// distribution the payload names, as the write leaves it, every field
// null where there is none.
export interface Posting {
  // The distribution the payload names.
  named: string | null
  // The entry it posted, and that entry's day.
  entry: string | null
  dated: Day | null
  // The day the distribution was distributed.
  distributed: Day | null
}

const distribute = 'returns:distribution:distribute'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Posting>({
    on: distribute,
    when: (s) => s.entry.exists(),
    refuse: { reason: '{named} posted no entry', fix: 'Distribute it again, posting its split.' },
  }),
  rule<Posting>({
    on: distribute,
    when: (s) => s.dated.eq(s.distributed),
    refuse: { reason: '{entry} is dated {dated}, not on the day {named} was distributed, {distributed}', fix: 'Post it on the day it is distributed.' },
  }),
  rule({
    on: distribute,
    sqlOnly: 'several records: the split\'s lines, by returns_transaction.lines, against the entry\'s',
    refuse: { reason: '{entry} does not post the split of {named}', fix: 'Post every line of the split.' },
  }),
  rule({
    on: distribute,
    sqlOnly: 'several records: the entry\'s lines against the split\'s, by returns_transaction.lines',
    refuse: { reason: '{entry} posts more than the split of {named}', fix: 'Post the split\'s lines and no other.' },
  }),
]
