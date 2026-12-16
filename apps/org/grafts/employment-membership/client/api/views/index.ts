import { mounted, extend, lazy, date, type App, type Event, type Tone } from '@cella/org-ui'
import type { Path, Stage } from '../../../shared/models/path.ts'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const PathBlock = lazy(() => import('../../components/Path.svelte'))

const tones: Record<Stage, Tone> = { employee: 'neutral', candidate: 'accent', invited: 'accent', member: 'positive', gone: 'neutral' }

// The probation in a person's activity; their hire is employment's.
const events = (p: Path | null): Event[] => (p?.probation ? [{ at: p.probation, text: `candidate, on probation to ${date(p.probationEnd)}` }] : [])

// The graft's client side: each person's stage on their way to membership,
// a hidden column to filter by; on their page, the path they took and
// their probation in the activity. The application is
// membership-motion's.
export const app: App = mounted('employment-membership', [], [
  extend(people, {
    columns: [
      {
        key: 'stage',
        label: 'Path',
        kind: 'badge',
        role: 'hidden',
        value: (r: { stage?: Stage }) => r.stage ?? '',
        tone: (r: { stage?: Stage }) => tones[r.stage ?? 'employee'],
      },
    ],
    // People grouped by where they stand on the path: members,
    // candidates and former members are the coop's real split.
    look: { by: 'stage', lanes: { stage: ['employee', 'candidate', 'invited', 'member', 'gone'] } },
    page: {
      blocks: [{ tab: peopleTabs.membership, block: PathBlock }],
      activity: events,
    },
  }),
])
