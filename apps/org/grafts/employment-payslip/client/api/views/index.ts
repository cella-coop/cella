import type { App } from '@cella/org-ui'
import type { Pay } from '../../../shared/models/pay.ts'
import { mounted, extend, base, lazy } from '@cella/org-ui'
import { payslips } from '@cella/org-payslip/bindings'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Payslips = lazy(() => import('../../components/Payslips.svelte'))

// The graft's client side: whose each payslip is, each worker's salary,
// and a worker's salary on their page and their payslips in its
// Work tab.
export const app: App = mounted('employment-payslip', [], [
  extend(payslips, {
    columns: [{ key: 'name', label: 'Worker name', role: 'hidden', value: (r: { name?: string }) => r.name ?? '' }],
  }),
  extend(people, {
    // Each salary in its own currency, never the base: two workers paid
    // in two currencies read as two units.
    columns: [{
      key: 'salary',
      label: 'Gross salary',
      kind: 'money',
      role: 'hidden',
      currency: (r: { salary_currency?: string | null }) => r.salary_currency ?? undefined,
      value: (r: { salary?: number }) => r.salary ?? null,
    }],
    page: {
      figures: (p: Pay) => (p.salary ? [{ label: 'Gross salary', currency: p.currency ?? base, value: p.salary, kind: 'money' }] : []),
      blocks: [{ tab: peopleTabs.work, block: Payslips }],
    },
  }),
])
