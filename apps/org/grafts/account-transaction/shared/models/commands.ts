import { confluent, type Commands } from '@cella/org-commands'
import type { Open } from '@cella/org-account/models'
import type { Entry } from '@cella/org-transaction/models'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // an entry carried over from the last tool's books: entries add up in
  // any order, and an account it opens twice keeps the first label; each
  // entry of a call carried alone
  'account-transaction:entry:carry': confluent({ power: 'carry-books', atomic: false }),
} satisfies Commands

// An entry carried over, with the accounts it names that the chart may
// lack, each with its label.
export interface Carryover extends Entry {
  accounts: Open[]
}
