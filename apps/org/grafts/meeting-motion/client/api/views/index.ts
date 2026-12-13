import { lazy, date, type App } from '@cella/org-ui'
import type { OnMeeting, Sitting } from '../../../shared/models/tabled.ts'

// Its components, each fetched only by a route that draws it.
const Tabled = lazy(() => import('../../components/Tabled.svelte'))

// The graft's client side: under a meeting's agenda the motions it
// tables and where each stands, and tabling one; on a motion's page,
// the meetings it is tabled at.
export const app: App = {
  name: 'meeting-motion',
  extends: {
    meetings: {
      page: {
        related: (d: OnMeeting) => d.tabled.map((t) => ({ label: t.name, sub: t.motion, href: `/motions/${t.motion}` })),
        blocks: [{ tab: 'agenda', block: Tabled }],
      },
    },
    motions: {
      page: {
        related: (s: Sitting[]) => s.map((m) => ({ label: m.title, sub: `${date(m.at)}, ${m.status}`, href: `/meetings/${m.meeting}` })),
      },
    },
  },
}
