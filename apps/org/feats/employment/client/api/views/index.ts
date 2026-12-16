import { extend, lazy, icons, type Tone, type ViewHandle, type Extension } from '@cella/org-ui'
import { terms, type Employment, type Worker } from '../../../shared/models/worker.ts'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Contract = lazy(() => import('../../components/Contract.svelte'))
const Hire = lazy(() => import('../../components/Hire.svelte'))
const Panels = lazy(() => import('../../components/Panels.svelte'))
const Records = lazy(() => import('../../components/Records.svelte'))

const tone = (w: Worker): Tone => (w.employed ? 'positive' : 'neutral')
const standing = (w: Worker) => (w.employed ? 'worker' : 'former worker')

// A person's row as the employment adds to it, where they hold one: their
// standing and their contract as their chips show them.
type Row = Partial<Pick<Worker, 'job' | 'start' | 'until' | 'hours' | 'employed'> & { worker: string; contract: string }>

// The feat's client side, on core's people: each person's
// employment, member or not, a chip to filter and group by, with their
// job and contract; the people collection's New form, a hire with the
// worker's first device; and on a person's page their contract, a panel
// of their overview, and the Work tab: their employment records, core's
// attachments on the worker, what the grafts joining employment fill,
// and the panels plugins fill (`panels`).

// Employment owns no collection of its own: it only extends core's
// people, so it declares no handle and exports none.
export const views: readonly ViewHandle[] = Object.freeze([])

export const extensions: readonly Extension[] = [
  extend(people, {
    columns: [
      {
        key: 'worker',
        label: 'Worker',
        kind: 'badge',
        role: 'hidden',
        value: (r: Row) => r.worker ?? '',
        tone: (r: Row) => (r.employed ? 'positive' : 'neutral'),
      },
      { key: 'job', label: 'Job', role: 'sub', value: (r: Row) => r.job },
      { key: 'contract', label: 'Contract', kind: 'badge', role: 'hidden', value: (r: Row) => r.contract ?? '' },
      { key: 'start', label: 'Employed since', kind: 'date', role: 'hidden', value: (r: Row) => r.start },
    ],
    create: Hire,
    title: 'Hire',
    page: {
      properties: ({ worker: w }: Employment) =>
        w
          ? [
              { label: 'Worker', value: standing(w), kind: 'badge', tone: tone(w) },
              { label: 'Job', value: w.job, glyph: icons.Briefcase },
              { label: 'Contract', value: `${terms[w.contract].toLowerCase()}, ${w.hours} h a week`, glyph: icons.Signature },
              { label: 'Employed since', value: w.start, kind: 'date', lead: 'employed since' },
              ...(w.until ? [{ label: 'Until', value: w.until, kind: 'date' as const, lead: w.employed ? 'contract ends' : 'left' }] : []),
            ]
          : [],
      activity: ({ worker: w }: Employment) =>
        w
          ? [
              ...(w.until ? [{ at: w.until, text: w.employed ? 'contract ends' : 'left' }] : []),
              { at: w.start, text: 'started' },
              ...(w.hired !== w.start ? [{ at: w.hired, text: 'hire recorded' }] : []),
            ]
          : [],
      blocks: [Contract, { tab: peopleTabs.work, block: Records }, { tab: peopleTabs.work, block: Panels }],
    },
  }),
]
