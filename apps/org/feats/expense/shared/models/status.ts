import { lifecycle } from '@cella/org-models'
import type { Lifecycle } from '@cella/org-ui/models'

// An expense's lifecycle (architecture/record-changes.md, "Lifecycles"), in the board's
// order: the way forward, then the way out. Claiming makes an expense, a
// draft, its column's DEFAULT, and is no move; a draft is edited in place,
// an update leaving it a draft no move, its figures changing only then.
// Submitting, approving, refusing and reimbursing move it, each on its
// day; submitted and approved are both under way, approved the later;
// refused ends it, and stays negative. Its SQL comes from it: `cella
// check feats` holds its states equal to expense.expense's CHECK, and
// expense's conformance test holds that CHECK and its trigger's moves to
// it.
export const status = lifecycle({
  column: 'expense.status',
  states: [
    { value: 'draft', category: 'unstarted' },
    { value: 'submitted', category: 'started' },
    { value: 'approved', category: 'started' },
    { value: 'reimbursed', category: 'completed' },
    { value: 'refused', category: 'cancelled', tone: 'negative' },
  ],
  moves: {
    'expense:expense:submit': { from: ['draft'], to: 'submitted', stamp: 'submitted' },
    'expense:expense:approve': { from: ['submitted'], to: 'approved', stamp: 'decided' },
    'expense:expense:refuse': { from: ['submitted'], to: 'refused', stamp: 'decided' },
    'expense:expense:reimburse': { from: ['approved'], to: 'reimbursed', stamp: 'reimbursed' },
  },
  editable: ['draft'],
}) satisfies Lifecycle
