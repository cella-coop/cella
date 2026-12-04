import { lazy, icons, short, toneOf, type App } from '@cella/org-ui'
import type { Membership, Status } from '../models/member.ts'
import { status } from '../models/status.ts'
import { intended } from '../models/evolve.ts'

// Its components, each fetched only by a route that draws it.
const Device = lazy(() => import('./blocks/Device.svelte'))
const Invite = lazy(() => import('./blocks/Invite.svelte'))
const Joining = lazy(() => import('./blocks/Joining.svelte'))
const Rights = lazy(() => import('./blocks/Rights.svelte'))
const Standing = lazy(() => import('./blocks/Standing.svelte'))
const Withdraw = lazy(() => import('./blocks/Withdraw.svelte'))
const Erase = lazy(() => import('./blocks/Erase.svelte'))

// A person's row as the membership adds to it, where they hold one.
type Row = { status?: Status; member?: string; since?: string | null; shares?: number }

// The feat's client side, on core's people: each person's
// membership, a chip to filter and group by; the people collection's
// New form, an invitation and its link; and on a person's page where
// they stand as a member, a panel of their overview, and their
// membership in its Membership tab: the steps joining asks, and
// what a member owns and decides, which the grafts joining membership
// fill beside the feat's own.
export const app: App = {
  name: 'membership',
  extends: {
    people: {
      columns: [
        { key: 'member', label: 'Member', kind: 'badge', role: 'hidden', value: (r: Row) => r.member ?? '', tone: (r: Row) => (r.status ? toneOf(status, r.status) : 'neutral') },
        { key: 'shares', label: 'Shares', kind: 'number', role: 'hidden', value: (r: Row) => r.shares },
        { key: 'since', label: 'Member since', kind: 'date', role: 'hidden', value: (r: Row) => r.since },
      ],
      create: Invite,
      title: 'Invite to join',
      page: {
        properties: ({ member: m, first: f }: Membership) => [
          ...(m
            ? [
                { label: 'Member', value: m.status, kind: 'status' as const, states: status },
                { label: 'Invited', value: m.invited, kind: 'date' as const },
                { label: 'Member since', value: m.since, kind: 'date' as const },
                ...(m.suspended ? [{ label: 'Suspended', value: m.suspended, kind: 'date' as const }] : []),
                ...(m.reinstated ? [{ label: 'Reinstated', value: m.reinstated, kind: 'date' as const }] : []),
                ...(m.exited ? [{ label: 'Exited', value: m.exited, kind: 'date' as const }] : []),
              ]
            : []),
          ...(f
            ? [
                { label: 'First device', value: `${f.label} · ${short(f.key, 12)}`, kind: 'mono' as const, glyph: icons.DeviceMobile, lead: 'first device' },
                { label: 'Took up', value: f.accepted, kind: 'date' as const, lead: 'took up the invite' },
              ]
            : []),
        ],
        blocks: [
          Standing,
          { tab: 'membership', block: Joining },
          { tab: 'membership', block: Device },
          { tab: 'membership', block: Rights },
          { tab: 'membership', block: Withdraw },
          { tab: 'membership', block: Erase },
        ],
        // Its forms' writes show their result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
export * as seats from './seats.ts'
