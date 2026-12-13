import { lazy, icons, type App, type Tone } from '@cella/org-ui'
import type { Person } from '../../../shared/models/person.ts'
import type { Ask } from '../../../shared/models/inbox.ts'
import { columns } from '../../components/devices.ts'

// Its components, each fetched only by a route that draws it.
const Account = lazy(() => import('../../components/Account.svelte'))
const Devices = lazy(() => import('../../components/Devices.svelte'))
const Profile = lazy(() => import('../../components/Profile.svelte'))

// How each kind of ask stands out: what only the person can give first.
const asking: Record<string, Tone> = { stance: 'accent', mention: 'accent', approval: 'warning', invitation: 'positive', meeting: 'neutral' }

// Core person's client side as the shell mounts it: the people
// collection, everyone the coop knows, and a person's page, which the
// feats fill with the membership and the employment they hold, and the grafts
// joining them with the rest; the inbox, what waits on the acting person;
// and every device.
export const app: App = {
  name: 'person',
  collections: {
    // What waits on the acting person, each linking to where it is done;
    // the sidebar counts it.
    inbox: {
      view: {
        group: 'home',
        title: 'Inbox',
        caption: 'What waits on you: stances to take, approvals, invitations, meetings to answer and mentions.',
        icon: icons.Tray,
        columns: [
          { key: 'what', label: 'What', kind: 'title', role: 'title', value: (a: Ask) => a.what },
          { key: 'about', label: 'About', role: 'sub', value: (a: Ask) => a.about },
          { key: 'kind', label: 'Kind', kind: 'badge', role: 'meta', value: (a: Ask) => a.kind, tone: (a: Ask) => asking[a.kind] ?? 'neutral' },
          { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (a: Ask) => a.due },
          { key: 'since', label: 'Since', kind: 'date', role: 'hidden', value: (a: Ask) => a.since },
        ],
        // Grouped by kind, what is due soonest first, and an ask with no
        // due date after those with one, the longest waiting first.
        look: {
          layout: 'list',
          by: 'kind',
          sort: { field: 'due', dir: 'asc' },
          then: { field: 'since', dir: 'asc' },
          lanes: { kind: ['stance', 'approval', 'meeting', 'mention', 'invitation'] },
        },
        empty: 'Nothing waits on you.',
        linked: false,
        href: (a: Ask) => a.href,
        counted: true,
      },
    },
    people: {
      view: {
        title: 'People',
        caption: 'Everyone the coop knows: its members and its workers, each by the address they sign with.',
        // One person, as each record of it is; a circle wears a group.
        icon: icons.User,
        columns: [
          { key: 'name', label: 'Name', kind: 'title', role: 'title', value: (p: Person) => p.name },
          { key: 'address', label: 'Address', kind: 'text', role: 'hidden', value: (p: Person) => p.address },
        ],
        look: { sort: { field: 'name', dir: 'asc' } },
      },
      page: {
        eyebrow: 'Person',
        title: (p: Person) => p.name,
        subtitle: (p: Person) => p.address,
        properties: (p: Person) => [{ label: 'Address', value: p.address, glyph: icons.Envelope }],
        // Four tabs, which the feats and grafts on a person fill: their
        // membership, joining and what they own and decide; their work,
        // employment, timesheets, payslips and records on file; and their
        // authority, seats, powers and the devices that sign for them.
        // Their tasks, expenses and the rest are jumps in Related.
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'membership', label: 'Membership' },
          { id: 'work', label: 'Work' },
          { id: 'authority', label: 'Authority' },
        ],
        // A person keeps no body; their overview is where they stand, as
        // a member and as a worker, the panels those feats add.
        layout: 'panels',
        blocks: [{ tab: 'authority', block: Devices }],
        actions: Profile,
      },
    },
    devices: {
      // Which are still live, the newest first.
      view: {
        group: 'platform',
        subgroup: 'Personal',
        title: 'Devices',
        icon: icons.SealCheck,
        columns,
        look: { by: 'state', sort: { field: 'enrolled', dir: 'desc' }, lanes: { state: ['active', 'revoked'] } },
        linked: false,
      },
    },
  },
  // The acting person's own settings, first under Personal: their name,
  // contact details and theme, and their devices.
  settings: {
    account: {
      subgroup: 'Personal',
      title: 'Account',
      caption: 'Your name, how to reach you, your theme and the devices that sign your writes.',
      icon: icons.UserCircle,
      block: Account,
      // The address a person signs with, which nothing changes.
      properties: (d: Person) => [{ label: 'Address', lead: 'signs as', value: d.address }],
    },
  },
}
