import { extend, lazy, icons, short, toneOf, type ViewHandle, type Extension } from '@cella/org-ui'
import type { Membership, Status } from '../../../shared/models/member.ts'
import { status } from '../../../shared/models/status.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Device = lazy(() => import('../../components/Device.svelte'))
const Invite = lazy(() => import('../../components/Invite.svelte'))
const Joining = lazy(() => import('../../components/Joining.svelte'))
const Rights = lazy(() => import('../../components/Rights.svelte'))
const Standing = lazy(() => import('../../components/Standing.svelte'))
const Withdraw = lazy(() => import('../../components/Withdraw.svelte'))
const Erase = lazy(() => import('../../components/Erase.svelte'))
const Records = lazy(() => import('../../components/Records.svelte'))

// A person's row as the membership adds to it, where they hold one.
type Row = { status?: Status; member?: string; since?: string | null; shares?: number }

// The feat's client side: it owns no collection of its own.
export const views: readonly ViewHandle[] = Object.freeze([])

// On core's people: each person's membership, a chip to filter and
// group by; the people collection's New form, an invitation and its
// link; and on a person's page where they stand as a member, a panel
// of their overview, and their membership in its Membership tab: the
// steps joining asks, their records on file, and what a member owns
// and decides, which the grafts joining membership fill beside this.
// Core's specs hold no extension of another's collection, so it stays
// beside its views, which the shell mounts with them.
export const extensions: readonly Extension[] = [
  extend(people, {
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
        { tab: peopleTabs.membership, block: Joining },
        { tab: peopleTabs.membership, block: Device },
        { tab: peopleTabs.membership, block: Rights },
        { tab: peopleTabs.membership, block: Withdraw },
        { tab: peopleTabs.membership, block: Erase },
        { tab: peopleTabs.membership, block: Records },
      ],
      // Its forms' writes show their result at once, by its own evolve.
      intends: intended,
    },
  }),
]
export * as seats from './seats.ts'
