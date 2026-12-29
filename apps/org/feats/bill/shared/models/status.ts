import { lifecycle } from '@cella/org-models'
import type { Lifecycle } from '@cella/org-ui/models'

// A bill's lifecycle (architecture/record-changes.md, "Lifecycles"): recorded, approved,
// paid. Recording makes a bill, recorded, its column's DEFAULT, and is no
// move; approving and paying move it, each on its day. Overdue is no
// status of its: its standing reads it from its due day, beside these.
// Its rules and its SQL come from it: `cella check feats` holds its
// states equal to bill.bill's CHECK, and bill's conformance test holds
// that CHECK and its trigger's moves to it.
export const status = lifecycle({
  column: 'bill.status',
  states: [
    { value: 'recorded', category: 'unstarted' },
    { value: 'approved', category: 'started' },
    { value: 'paid', category: 'completed' },
  ],
  moves: {
    'bill:bill:approve': { from: ['recorded'], to: 'approved', stamp: 'approved' },
    'bill:bill:pay': { from: ['approved'], to: 'paid', stamp: 'paid' },
  },
}) satisfies Lifecycle
