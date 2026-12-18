import type { App } from '@cella/org-ui'
import type { Burn, Time as Spent } from '../../../shared/models/booking.ts'
import { mounted, extend, base, lazy } from '@cella/org-ui'
import { projects, projectsTabs } from '@cella/org-project/bindings'
import { timesheets } from '@cella/org-timesheet/bindings'

// Its components, each fetched only by a route that draws it.
const Time = lazy(() => import('../../components/Time.svelte'))

// The graft's client side: each entry's project, a field the timesheets
// group and filter by; what each project's time spent of its
// budget; and on a project's Budget tab, its time, a table by member and
// entry the overview has no room for, with logging time against it, an
// entry or a project its reader cannot read shown as Restricted.
export const app: App = mounted('project-timesheet', [], [
  extend(timesheets, {
    columns: [
      { key: 'project', label: 'Project', kind: 'badge', role: 'meta', record: projects.name, value: (r: { project?: string }) => r.project },
      { key: 'project_id', label: 'Project id', kind: 'mono', role: 'hidden', of: projects.name, value: (r: { project_id?: string }) => r.project_id },
    ],
  }),
  extend(projects, {
    columns: [
      { key: 'hours', label: 'Hours', kind: 'number', role: 'hidden', value: (r: Burn) => r.hours },
      { key: 'used', label: 'Spent', kind: 'money', role: 'hidden', currency: base, value: (r: Burn) => r.used },
    ],
    page: {
      figures: (t: Spent) => [
        { label: 'Hours', value: t.hours, kind: 'number' },
        { label: 'Spent', currency: base, value: t.spent, kind: 'money' },
      ],
      // A time entry booked to it that its reader cannot read, as a Ref
      // they cannot read shows: Restricted, an entry, linking nowhere.
      related: (t: Spent) => t.entries.filter((e) => e.id === null).map(() => ({ label: 'Restricted', sub: 'entry' })),
      blocks: [{ tab: projectsTabs.budget, block: Time }],
    },
  }),
])
