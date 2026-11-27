import { lazy, icons, money, page, type ViewHandle } from '@cella/org-ui'
import { standing, standingTone, type Detail } from '../../../shared/models/invoice.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { invoices, invoicesTabs } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Lines = lazy(() => import('../../components/Lines.svelte'))
const Payments = lazy(() => import('../../components/Payments.svelte'))
const Send = lazy(() => import('../../components/Send.svelte'))

const invoicePage = page<any>(invoices, {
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
  related: (i: Detail) => [
    { label: 'Download PDF', sub: `${i.id}.pdf`, href: `/invoices/${i.id}/content` },
    { label: 'Download UBL', sub: `${i.id}.xml`, href: `/api/invoices/${i.id}?format=ubl` },
  ],
  activity: (i: Detail) => [
    ...i.payments.map((p) => ({ at: p.at, text: `received ${money(p.amount, i.currency)}, ${p.reference}` })),
    ...(i.voided ? [{ at: i.voided, text: 'voided' }] : []),
    ...(i.sent ? [{ at: i.sent, text: 'sent' }] : []),
    { at: i.issued, text: 'issued' },
  ],
  tabs: [invoicesTabs.overview, invoicesTabs.postings],
  layout: 'panels',
  body: Body,
  blocks: [Lines, Payments],
  actions: Send,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [invoices, invoicePage]
