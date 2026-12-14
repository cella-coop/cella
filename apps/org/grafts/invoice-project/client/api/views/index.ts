import type { App } from '@cella/org-ui'
import type { Charged, Invoiced } from '../../../shared/models/charge.ts'
import { amountsIn, figuresIn, lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Invoices = lazy(() => import('../../components/Invoices.svelte'))
const Project = lazy(() => import('../../components/Project.svelte'))

// The graft's client side: the project an invoice bills and the form that
// names it; what each project invoiced, and a project's invoices in its
// Budget tab.
export const app: App = {
  name: 'invoice-project',
  extends: {
    invoices: {
      columns: [{ key: 'project', label: 'Project', role: 'hidden', record: 'projects', value: (r: { project?: string }) => r.project }],
      page: {
        properties: (c: Charged) => [{ label: 'Project', value: c.project?.title ?? null, href: c.project ? `/projects/${c.project.id}` : undefined }],
        related: (c: Charged) => (c.project ? [{ label: c.project.title, sub: 'project', href: `/projects/${c.project.id}` }] : []),
        blocks: [Project],
      },
    },
    projects: {
      // Per currency, each in its own: no sum of unlike ones.
      columns: [{ key: 'invoiced', label: 'Invoiced', role: 'hidden', value: (r: { invoiced?: { currency: string; amount: string }[] }) => amountsIn(r.invoiced) }],
      page: {
        figures: (i: Invoiced) => figuresIn('Invoiced', i.nets),
        blocks: [{ tab: 'budget', block: Invoices }],
      },
    },
  },
}
