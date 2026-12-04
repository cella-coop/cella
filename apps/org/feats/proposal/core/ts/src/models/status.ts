import { lifecycle } from '@cella/org-models'
import type { Lifecycle } from '@cella/org-ui/models'

// A proposal's lifecycle (architecture.md, "Lifecycles"): drafted, open
// for discussion, then adopted or withdrawn. Drafting makes a proposal, a
// draft, its column's DEFAULT, and is no move; its authors publish a draft
// and withdraw a draft or an open one, and a motion adopts an open one,
// each on its day. Saving its body, revising it and adding an author
// leave its state as it is. Its SQL comes from it: `cella check feats`
// holds its states equal to proposal.proposal's CHECK, and proposal's
// conformance test holds that CHECK and its trigger's moves to it.
export const status = lifecycle({
  column: 'proposal.state',
  states: [
    { value: 'draft', category: 'unstarted' },
    { value: 'open', category: 'started' },
    { value: 'adopted', category: 'completed' },
    { value: 'withdrawn', category: 'cancelled', tone: 'negative' },
  ],
  moves: {
    'proposal:proposal:publish': { from: ['draft'], to: 'open', stamp: 'opened' },
    'proposal:proposal:withdraw': { from: ['draft', 'open'], to: 'withdrawn', stamp: 'ended' },
    'proposal:proposal:adopt': { from: ['open'], to: 'adopted', stamp: 'ended' },
  },
}) satisfies Lifecycle
