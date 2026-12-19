import { mounted, extend, date, type App } from '@cella/org-ui'
import type { Attended } from '../../../shared/models/attendance.ts'
import { meetings } from '@cella/org-meeting/bindings'
import { people } from '@cella/org-person/bindings'

// The graft's client side: how many came to each meeting, and on a
// member's page the meetings they were marked at, one its reader cannot
// read Restricted, linking nowhere, as a Ref they cannot read shows.
// Who was expected and the attendance block are meeting-membership's,
// which knows the seats.
export const app: App = mounted('meeting-membership', [], [
  extend(meetings, {
    columns: [{ key: 'present', label: 'Present', kind: 'number', role: 'hidden', value: (r: { present?: number }) => r.present ?? null }],
  }),
  extend(people, {
    page: {
      related: (a: Attended[]) =>
        a
          .slice(0, 6)
          .map((m) =>
            m.meeting === null || m.title === null || m.at === null ? { label: 'Restricted', sub: 'meeting' } : { label: m.title, sub: `${date(m.at)}, ${m.status}`, href: `/meetings/${m.meeting}` },
          ),
    },
  }),
])
export * as circles from './circles.ts'
