import type { App, Embed } from '@cella/org-ui'
import type { Asked, OnMotion } from '../../../shared/models/admission.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { motions } from '@cella/org-motion/bindings'
import { people } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Admits = lazy(() => import('../../components/Admits.svelte'))
const Named = lazy(() => import('../../components/Named.svelte'))

// The graft's client side: what a motion asks of members, the members
// its discussion names, drawn inside its messages, and the motions that
// ask something of a member.
export const app: App = mounted('membership-motion', [], [
  extend(motions, {
    page: {
      related: (d: OnMotion) => d.asked.map((x) => ({ label: x.name ?? x.member, sub: x.kind, href: `/people/${x.member}` })),
      blocks: [Admits],
      embeds: { member: { label: 'Member', block: Named } satisfies Embed<OnMotion> },
    },
  }),
  extend(people, {
    page: {
      related: (a: Asked[]) => a.map((x) => ({ label: x.motion, sub: x.kind, href: `/motions/${x.motion}` })),
    },
  }),
])
export * as circles from './circles.ts'
