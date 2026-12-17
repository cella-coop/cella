import type { App } from '@cella/org-ui'
import type { Held, Seat } from '@cella/org-circle/models'
import { mounted, extend, lazy } from '@cella/org-ui'
import { circles, circlesTabs } from '@cella/org-circle/bindings'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Circles = lazy(() => import('../../components/Circles.svelte'))
const Decides = lazy(() => import('../../components/Decides.svelte'))
const Members = lazy(() => import('../../components/Members.svelte'))
const Powers = lazy(() => import('../../components/Powers.svelte'))
const Seats = lazy(() => import('../../components/Seats.svelte'))

// The feat's seats, client side: a circle's seats, on its Roles tab; and on
// a member's Authority tab their seats and the mandates they hold through
// them, and every power they hold and by what; on their Membership tab
// the circles joining asks, and what a member decides, read back as
// sentences.
export const app: App = mounted('membership/seats', [], [
  extend(circles, {
    columns: [{ key: 'seated', label: 'Seated', kind: 'number', role: 'meta', value: (r: { seated?: number }) => r.seated ?? 0 }],
    look: { cards: ['purpose', 'seated'] },
    // Its seats are its Roles tab's, counted on its card; its overview
    // counts none, which its Roles panel summarises.
    page: {
      blocks: [{ tab: circlesTabs.roles, block: Members }],
    },
  }),
  extend(people, {
    columns: [{ key: 'circles', label: 'Circles', kind: 'mono', role: 'meta', value: (r: { circles?: string }) => r.circles }],
    page: {
      related: (d: { seats: Seat[]; held: Held[] }) =>
        d.seats.filter((s) => !s.until).map((s) => ({ label: s.circleName, sub: s.roleName ?? undefined, href: `/circles/${s.circle}` })),
      blocks: [{ tab: peopleTabs.authority, block: Seats }, { tab: peopleTabs.membership, block: Circles }, { tab: peopleTabs.membership, block: Decides }, { tab: peopleTabs.authority, block: Powers }],
    },
  }),
])
