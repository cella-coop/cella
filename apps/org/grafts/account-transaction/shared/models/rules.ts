import { rule, type Day } from '@cella/org-models'

// Account-transaction's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. What an entry's lines post,
// and which accounts a carry opened, read several records: those rules,
// and the cash guards whole, are SQL's alone.

// What `account_transaction.carries` judges: the entry the payload
// names, by the id it names, `named`, and as the journal holds it, its id
// null where there is none, its date, and the date the payload carries it
// over on; and what its words name, the accounts the payload names as
// opened that the chart lacks or holds of another kind, by code, which
// SQL alone reads, null in the preview.
export interface Carrying {
  named: string | null
  entry: string | null
  dated: Day | null
  date: Day | null
  unopened: string | null
}

const carry = 'account-transaction:entry:carry'

// In the order its guard tries them: the first that refuses says why,
// in the words its guard says, its reason and its fix, a `{field}` in
// them the value read (architecture/record-changes.md, "Conformance").
export const rules = [
  rule<Carrying>({
    on: carry,
    when: (s) => s.entry.exists(),
    refuse: { reason: 'no entry {named}', fix: 'Record the entry the write carries over.' },
  }),
  rule<Carrying>({
    on: carry,
    when: (s) => s.dated.eq(s.date),
    refuse: { reason: '{entry} is dated {dated}, not {date} as the write carried it over', fix: 'Carry the entry over on the date its books give.' },
  }),
  rule({
    on: carry,
    sqlOnly: 'several records: the entry\'s lines, their count and their debits, against those the payload names',
    refuse: { reason: '{entry} is not the entry the write carried over, with its lines', fix: 'Carry the entry over with the lines its books give.' },
  }),
  rule({
    on: carry,
    sqlOnly: 'several records: each account the payload names as opened, in the chart and of its class\'s kind',
    refuse: { reason: 'an account was not opened as the write names: {unopened}', fix: 'Open each account the entry names of its class\'s kind.' },
  }),
]
