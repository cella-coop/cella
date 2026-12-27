import { lazy, icons, collection, tabs, type Tone } from '@cella/org-ui'
import type { Project, State } from '../../shared/models/project.ts'
import { circles } from '@cella/org-circle/bindings'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

export const tones: Record<State, Tone> = { active: 'accent', done: 'positive' }

export const progress = (p: Project) => (p.total ? `${p.completed} / ${p.total}` : 'none')

// The feat's client side: the projects as a gallery of cards, a new
// project, and a project's page, its summary under its title, and after
// its Overview three tabs: its Tasks, which the graft joining tasks
// fills; its Milestones; and its Budget, beside which the grafts joining
// time, expenses, invoices and members' shares set what each spends of it.
export const projects = collection('projects', {
  title: 'Projects',
  icon: icons.Briefcase,
  create: Create,
  columns: [
    { key: 'title', label: 'Project', kind: 'title', role: 'title', value: (p: Project) => p.title },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'sub', record: circles.name, value: (p: Project) => p.circle },
    { key: 'progress', label: 'Milestones', role: 'meta', value: progress },
    { key: 'next', label: 'Next', role: 'hidden', value: (p: Project) => p.next },
    { key: 'budget', label: 'Budget', kind: 'money', role: 'hidden', currency: (p: Project) => p.currency, value: (p: Project) => p.budget },
    { key: 'started', label: 'Started', kind: 'date', role: 'hidden', value: (p: Project) => p.started },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (p: Project) => p.state, tone: (p: Project) => tones[p.state] },
    { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (p: Project) => p.due },
  ],
  // A board by state, a swimlane for each circle, the soonest due
  // first (the operator, 20 Nov).
  look: { layout: 'board', columns: 'state', by: 'circle', sort: { field: 'due', dir: 'asc' }, lanes: { state: ['active', 'done'] } },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const projectsTabs = tabs({ overview: 'Overview', tasks: 'Tasks', milestones: 'Milestones', budget: 'Budget' })
