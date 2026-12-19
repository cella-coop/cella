import type { App } from '@cella/org-ui'
import type { Pot } from '../../../shared/models/share.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, base, lazy } from '@cella/org-ui'
import { people, peopleTabs } from '@cella/org-person/bindings'
import { projects, projectsTabs } from '@cella/org-project/bindings'

// Its components, each fetched only by a route that draws it.
const ProjectMembers = lazy(() => import('../../components/ProjectMembers.svelte'))
const Held = lazy(() => import('../../components/Held.svelte'))
const Shares = lazy(() => import('../../components/Shares.svelte'))

// The graft's client side: what each project has shared out of its
// budget, a project's shares and granting one in its Budget tab, its
// project members, the lead and the rest, set in its People property's popover,
// one its reader cannot read drawn in its Related as Restricted, and a
// member's shares under Own and decide.
export const app: App = mounted('membership-project', [], [
  extend(projects, {
    columns: [{ key: 'shared', label: 'Shared', kind: 'money', role: 'hidden', currency: base, value: (r: { shared: number }) => r.shared }],
    page: {
      // What it shared of its budget, once it shared any.
      figures: (p: Pot) => (p.shared ? [{ label: 'Shared', currency: base, value: p.shared, kind: 'money' }] : []),
      properties: (p: Pot) => [
        {
          label: 'People',
          value: null,
          people: [...new Set([p.lead, ...p.placed].flatMap((m) => (m?.address ? [m.address] : [])))],
          edit: { block: ProjectMembers, data: p },
        },
      ],
      // A lead or a project member its reader cannot read, as a Ref they
      // cannot read shows: Restricted, by their role, linking nowhere.
      related: (p: Pot) => [
        ...(p.lead && p.lead.address === null ? [{ label: 'Restricted', sub: 'lead' }] : []),
        ...p.placed.filter((m) => m.address === null).map(() => ({ label: 'Restricted', sub: 'member' })),
      ],
      blocks: [{ tab: projectsTabs.budget, block: Shares }],
      // A pick in its People popover shows the project members at once, by its own
      // evolve.
      intends: intended,
    },
  }),
  extend(people, {
    page: { blocks: [{ tab: peopleTabs.membership, block: Held }] },
  }),
])
