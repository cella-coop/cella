import { lazy, page, card, type ViewHandle } from '@cella/org-ui'
import { type Page } from '../../../shared/models/proposal.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { proposals, proposalsTabs, tones } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Actions = lazy(() => import('../../components/Actions.svelte'))
const History = lazy(() => import('../../components/History.svelte'))
const Revisions = lazy(() => import('../../components/Revisions.svelte'))
const Comments = lazy(() => import('../../components/Comments.svelte'))

// Its card names the circle it is in and when it opened.
const proposalCard = card(proposals, ['circle', 'opened'])

// A proposal's page, its working text its body, which its authors edit
// together, its revisions under it and in full on their own tab, its
// threads under its Activity, and its publishing and withdrawal in its
// header. What it reads, the proposal with its body and its thread, is
// untyped, as an App's page's is.
const proposalPage = page<any>(proposals, {
  comment: Comments,
  eyebrow: 'Proposal',
  title: (p: Page) => p.title,
  subtitle: (p: Page) => p.id,
  properties: (p: Page) => [
    { label: 'State', value: p.state, kind: 'badge', tone: tones[p.state] },
    { label: 'Circle', value: p.circleName, href: `/circles/${p.circle}`, lead: 'in' },
    ...(p.joint ? [{ label: 'Authored by', value: p.jointName ?? p.joint, href: `/circles/${p.joint}`, lead: 'by' }] : []),
    {
      label: 'Authors',
      value: p.names.map((n) => n.name).join(', '),
      people: p.names.map((n) => n.person),
      ...(p.authoring && p.addable.length
        ? { edit: { kind: 'pick' as const, write: 'author', field: 'person', current: null, options: p.addable } }
        : {}),
    },
    { label: 'Revision', value: p.revision === null ? null : `${p.id}@${p.revision}`, kind: 'mono', lead: 'at' },
    ...(p.motion ? [{ label: 'Adopted by', value: p.motion, href: `/motions/${p.motion}`, lead: 'adopted by' }] : []),
    { label: 'Drafted', value: p.created, kind: 'date' },
    { label: 'Opened', value: p.opened, kind: 'date' },
    { label: p.state === 'adopted' ? 'Adopted' : 'Withdrawn', value: p.ended, kind: 'date' },
  ],
  activity: (p: Page) => [
    { at: p.created, text: 'drafted' },
    ...(p.opened ? [{ at: p.opened, text: 'published' }] : []),
    ...p.revisions.map((r) => ({ at: r.revised, text: `revised as ${r.id}${r.note ? `: ${r.note}` : ''}` })),
    ...(p.ended ? [{ at: p.ended, text: p.state === 'adopted' ? `adopted by ${p.motion} at ${p.id}@${p.adopted}` : 'withdrawn' }] : []),
  ],
  tabs: [proposalsTabs.overview, proposalsTabs.revisions],
  layout: 'body',
  body: Body,
  blocks: [Revisions, { tab: proposalsTabs.revisions, block: History }],
  actions: Actions,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// The feat's client side, by core's specs, which the shell mounts.
export const views: ViewHandle[] = [proposals, proposalPage, proposalCard]
