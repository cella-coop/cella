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
// Budget tab, one its reader cannot read drawn as Restricted.
export const app: App = mounted('invoice-project', [], [
  extend(invoices, {
    columns: [{ key: 'project', label: 'Project', role: 'hidden', record: projects.name, value: (r: { project?: string }) => r.project }],
    page: {
      properties: (c: Charged) => [
        {
          label: 'Project',
          // A project its reader cannot read: Restricted, linking nowhere.
          value: c.project ? (c.project.title ?? 'Restricted') : null,
          href: c.project?.id ? `/projects/${c.project.id}` : undefined,
        },
      ],
      related: (c: Charged) =>
        !c.project ? [] : c.project.id && c.project.title !== null ? [{ label: c.project.title, sub: 'project', href: `/projects/${c.project.id}` }] : [{ label: 'Restricted', sub: 'project' }],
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
      // An invoice billing it that its reader cannot read, as a Ref they
      // cannot read shows: Restricted, an invoice, linking nowhere.
      related: (i: Invoiced) => i.invoices.filter((x) => x.id === null).map(() => ({ label: 'Restricted', sub: 'invoice' })),
      blocks: [{ tab: projectsTabs.budget, block: Invoices }],
    },
  }),
])
