import { lazy, page, type ViewHandle } from '@cella/org-ui'
import type { Detail } from '../../../shared/models/transaction.ts'
import { Body } from '@cella/org-body/app'
import { transactions } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Lines = lazy(() => import('../../components/Lines.svelte'))

const transactionPage = page<any>(transactions, {
  eyebrow: 'Transaction',
  title: (e: Detail) => e.label,
  subtitle: (e: Detail) => e.id,
  properties: (e: Detail) => [
    { label: 'Date', value: e.date, kind: 'date', lead: 'dated' },
    { label: 'Receipt', value: e.receipt, kind: 'mono', lead: 'receipt' },
    { label: 'Corrects', value: e.corrects, kind: 'mono', href: e.corrects ? `/transactions/${e.corrects}` : undefined, lead: 'corrects' },
  ],
  related: (e: Detail) => e.corrected.map((c) => ({ label: c, sub: 'corrects it', href: `/transactions/${c}` })),
  layout: 'panels',
  body: Body,
  blocks: [Lines],
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [transactions, transactionPage]
