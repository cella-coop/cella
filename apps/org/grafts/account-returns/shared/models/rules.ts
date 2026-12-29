import { rule } from '@cella/org-models'

// Account-returns' rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its one guard, in `server/drivers/pg/001-account-returns.sql`, reads
// every period of a distribution's year, several records of the account
// feat's, so its one rule is SQL's alone; its guard says the rule's
// words, its reason and its fix, a `{field}` in them the value read
// (architecture/record-changes.md, "Conformance").

// What `account_returns.closed` names: the year of the distribution the
// payload names, and the first period of that year still open, each null
// where there is none.
export interface Closing {
  year: string | null
  month: string | null
}

export const rules = [
  rule({
    on: 'returns:distribution:approve',
    sqlOnly: 'several records: every period of the distribution\'s year, the first still open',
    refuse: { reason: '{year} has a period still open: {month}', fix: 'Close every period of the year before approving its surplus.' },
  }),
]
