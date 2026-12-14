import { lazy, icons, type App, type Tone } from '@cella/org-ui'
import { states, type Page, type Proposal, type State } from '../../../shared/models/proposal.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Actions = lazy(() => import('../../components/Actions.svelte'))
const Create = lazy(() => import('../../components/Create.svelte'))
const History = lazy(() => import('../../components/History.svelte'))
const Revisions = lazy(() => import('../../components/Revisions.svelte'))
const Comments = lazy(() => import('../../components/Comments.svelte'))

// The states read as a lifecycle: in the making, open for discussion,
// then adopted or withdrawn.
const tones: Record<State, Tone> = { draft: 'neutral', open: 'accent', adopted: 'positive', withdrawn: 'negative' }

// The feat's client side: the proposals, as a board by state, a new one,
// and a proposal's page, its working text its body, which its authors
// edit together, its revisions under it and in full on their own tab,
// its threads under its Activity, and its publishing and withdrawal in
// its header.
export const app: App = {
  name: 'proposal',
  collections: {
    proposals: {
      view: {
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
        look: { layout: 'board', by: 'state', lanes: { state: [...states] }, cards: ['circle', 'opened'] },
      },
      page: {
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
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'revisions', label: 'Revisions' },
        ],
        layout: 'body',
        body: Body,
        blocks: [Revisions, { tab: 'revisions', block: History }],
        actions: Actions,
        // Its forms' writes show their result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
