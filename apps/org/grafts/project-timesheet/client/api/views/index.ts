import type { App } from '@cella/org-ui'
import type { Burn, Time as Spent } from '../../../shared/models/booking.ts'
import { base, lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Time = lazy(() => import('../../components/Time.svelte'))

// The graft's client side: each entry's project, a field the timesheets
// group and filter by; what each project's time spent of its
// budget; and on a project's Budget tab, its time, a table by member and
// entry the overview has no room for, with logging time against it.
export const app: App = {
  name: 'project-timesheet',
  extends: {
    timesheets: {
      columns: [
        { key: 'project', label: 'Project', kind: 'badge', role: 'meta', record: 'projects', value: (r: { project?: string }) => r.project },
        { key: 'project_id', label: 'Project id', kind: 'mono', role: 'hidden', of: 'projects', value: (r: { project_id?: string }) => r.project_id },
      ],
    },
    projects: {
      columns: [
        { key: 'hours', label: 'Hours', kind: 'number', role: 'hidden', value: (r: Burn) => r.hours },
        { key: 'used', label: 'Spent', kind: 'money', role: 'hidden', currency: base, value: (r: Burn) => r.used },
      ],
      page: {
        figures: (t: Spent) => [
          { label: 'Hours', value: t.hours, kind: 'number' },
          { label: 'Spent', currency: base, value: t.spent, kind: 'money' },
        ],
        blocks: [{ tab: 'budget', block: Time }],
      },
    },
  },
}
