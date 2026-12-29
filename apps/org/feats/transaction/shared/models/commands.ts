import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // an entry always has both sides; sums of entries commute. Keeping the
  // books is a duty with no limit. Entries posted together stand or fall
  // together, unless the caller asks each alone, as an import does
  'transaction:transaction:post': confluent({ power: 'record-entry', atomic: 'caller' }),
  // a payment to a supplier, the supplier role against the bank: an entry like any other, so
  // it commutes; what it takes from the bank is capped by the mandate, and
  // a call leaves the bank whole or not
  'transaction:transaction:pay': confluent({ power: 'pay-supplier', amount: 'amount', atomic: true }),
  // names the entry it corrects; whether it also needs a vote is a
  // circle setting, not part of the label. Corrections posted together
  // correct together
  'transaction:transaction:adjust': ordered({ base: 'corrected', power: 'record-entry', atomic: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'transaction:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
