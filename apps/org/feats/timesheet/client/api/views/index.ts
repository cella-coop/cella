import { extend, lazy, date, page, type ViewHandle, type Extension } from '@cella/org-ui'
import { stateTone, type Detail } from '../../../shared/models/timesheet.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { people } from '@cella/org-person/bindings'
import { timesheets, kind } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Period = lazy(() => import('../../components/Period.svelte'))
const Sheet = lazy(() => import('../../components/Sheet.svelte'))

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
export const extensions: readonly Extension[] = [
  extend(people, {}),
]

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [timesheets, timesheetPage]
