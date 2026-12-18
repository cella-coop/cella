import type { App } from '@cella/org-ui'
import type { Filed, Spent as Spending } from '../../../shared/models/rebill.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { expenses } from '@cella/org-expense/bindings'
import { projects, projectsTabs } from '@cella/org-project/bindings'

// Its components, each fetched only by a route that draws it.
const Project = lazy(() => import('../../components/Project.svelte'))
const Spent = lazy(() => import('../../components/Spent.svelte'))

// The graft's client side: the project an expense is billed on to, in the
// list and on its page, and what each project's members spent for it, on
// the project's Budget tab.
export const app: App = mounted('expense-project', [], [
  extend(expenses, {
    columns: [{ key: 'project', label: 'Project', kind: 'badge', role: 'hidden', value: (r: { project: string }) => r.project }],
    page: {
      // A project its reader cannot read: Restricted, linking nowhere.
      related: (f: Filed) =>
        f.restricted ? [{ label: 'Restricted', sub: 'billed on to' }] : f.project ? [{ label: f.title ?? f.project, sub: 'billed on to', href: `/projects/${f.project}` }] : [],
      blocks: [Project],
      // Filing it under a project shows it there at once, by its own
      // evolve.
      intends: intended,
    },
  }),
  extend(projects, {
    page: {
      // An expense filed under it that its reader cannot read, as a Ref
      // they cannot read shows: Restricted, an expense, linking nowhere.
      related: (s: Spending) => s.expenses.filter((e) => e.id === null).map(() => ({ label: 'Restricted', sub: 'expense' })),
      blocks: [{ tab: projectsTabs.budget, block: Spent }],
    },
  }),
])
