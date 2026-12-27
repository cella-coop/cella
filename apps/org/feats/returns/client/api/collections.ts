import { lazy, icons, collection, tabs } from '@cella/org-ui'
import { stage, stageTone, type Distribution } from '../../shared/models/distribution.ts'
import { termsTone, type Terms } from '../../shared/models/terms.ts'
import type { Statement } from '../../shared/models/statement.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Draft = lazy(() => import('../components/Draft.svelte'))

// A row as its collection lists it: its state, and how terms divide, as
// the list shows them.
type Staged = Distribution & { state: ReturnType<typeof stage> }

type Divided = Omit<Terms, 'basis'> & { basis: string; state: string }

// The feat's client side: each year's distribution, opening on its split,
// the statutes' terms for the work share, opening on their clauses, and
// each worker's statement of their part, opening on it basis by basis;
// each page's notes at the foot of its panels; a distribution's approval
// and payment show at once, by its evolve.
export const distributions = collection('distributions', {
  title: 'Distributions',
  caption: 'Each year’s surplus, split as the statutes and the law require',
  icon: icons.ChartPie,
  create: Draft,
  columns: [
    { key: 'year', label: 'Year', kind: 'title', role: 'title', value: (d: Distribution) => String(d.year) },
    { key: 'surplus', label: 'Surplus', kind: 'money', role: 'meta', currency: (d: Distribution) => d.currency, value: (d: Distribution) => d.surplus },
    { key: 'work', label: 'Work share', kind: 'money', role: 'hidden', currency: (d: Distribution) => d.currency, value: (d: Distribution) => d.work },
    { key: 'legal', label: 'Legal reserve', kind: 'money', role: 'hidden', currency: (d: Distribution) => d.currency, value: (d: Distribution) => d.legal },
    { key: 'development', label: 'Development fund', kind: 'money', role: 'hidden', currency: (d: Distribution) => d.currency, value: (d: Distribution) => d.development },
    { key: 'interest', label: 'Interest', kind: 'money', role: 'hidden', currency: (d: Distribution) => d.currency, value: (d: Distribution) => d.interest },
    { key: 'basis', label: 'Work share by', kind: 'badge', role: 'hidden', value: (d: Distribution) => d.basis },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (d: Staged) => d.state, tone: (d: Staged) => stageTone[d.state] },
  ],
  // One a year: a list, the latest first.
  look: { layout: 'list' },
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const distributionsTabs = tabs({ overview: 'Overview', split: 'By basis', return: 'Return' })

// Its columns read a row as terms or as divided, so it is untyped, as an
// App's view is.
export const bases = collection<any>('bases', {
  title: 'Returns',
  caption: 'The statutes’ terms for the work share: how it divides, what of it buys shares, and the most interest capital earns',
  icon: icons.SealCheck,
  columns: [
    { key: 'from', label: 'From', kind: 'title', role: 'title', value: (t: Terms) => String(t.from) },
    { key: 'basis', label: 'Divides', role: 'sub', value: (t: Divided) => t.basis },
    { key: 'capital', label: 'In shares %', kind: 'number', role: 'hidden', value: (t: Terms) => t.capital },
    { key: 'interest', label: 'Interest at most %', kind: 'number', role: 'hidden', value: (t: Terms) => t.interest },
    { key: 'adopted', label: 'Adopted on', kind: 'date', role: 'hidden', value: (t: Terms) => t.adopted },
    { key: 'state', label: 'State', kind: 'badge', role: 'meta', value: (t: Divided) => t.state, tone: (t: Divided) => termsTone(t.state) },
  ],
})

export const statements = collection('statements', {
  title: 'Statements',
  caption: 'Each worker’s part of each year’s work share',
  icon: icons.Receipt,
  columns: [
    { key: 'name', label: 'Worker', kind: 'title', role: 'title', value: (s: Statement & { name?: string }) => s.name ?? s.worker },
    { key: 'year', label: 'Year', kind: 'badge', role: 'hidden', value: (s: Statement) => String(s.year) },
    { key: 'worker', label: 'Person', kind: 'person', role: 'hidden', value: (s: Statement) => s.worker },
    { key: 'salary', label: 'By pay', kind: 'money', role: 'hidden', currency: (s: Statement) => s.currency, value: (s: Statement) => s.salary },
    { key: 'hours', label: 'By time', kind: 'money', role: 'hidden', currency: (s: Statement) => s.currency, value: (s: Statement) => s.hours },
    { key: 'equal', label: 'Equal', kind: 'money', role: 'hidden', currency: (s: Statement) => s.currency, value: (s: Statement) => s.equal },
    { key: 'amount', label: 'Part', kind: 'money', role: 'meta', currency: (s: Statement) => s.currency, value: (s: Statement) => s.amount },
  ],
  // Each year's work share, the latest first, its largest part first.
  look: { layout: 'list', by: 'year', sort: { field: 'amount', dir: 'desc' } },
  empty: 'A statement is drawn for each worker when the assembly approves a year’s distribution.',
})

// Its page's tabs, by their handles, which its page lists and the slices
// extending it place their blocks in.
export const statementsTabs = tabs({ overview: 'Overview', employed: 'Employed' })
