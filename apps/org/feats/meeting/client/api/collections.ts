import { lazy, icons, collection, tabs } from '@cella/org-ui'
import type { Meeting } from '../../shared/models/meeting.ts'
import { status } from '../../shared/models/status.ts'
import { circles } from '@cella/org-circle/bindings'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// The collection's handle, in a module of its own so the feat's parts
// extend it by its import (architecture/axioms.md, "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

// The meetings on a calendar by the day they meet, and a new one.
export const meetings = collection<Meeting>('meetings', {
  title: 'Meetings',
  caption: 'Circles meeting: their agendas, who came, and their minutes',
  icon: icons.ChatsCircle,
  create: Create,
  columns: [
    { key: 'title', label: 'Meeting', kind: 'title', role: 'title', value: (m: Meeting) => m.title },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'sub', record: circles.name, value: (m: Meeting) => m.circle },
    { key: 'at', label: 'When', kind: 'date', role: 'meta', value: (m: Meeting) => m.at },
    { key: 'place', label: 'Place', role: 'hidden', value: (m: Meeting) => m.place },
    { key: 'items', label: 'Items', kind: 'number', role: 'hidden', value: (m: Meeting) => m.items },
    { key: 'length', label: 'Minutes', kind: 'number', role: 'hidden', value: (m: Meeting) => m.length },
    { key: 'status', label: 'Status', kind: 'status', states: status, role: 'meta', value: (m: Meeting) => m.status },
  ],
  // A month of meetings, each tinted by its circle, which the legend
  // names, so its card shows where and how it stands.
  look: { layout: 'calendar', on: 'at', span: 'month', by: 'circle', sort: { field: 'at', dir: 'asc' } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const meetingsTabs = tabs({ overview: 'Overview', agenda: 'Agenda' })
