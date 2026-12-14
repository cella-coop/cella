import { lazy, icons, money, type App } from '@cella/org-ui'
import { standing, standingTone, type Detail, type Listed } from '../../../shared/models/invoice.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'

// Its components, each fetched only by a route that draws it.
const Issue = lazy(() => import('../../components/Issue.svelte'))
const Lines = lazy(() => import('../../components/Lines.svelte'))
const Payments = lazy(() => import('../../components/Payments.svelte'))
const Send = lazy(() => import('../../components/Send.svelte'))

// The feat's client side: the invoices, a new invoice, and an invoice's
// page, which opens on its panels: its lines and totals, then its
// payments and standing, then its notes; its postings in a tab.
export const app: App = {
  name: 'invoice',
  collections: {
    invoices: {
      view: {
        title: 'Invoices',
        icon: icons.Receipt,
        create: Issue,
        columns: [
          { key: 'id', label: 'Invoice', kind: 'title', role: 'title', value: (i: Listed) => i.id },
          { key: 'bill_to', label: 'Bills', role: 'sub', value: (i: Listed) => i.bill_to },
          { key: 'label', label: 'Label', role: 'sub', value: (i: Listed) => i.label },
          { key: 'issued', label: 'Issued', kind: 'date', role: 'hidden', value: (i: Listed) => i.issued },
          { key: 'total', label: 'Total', kind: 'money', role: 'hidden', currency: (i: Listed) => i.currency, value: (i: Listed) => i.total },
          { key: 'owed', label: 'Owed', kind: 'money', role: 'meta', currency: (i: Listed) => i.currency, value: (i: Listed) => i.owed },
          { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (i: Listed) => i.due },
          { key: 'state', label: 'Standing', kind: 'badge', role: 'meta', value: (i: Listed) => i.state, tone: (i: Listed) => standingTone[i.state] },
          { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (i: Listed & { circle?: string }) => i.circle },
        ],
        // Grouped by standing, overdue first, what someone acts on; the
        // soonest due first. Its calendar places each on the day it is due.
        look: { by: 'state', sort: { field: 'due', dir: 'asc' }, on: 'due', lanes: { state: ['overdue', 'partial', 'unpaid', 'paid', 'overpaid', 'voided'] } },
      },
      page: {
        eyebrow: 'Invoice',
        title: (i: Detail) => i.label,
        subtitle: (i: Detail) => i.id,
        // Who it bills, where a client's chip does not already name them;
        // its due day is the Payments panel's header's but once voided.
        properties: (i: Detail) => [
          { label: 'Bills', value: i.bill_to, glyph: icons.Receipt, lead: 'bills' },
          { label: 'Standing', value: standing(i), kind: 'badge', tone: standingTone[standing(i)] },
          { label: 'Issued', value: i.issued, kind: 'date' },
          ...(i.voided ? [{ label: 'Due', value: i.due, kind: 'date' as const }] : []),
          { label: 'Sent', value: i.sent, kind: 'date' },
          ...(i.bill_address ? [{ label: 'Billed at', value: i.bill_address.replaceAll('\n', ', '), glyph: icons.MapPinSimple }] : []),
          ...(i.voided ? [{ label: 'Voided', value: i.voided, kind: 'date' as const }, { label: 'Why', value: i.reason, glyph: icons.ChatCircle, lead: 'reason' }] : []),
        ],
        related: (i: Detail) => [{ label: 'Download PDF', sub: `${i.id}.pdf`, href: `/invoices/${i.id}/content` }],
        activity: (i: Detail) => [
          ...i.payments.map((p) => ({ at: p.at, text: `received ${money(p.amount, i.currency)}, ${p.reference}` })),
          ...(i.voided ? [{ at: i.voided, text: 'voided' }] : []),
          ...(i.sent ? [{ at: i.sent, text: 'sent' }] : []),
          { at: i.issued, text: 'issued' },
        ],
        tabs: [
          { id: 'overview', label: 'Overview' },
          { id: 'postings', label: 'Postings' },
        ],
        layout: 'panels',
        body: Body,
        blocks: [Lines, Payments],
        actions: Send,
        // Its forms' writes show their result at once, by its own evolve.
        intends: intended,
      },
    },
  },
}
