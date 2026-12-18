import { mounted, extend, lazy, date, type App } from '@cella/org-ui'
import type { OnMeeting, Sitting } from '../../../shared/models/tabled.ts'
import { meetings, meetingsTabs } from '@cella/org-meeting/bindings'
import { motions } from '@cella/org-motion/bindings'

// Its components, each fetched only by a route that draws it.
const Tabled = lazy(() => import('../../components/Tabled.svelte'))

// The graft's client side: under a meeting's agenda the motions it
// tables and where each stands, and tabling one; on a motion's page,
// the meetings it is tabled at. An end its reader cannot read is
// Restricted, linking nowhere, as a Ref they cannot read shows.
export const app: App = mounted('meeting-motion', [], [
  extend(meetings, {
    page: {
      related: (d: OnMeeting) =>
        d.tabled.map((t) => (t.motion ? { label: t.motion.title, sub: t.motion.id, href: `/motions/${t.motion.id}` } : { label: 'Restricted', sub: t.title })),
      blocks: [{ tab: meetingsTabs.agenda, block: Tabled }],
    },
  }),
  extend(motions, {
    page: {
      related: (s: Sitting[]) =>
        s.map((m) =>
          m.meeting === null || m.title === null || m.at === null ? { label: 'Restricted', sub: 'meeting' } : { label: m.title, sub: `${date(m.at)}, ${m.status}`, href: `/meetings/${m.meeting}` },
        ),
    },
  }),
])
