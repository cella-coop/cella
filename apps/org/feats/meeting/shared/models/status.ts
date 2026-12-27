import { lifecycle } from '@cella/org-models'
import type { Lifecycle } from '@cella/org-ui/models'

// A meeting's lifecycle (architecture/record-changes.md, "Lifecycles"): scheduled, then
// held or cancelled, each settled on its day. Scheduling makes a meeting,
// scheduled, its column's DEFAULT, and is no move; holding and cancelling
// move it, each stamping `settled`. Its rules and its SQL come from it:
// `cella check feats` holds its states equal to meeting.meeting's CHECK,
// and meeting's conformance test holds that CHECK and its trigger's
// moves to it.
export const status = lifecycle({
  column: 'meeting.status',
  states: [
    { value: 'scheduled', category: 'unstarted' },
    { value: 'held', category: 'completed' },
    { value: 'cancelled', category: 'cancelled' },
  ],
  moves: {
    'meeting:meeting:hold': { from: ['scheduled'], to: 'held', stamp: 'settled' },
    'meeting:meeting:cancel': { from: ['scheduled'], to: 'cancelled', stamp: 'settled' },
  },
}) satisfies Lifecycle
