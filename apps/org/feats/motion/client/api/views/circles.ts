import type { App } from '@cella/org-ui'
import type { Proposing } from '../../../shared/models/circles.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { circles, circlesTabs, mandates } from '@cella/org-circle/bindings'
import { motions, motionsTabs } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Grants = lazy(() => import('../../components/Grants.svelte'))
const Mandates = lazy(() => import('../../components/Mandates.svelte'))
const OpenBooks = lazy(() => import('../../components/OpenBooks.svelte'))
const Policies = lazy(() => import('../../components/Policies.svelte'))
const Revise = lazy(() => import('../../components/Revise.svelte'))

// The feat's circles, client side: on a circle's page, the open motions
// about it; in its Settings tab, the mandates granted to its roles and to
// it, and proposing to grant, change or revoke one; in its Policies tab,
// its policies in force and, on the assembly's, open books' disclosure
// values; on a mandate's page, changing or revoking it; on a motion's
// page, what its actions do to the mandates.
export const app: App = mounted('motion/circles', [], [
  extend(circles, {
    page: {
      // The circle deciding about it, but the assembly's own, which
      // answers to none.
      properties: (p: Proposing | null) => (p && p.decider.id !== p.circle ? [{ label: 'Decided by', value: p.decider.name, href: `/circles/${p.decider.id}`, lead: 'answers to' }] : []),
      related: (p: Proposing | null) => (p?.open ?? []).map((o) => ({ label: o.title, sub: `open until ${o.deadline}`, href: `/motions/${o.motion}` })),
      blocks: [
        { tab: circlesTabs.policies, block: Policies },
        { tab: circlesTabs.policies, block: OpenBooks },
        { tab: circlesTabs.settings, block: Grants },
      ],
    },
  }),
  extend(mandates, {
    page: {
      actions: Revise,
    },
  }),
  extend(motions, {
    page: {
      blocks: [{ tab: motionsTabs.effects, block: Mandates }],
    },
  }),
])
