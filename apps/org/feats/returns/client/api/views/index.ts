import { lazy, icons, page, type ViewHandle } from '@cella/org-ui'
import { Body } from '@cella/org-body/app'
import { stage, stageTone, type Detail } from '../../../shared/models/distribution.ts'
import { divides, type Terms } from '../../../shared/models/terms.ts'
import type { Sheet } from '../../../shared/models/statement.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { bases, distributions, distributionsTabs, statements, statementsTabs } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Shares = lazy(() => import('../../components/Shares.svelte'))
const Basis = lazy(() => import('../../components/Basis.svelte'))
const Divides = lazy(() => import('../../components/Divides.svelte'))

const distributionPage = page<any>(distributions, {
  eyebrow: 'Distribution',
  title: (d: Detail) => `${d.year} distribution`,
  subtitle: (d: Detail) => d.id,
  properties: (d: Detail) => [
    { label: 'State', value: stage(d), kind: 'badge', tone: stageTone[stage(d)] },
    { label: 'Work share by', value: d.basis, kind: 'badge', lead: 'work share by' },
    { label: 'Approved on', value: d.approved, kind: 'date', lead: 'approved' },
    { label: 'Distributed on', value: d.distributed, kind: 'date', lead: 'distributed' },
  ],
  // Its split on its overview; how the work share would divide by
  // each basis, worker by worker, in a tab its extenders fill.
  tabs: [distributionsTabs.overview, distributionsTabs.split, distributionsTabs.return],
  related: (d: Detail) => (d.approved ? [{ label: `${d.year} statements`, sub: 'each worker’s part', href: '/statements' }] : []),
  layout: 'panels',
  body: Body,
  blocks: [Shares],
  // Approve and Distribute, its extenders' forms over its writes, show
  // their result at once, by its own evolve.
  intends: intended,
})

const basisPage = page<any>(bases, {
  eyebrow: 'Returns terms',
  title: (t: Terms) => `Returns terms from ${t.from}`,
  subtitle: (t: Terms) => t.id,
  // Its year is its title's, its day of adoption and its shares the
  // Clauses panel's, said as the statutes say them.
  properties: (t: Terms) => [{ label: 'As the rule', value: t.policy, kind: 'mono', glyph: icons.Scales, lead: 'rule' }],
  layout: 'panels',
  body: Body,
  blocks: [Divides],
})

const statementPage = page<any>(statements, {
  eyebrow: 'Statement',
  title: (s: Sheet) => `${s.year} work share statement`,
  subtitle: (s: Sheet) => s.id,
  // Its year is its title's.
  properties: (s: Sheet) => [
    { label: 'Terms', value: s.terms ? `${s.terms.id}, ${divides[s.terms.basis]}` : null, href: s.terms ? `/bases/${s.terms.id}` : undefined, lead: 'under' },
    { label: 'Approved on', value: s.approved, kind: 'date', lead: 'approved' },
    { label: 'Distributed on', value: s.distributed, kind: 'date', lead: 'distributed' },
  ],
  related: (s: Sheet) => [{ label: `${s.year} distribution`, sub: 'the split', href: `/distributions/${s.distribution}` }],
  tabs: [statementsTabs.overview, statementsTabs.employed],
  layout: 'panels',
  blocks: [Basis],
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [distributions, distributionPage, bases, basisPage, statements, statementPage]
