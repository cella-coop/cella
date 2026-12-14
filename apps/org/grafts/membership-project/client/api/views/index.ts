import type { App } from '@cella/org-ui'
import type { Pot } from '../../../shared/models/share.ts'
import { base, lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Crew = lazy(() => import('../../components/Crew.svelte'))
const Held = lazy(() => import('../../components/Held.svelte'))
const Shares = lazy(() => import('../../components/Shares.svelte'))

// The graft's client side: what each project has shared out of its
// budget, a project's shares and granting one in its Budget tab, its
// crew, its lead and its members, set in its People property's popover, and a member's
// shares under Own and decide.
export const app: App = {
  name: 'membership-project',
  extends: {
    projects: {
      columns: [{ key: 'shared', label: 'Shared', kind: 'money', role: 'hidden', currency: base, value: (r: { shared: number }) => r.shared }],
      page: {
        // What it shared of its budget, once it shared any.
        figures: (p: Pot) => (p.shared ? [{ label: 'Shared', currency: base, value: p.shared, kind: 'money' }] : []),
        properties: (p: Pot) => [
          {
            label: 'People',
            value: null,
            people: [...new Set([...(p.lead ? [p.lead.address] : []), ...p.crew.map((m) => m.address)])],
            edit: { block: Crew, data: p },
          },
        ],
        blocks: [{ tab: 'budget', block: Shares }],
      },
    },
    people: {
      page: { blocks: [{ tab: 'membership', block: Held }] },
    },
  },
}
