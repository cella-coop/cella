import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact from a supplier; the same supplier's reference recorded twice
  // merges into one bill, so each item of a call stands alone
  'bill:bill:record': confluent({ power: 'record-bill', atomic: false }),
  // decides the bill once, within the approver's limit for its total; a
  // call is approved whole or not
  'bill:bill:approve': ordered({ power: 'approve-bill', amount: 'amount', atomic: true }),
  // money leaves the bank, once, within the payer's limit; a call paid
  // whole or not
  'bill:bill:pay': ordered({ power: 'pay-supplier', amount: 'amount', atomic: true }),
  // each save carries the whole merged snapshot, so the later receipt holds every edit before it
  'bill:body:save': confluent({ power: 'discuss', atomic: true }),
} satisfies Commands
