import type { App } from '@cella/org-ui'
import type { OnMeeting } from '../../../shared/models/roll.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { meetings, meetingsTabs } from '@cella/org-meeting/bindings'

// Its components, each fetched only by a route that draws it.
const Attendance = lazy(() => import('../../components/Attendance.svelte'))

// The graft's client side: on a meeting's page, whether it is quorate,
// and under its agenda who is expected and who came, marking oneself and
// recording others.
export const app: App = mounted('meeting-membership/circles', [], [
  extend(meetings, {
    columns: [{ key: 'quorate', label: 'Seats present', role: 'hidden', value: (r: { quorate?: string }) => r.quorate ?? null }],
    page: {
      properties: (m: OnMeeting | null) =>
        m
          ? [
              {
                label: 'Present',
                value: `${m.quorum.present} of ${m.quorum.seats}, ${m.quorum.needed} needed`,
                kind: 'badge' as const,
                lead: 'present',
                tone: m.quorum.present >= m.quorum.needed ? ('positive' as const) : ('warning' as const),
              },
            ]
          : [],
      blocks: [{ tab: meetingsTabs.agenda, block: Attendance }],
      // Marking oneself or recording a member shows the mark, and the
      // quorum, at once, by its own evolve.
      intends: intended,
    },
  }),
])
