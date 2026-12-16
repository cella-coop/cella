import { lazy, date, icons, collection, page, type Added, type ViewHandle } from '@cella/org-ui'
import { stateTone, type Detail, type Entry, type Listed } from '../../../shared/models/timesheet.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Log = lazy(() => import('../../components/Log.svelte'))
const Period = lazy(() => import('../../components/Period.svelte'))
const Sheet = lazy(() => import('../../components/Sheet.svelte'))

const kind = (e: Entry) => (e.billable ? 'billable' : 'internal')

// The feat's client side: every entry in a table; logging time as the acting member; an entry's page, titled
// by its note, which opens on its member's month, submitted or approved
// from its header, then its notes; and its part of a person's page.

// Its columns read a row as listed, its New form as an entry, so it is
// untyped, as an App's view is.
const timesheets = collection<any>('timesheets', {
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
    { key: 'who', label: 'Worker name', kind: 'badge', role: 'hidden', record: 'people', value: (e: Listed) => e.who ?? undefined },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (e: Listed) => e.circle },
  ],
  // The approval queue: grouped by where each month stands, the
  // latest day first; the month and the circle stay in the drawer.
  look: { layout: 'table', by: 'state', sort: { field: 'day', dir: 'desc' }, hide: ['month', 'circle', 'who'], lanes: { state: ['open', 'submitted', 'approved'] } },
})

const timesheetPage = page<any>(timesheets, {
  eyebrow: 'Time entry',
  title: (e: Detail) => e.note || `${e.hours} h on ${date(e.day)}`,
  subtitle: (e: Detail) => e.id,
  properties: (e: Detail) => [
    { label: 'Timesheet', value: e.state, kind: 'badge', tone: stateTone[e.state], lead: 'timesheet' },
    { label: 'Kind', value: kind(e), kind: 'badge' },
    { label: 'Day', value: e.day, kind: 'date', lead: 'worked' },
    { label: 'Member', value: e.member, kind: 'person', href: `/people/${e.member}` },
  ],
  figures: (e: Detail) => [{ label: 'Hours', value: e.hours, kind: 'number' }],
  layout: 'panels',
  body: Body,
  blocks: [Period],
  actions: Sheet,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// On core's people, a person's months, which the feat serves there and
// its `hoursFor` plug draws: declared, so a person's page reads them as
// its own part, which a host's socket hands the plug. Core's specs hold
// no extension of another's collection, so it stays beside its views,
// which the shell mounts with them.
export const extensions: Record<string, Added> = {
  people: {},
}

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [timesheets, timesheetPage]
