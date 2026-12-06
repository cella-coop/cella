import { lazy, icons, type App } from '@cella/org-ui'
import { terms, type Motion, type Detail } from '../../../shared/models/motion.ts'
import { intended } from '../../../shared/models/evolve.ts'

// Its components, each fetched only by a route that draws it.
const Close = lazy(() => import('../../components/Close.svelte'))
const Create = lazy(() => import('../../components/Create.svelte'))
const Discussion = lazy(() => import('../../components/Discussion.svelte'))
const Effects = lazy(() => import('../../components/Effects.svelte'))
const Text = lazy(() => import('../../components/Text.svelte'))
const Vote = lazy(() => import('../../components/Vote.svelte'))
const Card = lazy(() => import('../../components/Card.svelte'))

// The feat's client side: the motions, open first, a new one with what
// it decides, and a motion's page with its body and then its Vote widget,
// the stances given and its close, with what it does
// and what the close carried; its deliberation is the shared thread
// under its Overview, not a tab of its own.
export const app: App = {
  name: 'motion',
  collections: {
    motions: {
      view: {
        title: 'Motions',
        icon: icons.Scales,
        create: Create,
        columns: [
          { key: 'title', label: 'Motion', kind: 'title', role: 'title', value: (d: Motion) => d.title },
          { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (d: Motion) => d.id },
          { key: 'circle', label: 'Circle', kind: 'circle', role: 'meta', value: (d: Motion) => d.circle },
          { key: 'method', label: 'Method', role: 'hidden', value: (d: Motion) => d.method },
          { key: 'procedure', label: 'Procedure', kind: 'badge', role: 'hidden', value: (d: Motion) => d.procedure },
          { key: 'deadline', label: 'Deadline', kind: 'date', role: 'meta', value: (d: Motion) => d.deadline },
        ],
        // By circle, the nearest deadline first; membership-motion's state
        // makes it a board.
        look: { by: 'circle', sort: { field: 'deadline', dir: 'asc' } },
      },
      page: {
        eyebrow: 'Motion',
        // Its card inside any body, through core's embed socket.
        embed: { label: 'Motion', block: Card },
        title: (d: Detail) => d.title,
        subtitle: (d: Detail) => d.id,
        // Its deadline and its close are the Vote panel's header's, so the
        // drawer leaves them out.
        properties: (d: Detail) => [
          { label: 'Procedure', value: `${d.terms.label.charAt(0).toLowerCase()}${d.terms.label.slice(1)}`, glyph: icons.Scales, lead: 'by' },
          ...(terms(d.terms) === d.terms.label.toLowerCase() ? [] : [{ label: 'Terms', value: terms(d.terms), glyph: icons.ListChecks, lead: 'needs' }]),
          { label: 'Circle', value: d.circleName, href: `/circles/${d.circle}` },
          { label: 'Put by', value: d.authorName, href: `/circles/${d.authorCircle}`, lead: 'put by' },
          { label: 'Proposed', value: d.proposed, kind: 'date' },
          { label: 'Cutoff', value: d.cutoff === null ? null : `receipt ${d.cutoff}`, kind: 'mono', lead: 'counted to' },
        ],
        related: (d: Detail) => [{ label: d.circleName, sub: 'circle', href: `/circles/${d.circle}` }],
        activity: (d: Detail) => d.given.map((g) => ({ at: g.at, who: g.member, text: `${g.stance}, receipt ${g.receipt}` })),
        // The motion itself, its body, and then the data central to
        // it, each its own view: who stands where on it, what it does, to
        // the mandates and at its close, and the proposals it weighs in
        // full, which motion-proposal fills and is not shown where it is
        // pruned.
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'stances', label: 'Stances' },
          { id: 'effects', label: 'Effects' },
          { id: 'proposals', label: 'Proposals' },
        ],
        layout: 'body',
        body: Text,
        blocks: [Vote, { tab: 'effects', block: Effects }],
        // The deliberation, under the Activity like any record's.
        comment: Discussion,
        actions: Close,
        // Its close shows its result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
export * as circles from './circles.ts'
