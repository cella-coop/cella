import { lazy, icons, collection, tabs, type Tone } from '@cella/org-ui'
import { states, type Proposal, type State } from '../../shared/models/proposal.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture.md,
// "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

// The states read as a lifecycle: in the making, open for discussion,
// then adopted or withdrawn.
export const tones: Record<State, Tone> = { draft: 'neutral', open: 'accent', adopted: 'positive', withdrawn: 'negative' }

// The proposals, as a board by state, and a new one.
export const proposals = collection<Proposal>('proposals', {
  title: 'Proposals',
  icon: icons.Scroll,
  create: Create,
  columns: [
    { key: 'title', label: 'Proposal', kind: 'title', role: 'title', value: (p: Proposal) => p.title },
    { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (p: Proposal) => p.id },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'meta', value: (p: Proposal) => p.circle },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (p: Proposal) => p.state, tone: (p: Proposal) => tones[p.state] },
    { key: 'revision', label: 'Revision', kind: 'number', role: 'hidden', value: (p: Proposal) => p.revision },
    { key: 'authors', label: 'Authors', kind: 'number', role: 'hidden', value: (p: Proposal) => p.authors },
    { key: 'created', label: 'Drafted', kind: 'date', role: 'hidden', value: (p: Proposal) => p.created },
    { key: 'opened', label: 'Opened', kind: 'date', role: 'meta', value: (p: Proposal) => p.opened },
  ],
  look: { layout: 'board', by: 'state', lanes: { state: [...states] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const proposalsTabs = tabs({ overview: 'Overview', revisions: 'Revisions' })
