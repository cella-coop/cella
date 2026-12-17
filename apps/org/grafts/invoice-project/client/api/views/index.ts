import type { App } from '@cella/org-ui'
import type { Charged, Invoiced } from '../../../shared/models/charge.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, amountsIn, figuresIn, lazy } from '@cella/org-ui'
import { invoices } from '@cella/org-invoice/bindings'
import { projects, projectsTabs } from '@cella/org-project/bindings'

// Its components, each fetched only by a route that draws it.
const Invoices = lazy(() => import('../../components/Invoices.svelte'))
const Project = lazy(() => import('../../components/Project.svelte'))

// The graft's client side: the project an invoice bills and the form that
// names it; what each project invoiced, and a project's invoices in its
// Budget tab.
export const app: App = mounted('invoice-project', [], [
  extend(invoices, {
    columns: [{ key: 'project', label: 'Project', role: 'hidden', record: projects.name, value: (r: { project?: string }) => r.project }],
    page: {
      properties: (c: Charged) => [{ label: 'Project', value: c.project?.title ?? null, href: c.project ? `/projects/${c.project.id}` : undefined }],
      related: (c: Charged) => (c.project ? [{ label: c.project.title, sub: 'project', href: `/projects/${c.project.id}` }] : []),
      blocks: [Project],
      // Naming its project shows it at once, by its own evolve.
      intends: intended,
    },
  }),
  extend(projects, {
    // Per currency, each in its own: no sum of unlike ones.
    columns: [{ key: 'invoiced', label: 'Invoiced', role: 'hidden', value: (r: { invoiced?: { currency: string; amount: string }[] }) => amountsIn(r.invoiced) }],
    page: {
      figures: (i: Invoiced) => figuresIn('Invoiced', i.nets),
      blocks: [{ tab: projectsTabs.budget, block: Invoices }],
    },
  }),
])
