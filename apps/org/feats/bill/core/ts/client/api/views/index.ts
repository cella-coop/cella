import { lazy, icons, type App } from '@cella/org-ui'
import { categories, overdue, type Detail, type Listed } from '../../../shared/models/bill.ts'
import { status } from '../../../shared/models/status.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Lines = lazy(() => import('../../components/Lines.svelte'))
const Record = lazy(() => import('../../components/Record.svelte'))
const Status = lazy(() => import('../../components/Status.svelte'))

const category = (b: Listed) => categories.find((c) => c.code === b.category)?.label ?? b.category

// The feat's client side: the bills, a new one recorded with its lines,
// and a bill's page with its next write, which opens on its lines, its
// VAT by rate and its totals, then its notes; its postings in a tab.
export const app: App = {
  name: 'bill',
  collections: {
    bills: {
      view: {
        title: 'Bills',
        caption: 'What suppliers bill the coop, approved within a mandate and paid from the bank',
        icon: icons.Receipt,
        create: Record,
        columns: [
          { key: 'supplier', label: 'Supplier', kind: 'title', role: 'title', value: (b: Listed) => b.supplier },
          { key: 'label', label: 'For', role: 'sub', value: (b: Listed) => b.label },
          { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (b: Listed) => b.id },
          { key: 'reference', label: 'Their reference', kind: 'mono', role: 'hidden', value: (b: Listed) => b.reference },
          { key: 'category', label: 'Category', kind: 'badge', role: 'hidden', value: (b: Listed) => b.category },
          { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (b: Listed) => b.due },
          { key: 'total', label: 'Total', kind: 'money', role: 'meta', currency: (b: Listed) => b.currency, value: (b: Listed) => b.total },
          { key: 'standing', label: 'Status', kind: 'status', states: status, role: 'meta', value: (b: Listed) => b.standing, tone: (b: Listed) => overdue(b.standing) ?? 'neutral' },
          { key: 'net', label: 'Before VAT', kind: 'money', role: 'hidden', currency: (b: Listed) => b.currency, value: (b: Listed) => b.net },
          { key: 'vat', label: 'VAT', kind: 'money', role: 'hidden', currency: (b: Listed) => b.currency, value: (b: Listed) => b.vat },
          { key: 'issued', label: 'Dated', kind: 'date', role: 'hidden', value: (b: Listed) => b.issued },
          { key: 'recorded', label: 'Recorded', kind: 'date', role: 'hidden', value: (b: Listed) => b.recorded },
          { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (b: Listed & { circle?: string | null }) => b.circle },
        ],
        // The approval queue first: grouped by standing, the soonest due
        // first.
        look: { by: 'standing', sort: { field: 'due', dir: 'asc' }, lanes: { standing: ['overdue', 'recorded', 'approved', 'paid'] } },
      },
      page: {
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
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'postings', label: 'Postings' },
        ],
        layout: 'panels',
        body: Body,
        blocks: [Lines],
        actions: Status,
        // Its forms' writes show their result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
