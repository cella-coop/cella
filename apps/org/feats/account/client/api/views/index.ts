import { lazy, page, type ViewHandle } from '@cella/org-ui'
import type { Account, Period } from '../../../shared/models/account.ts'
import type { Terms } from '../../../shared/models/terms.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { accounts, accountsTabs, periods, periodsTabs, terms, adopted } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Clauses = lazy(() => import('../../components/Clauses.svelte'))
const Close = lazy(() => import('../../components/Close.svelte'))

const open = (p: Period) => (p.closed ? 'closed' : 'open')

const accountPage = page<any>(accounts, {
  eyebrow: 'Account',
  title: (a: Account) => `${a.code} ${a.label}`,
  // Its code leads its title; cash and frozen are each a pill where
  // they hold, and nothing where they do not.
  properties: (a: Account) => [
    { label: 'Kind', value: a.kind, kind: 'badge' },
    ...(a.cash ? [{ label: 'Cash', value: 'cash', kind: 'badge' as const, tone: 'positive' as const }] : []),
    ...(a.frozen ? [{ label: 'Frozen', value: 'frozen', kind: 'badge' as const, tone: 'warning' as const }] : []),
    { label: 'Holder', value: a.holder, kind: 'person' as const },
  ],
  tabs: [accountsTabs.overview, accountsTabs.ledger],
  // Its balance is the panel the graft joining the journal adds.
  layout: 'panels',
  body: Body,
})

const periodPage = page<any>(periods, {
  eyebrow: 'Period',
  title: (p: Period) => p.month,
  properties: (p: Period) => [
    { label: 'State', value: open(p), kind: 'badge', tone: p.closed ? 'neutral' : 'accent' },
    { label: 'Closed on', value: p.closed, kind: 'date' },
  ],
  tabs: [periodsTabs.overview, periodsTabs.entries],
  // Its entries summed are the panel the graft joining the journal
  // adds.
  layout: 'panels',
  body: Body,
  actions: Close,
  // Its close shows its result at once, by its own evolve.
  intends: intended,
})

const termsPage = page<any>(terms, {
  eyebrow: 'Capital terms',
  title: (t: Terms) => `Capital terms from ${t.from}`,
  subtitle: (t: Terms) => t.id,
  // Its year is its title's, its day of adoption and its figures the
  // Clauses panel's, said as the statutes say them.
  properties: (t: Terms) => [{ label: 'State', value: adopted(t), kind: 'badge', tone: t.adopted ? 'positive' : 'accent' }],
  layout: 'panels',
  body: Body,
  blocks: [Clauses],
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [accounts, accountPage, periods, periodPage, terms, termsPage]
