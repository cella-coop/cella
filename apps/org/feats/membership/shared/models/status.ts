import { lifecycle } from '@cella/org-models'
import type { Lifecycle } from '@cella/org-ui/models'

// A membership's lifecycle (architecture/record-changes.md, "Lifecycles"), each state
// under the word its chip says: invited, then a member, suspended a
// while, a former member at the end. The house's tones stay: a member
// positive, suspended wanting attention, a former member at rest, not a
// success. Inviting or applying makes a membership, invited, and is no
// move; admitting, suspending, reinstating, excluding and withdrawing
// move it, each stamping its day. Its guards keep their own rules, which
// read more of the membership than a move's: `membership.ends` judges
// three commands by the one the write is. `cella check feats` holds its
// states equal to membership.member's CHECK, and membership's
// conformance test holds that CHECK and its trigger's moves to it.
export const status = lifecycle({
  column: 'member.status',
  states: [
    { value: 'invited', category: 'unstarted', label: 'invited' },
    { value: 'active', category: 'started', tone: 'positive', label: 'member' },
    { value: 'suspended', category: 'started', tone: 'warning', label: 'suspended' },
    { value: 'exited', category: 'completed', tone: 'neutral', label: 'former member' },
  ],
  moves: {
    'membership:member:admit': { from: ['invited'], to: 'active', stamp: 'since' },
    'membership:member:suspend': { from: ['active'], to: 'suspended', stamp: 'suspended' },
    'membership:member:reinstate': { from: ['suspended'], to: 'active', stamp: 'reinstated' },
    'membership:member:exclude': { from: ['active', 'suspended'], to: 'exited', stamp: 'exited' },
    'membership:member:withdraw': { from: ['active', 'suspended'], to: 'exited', stamp: 'exited' },
  },
}) satisfies Lifecycle
