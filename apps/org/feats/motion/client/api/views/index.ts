import { lazy, icons, page, type ViewHandle } from '@cella/org-ui'
import { motions, motionsTabs } from '../collections.ts'
import { terms, type Motion, type Detail } from '../../../shared/models/motion.ts'
import { intended } from '../../../shared/models/evolve.ts'

// Its components, each fetched only by a route that draws it.
const Close = lazy(() => import('../../components/Close.svelte'))
const Discussion = lazy(() => import('../../components/Discussion.svelte'))
const Effects = lazy(() => import('../../components/Effects.svelte'))
const Text = lazy(() => import('../../components/Text.svelte'))
const Vote = lazy(() => import('../../components/Vote.svelte'))
const Card = lazy(() => import('../../components/Card.svelte'))

// A motion's page with its body and then its Vote widget, the stances
// given and its close, with what it does and what the close carried;
// its deliberation is the shared thread under its Overview, not a tab
// of its own.
const motionPage = page<Detail>(motions, {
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
  tabs: [motionsTabs.overview, motionsTabs.stances, motionsTabs.effects, motionsTabs.proposals],
  layout: 'body',
  body: Text,
  blocks: [Vote, { tab: motionsTabs.effects, block: Effects }],
  // The deliberation, under the Activity like any record's.
  comment: Discussion,
  actions: Close,
  // It predicts none of its writes: its close is a verdict, pending until
  // the notary answers.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [motions, motionPage]
export * as circles from './circles.ts'
