import { mounted, extend, lazy, type App, type Tone } from '@cella/org-ui'
import type { OnMotion, OnProposal } from '../../../shared/models/consideration.ts'
import { motions, motionsTabs } from '@cella/org-motion/bindings'
import { proposals } from '@cella/org-proposal/bindings'

// Its components, each fetched only by a route that draws it.
const Ballot = lazy(() => import('../../components/Ballot.svelte'))
const Compare = lazy(() => import('../../components/Compare.svelte'))
const Motions = lazy(() => import('../../components/Motions.svelte'))
const Weighed = lazy(() => import('../../components/Weighed.svelte'))

const stages = ['draft', 'open', 'considering', 'adopted', 'withdrawn'] as const
type Stage = (typeof stages)[number]
const tones: Record<Stage, Tone> = { draft: 'neutral', open: 'accent', considering: 'warning', adopted: 'positive', withdrawn: 'negative' }

// The graft's client side: on a motion's overview the proposals it
// weighs, and their texts on its Proposals tab; on the proposals, each
// one's stage, under consideration while an open motion weighs it, as a
// board; and on a proposal's overview the motions that weighed it.
export const app: App = mounted('motion-proposal', [], [
  extend(motions, {
    page: {
      related: (d: OnMotion | null) => (d?.weighed ?? []).map((w) => ({ label: w.title ?? w.proposal, sub: `${w.proposal}@${w.revision}, ${w.outcome}`, href: `/proposals/${w.proposal}` })),
      blocks: [Weighed, Ballot, { tab: motionsTabs.proposals, block: Compare }],
    },
  }),
  extend(proposals, {
    columns: [
      {
        key: 'stage',
        label: 'Stage',
        kind: 'badge',
        role: 'meta',
        value: (r: { stage?: Stage }) => r.stage,
        tone: (r: { stage?: Stage }) => (r.stage ? tones[r.stage] : 'neutral'),
      },
      { key: 'weighing', label: 'Weighed by', kind: 'mono', role: 'hidden', value: (r: { weighing?: string | null }) => r.weighing },
    ],
    look: { layout: 'board', by: 'stage', lanes: { stage: [...stages] }, cards: ['circle', 'weighing'] },
    page: {
      properties: (d: OnProposal) => {
        const now = d.weighed.find((w) => w.outcome === 'weighing')
        return now ? [{ label: 'Under consideration', value: now.motion, href: `/motions/${now.motion}`, lead: 'weighed by' }] : []
      },
      related: (d: OnProposal) => d.weighed.map((w) => ({ label: w.motionTitle, sub: `${w.motion}, ${w.outcome}`, href: `/motions/${w.motion}` })),
      blocks: [Motions],
    },
  }),
])
