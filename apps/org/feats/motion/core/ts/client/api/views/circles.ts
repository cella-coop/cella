import type { App } from '@cella/org-ui'
import type { Proposing } from '../../../shared/models/circles.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Mandates = lazy(() => import('../../components/Mandates.svelte'))
const OpenBooks = lazy(() => import('../../components/OpenBooks.svelte'))
const Policies = lazy(() => import('../../components/Policies.svelte'))
const Put = lazy(() => import('../../components/Put.svelte'))
const Revise = lazy(() => import('../../components/Revise.svelte'))

// The feat's circles, client side: on a circle's page, proposing to
// grant, change or revoke a mandate, the open motions about it, its
// policies in force and, on the assembly's, open books' disclosure
// values; on a mandate's page, changing or revoking it; on a motion's
// page, what its actions do to the mandates.
export const app: App = {
  name: 'motion/circles',
  extends: {
    circles: {
      page: {
        // The circle deciding about it, but the assembly's own, which
        // answers to none.
        properties: (p: Proposing | null) => (p && p.decider.id !== p.circle ? [{ label: 'Decided by', value: p.decider.name, href: `/circles/${p.decider.id}`, lead: 'answers to' }] : []),
        related: (p: Proposing | null) => (p?.open ?? []).map((o) => ({ label: o.title, sub: `open until ${o.deadline}`, href: `/motions/${o.motion}` })),
        blocks: [
          { tab: 'policies', block: Policies },
          { tab: 'policies', block: OpenBooks },
        ],
        actions: Put,
      },
    },
    mandates: {
      page: {
        actions: Revise,
      },
    },
    motions: {
      page: {
        blocks: [{ tab: 'effects', block: Mandates }],
      },
    },
  },
}
