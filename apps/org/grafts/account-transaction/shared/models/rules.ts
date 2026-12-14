import { rule, type Day } from '@cella/org-models'

// Account-transaction's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. What an entry's lines post,
// and which accounts a carry opened, read several records: those rules,
// and the cash guards whole, are SQL's alone.

// What `account_transaction.carries` judges: the entry the payload
// names, its id null where there is none, its date, and the date the
// payload carries it over on.
export interface Carrying {
  entry: string | null
  dated: Day | null
  date: Day | null
}

const carry = 'account-transaction:entry:carry'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Carrying>({
    on: carry,
    when: (s) => s.entry.exists(),
    refuse: { reason: 'no such entry', fix: 'Record the entry the write carries over.' },
  }),
  rule<Carrying>({
    on: carry,
    when: (s) => s.dated.eq(s.date),
    refuse: { reason: 'the entry is not the one the write carried over, on its date', fix: 'Carry the entry over on the date its books give.' },
  }),
  rule({
    on: carry,
    sqlOnly: 'several records: the entry\'s lines, their count and their debits, against those the payload names',
    refuse: { reason: 'the entry is not the one the write carried over, with its lines', fix: 'Carry the entry over with the lines its books give.' },
  }),
  rule({
    on: carry,
    sqlOnly: 'several records: each account the payload names as opened, in the chart and of its class\'s kind',
    refuse: { reason: 'an account was not opened as the write names', fix: 'Open each account the entry names of its class\'s kind.' },
  }),
]
