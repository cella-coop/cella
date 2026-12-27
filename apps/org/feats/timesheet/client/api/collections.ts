import { lazy, icons, collection } from '@cella/org-ui'
import { stateTone, type Entry, type Listed } from '../../shared/models/timesheet.ts'
import { people } from '@cella/org-person/bindings'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

// Its components, each fetched only by a route that draws it.
const Log = lazy(() => import('../components/Log.svelte'))

export const kind = (e: Entry) => (e.billable ? 'billable' : 'internal')

// The feat's client side: every entry in a table; logging time as the acting member; an entry's page, titled
// by its note, which opens on its member's month, submitted or approved
// from its header, then its notes; and its part of a person's page.

// Its columns read a row as listed, its New form as an entry, so it is
// untyped, as an App's view is.
export const timesheets = collection<any>('timesheets', {
  title: 'Timesheets',
  caption: 'Time entries by day; each member submits a month, and someone else approves it.',
  icon: icons.Clock,
  create: Log,
  columns: [
    { key: 'note', label: 'Entry', kind: 'title', role: 'title', value: (e: Listed) => e.note },
    { key: 'day', label: 'Day', kind: 'date', role: 'sub', value: (e: Listed) => e.day },
    { key: 'hours', label: 'Hours', kind: 'number', role: 'meta', value: (e: Listed) => e.hours },
    { key: 'billable', label: 'Kind', kind: 'badge', role: 'hidden', value: (e: Listed) => e.billable },
    { key: 'month', label: 'Month', kind: 'badge', role: 'hidden', value: (e: Listed) => e.month },
    { key: 'state', label: 'Timesheet', kind: 'badge', role: 'meta', value: (e: Listed) => e.state, tone: (e: Listed) => stateTone[e.state] },
    { key: 'member', label: 'Worker', kind: 'person', role: 'sub', value: (e: Listed) => e.member },
    // The worker's name, which charts by worker; the row shows the
    // worker as a person, the column above.
    { key: 'who', label: 'Worker name', kind: 'badge', role: 'hidden', record: people.name, value: (e: Listed) => e.who ?? undefined },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (e: Listed) => e.circle },
  ],
  // The approval queue: grouped by where each month stands, the
  // latest day first; the month and the circle stay in the drawer.
  look: { layout: 'table', by: 'state', sort: { field: 'day', dir: 'desc' }, hide: ['month', 'circle', 'who'], lanes: { state: ['open', 'submitted', 'approved'] } },
})
