import { lazy, icons, page, type ViewHandle } from '@cella/org-ui'
import { overdue, type Detail } from '../../../shared/models/bill.ts'
import { status } from '../../../shared/models/status.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { bills, billsTabs, category } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Lines = lazy(() => import('../../components/Lines.svelte'))
const Status = lazy(() => import('../../components/Status.svelte'))

const billPage = page<any>(bills, {
  eyebrow: 'Bill',
  title: (b: Detail) => b.supplier,
  subtitle: (b: Detail) => b.id,
  properties: (b: Detail) => [
    { label: 'Status', value: b.standing, kind: 'status', states: status, tone: overdue(b.standing) },
    { label: 'For', value: b.label, glyph: icons.Receipt, lead: 'for' },
    { label: 'Their reference', value: b.reference, kind: 'mono', lead: 'their ref' },
    { label: 'Category', value: `${category(b)}, ${b.category}`, kind: 'badge' },
    { label: 'Dated', value: b.issued, kind: 'date' },
    { label: 'Due', value: b.due, kind: 'date', tone: overdue(b.standing) },
  ],
  activity: (b: Detail) => [
    ...(b.paid ? [{ at: b.paid, text: 'paid' }] : []),
    ...(b.approved ? [{ at: b.approved, text: 'approved', who: b.approver ?? undefined }] : []),
    { at: b.recorded, text: 'recorded', who: b.recorder },
  ],
  tabs: [billsTabs.overview, billsTabs.postings],
  layout: 'panels',
  body: Body,
  blocks: [Lines],
  actions: Status,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [bills, billPage]
