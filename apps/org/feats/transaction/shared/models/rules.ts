import { rule } from '@cella/org-models'

// Transaction's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the journal, so a rule reads the entry it posted and the
// payload. That a payment's lines are exactly one, read over the entry's
// lines, is SQL's alone; so is that a correction's base is the latest,
// which is concurrency. Each rule refuses in the words its guard says,
// its reason and its fix, a `{field}` in them the value read, and never
// names a person (architecture/record-changes.md, "Conformance").

// What `transaction.pays` judges: the entry the payload names, where it
// is there, and the amount the payload names.
export interface Paying {
  // The entry the payload names, by its id as named.
  entry: string | null
  id: string | null
  // In the base currency's minor units.
  amount: number | null
  // The codes of the suppliers' account and the bank in the
  // jurisdiction's chart, which the rule SQL alone judges reads, to say
  // why it refuses.
  supplier: string | null
  bank: string | null
}

// What `transaction.corrects` judges: the entry the payload names, every
// field of it null where there is none, and the entry the payload says
// it corrects.
export interface Correcting {
  // The entry the payload names, by its id as named.
  entry: string | null
  id: string | null
  corrects: string | null
  named: string | null
  // The corrected entry's latest correction before this one, and the
  // base the payload read, which the rule SQL alone judges reads, to say
  // why it refuses.
  latest: string | null
  base: string | null
}

const pay = 'transaction:transaction:pay'
const adjust = 'transaction:transaction:adjust'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Paying>({
    on: pay,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no entry {entry}', fix: 'Name the entry the write posted.' },
  }),
  rule<Paying>({
    on: pay,
    when: (s) => s.amount.exists(),
    refuse: { reason: '{id} names no amount', fix: 'Name the amount paid.' },
  }),
  rule({
    on: pay,
    sqlOnly: 'several records: the entry\'s lines, the supplier role debited and the bank credited by the amount, nothing else',
    refuse: { reason: '{id} is not a payment of {amount} cents', fix: 'Debit {supplier} and credit {bank} by it, nothing else.' },
  }),
  rule<Correcting>({
    on: adjust,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no entry {entry}', fix: 'Name the entry the write posted.' },
  }),
  rule<Correcting>({
    on: adjust,
    when: (s) => s.corrects.eq(s.named),
    refuse: { reason: '{id} does not correct {named}', fix: 'Correct the entry named.' },
  }),
  rule({
    on: adjust,
    sqlOnly: 'concurrency: the corrected entry\'s latest correction before this one, by receipt, is the base the payload read',
    refuse: { reason: '{named} moved: its correction is {latest}, not {base}', fix: 'Read its latest correction and correct again.' },
  }),
]
