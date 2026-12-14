import type { App } from '@cella/org-ui'
import type { Rights } from '../../../shared/models/capital.ts'
import { base, lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Capital = lazy(() => import('../../components/Capital.svelte'))
const Owns = lazy(() => import('../../components/Owns.svelte'))
const Subscribe = lazy(() => import('../../components/Subscribe.svelte'))

// The graft's client side: each member's subscribed capital in the
// members list and on their page, the capital joining asks and what a
// member owns, read back from the statutes' capital clauses; and who
// holds each capital account in the chart.
export const app: App = {
  name: 'account-membership',
  extends: {
    people: {
      columns: [{ key: 'capital', label: 'Capital', kind: 'money', role: 'hidden', currency: base, value: (r: { capital?: number }) => r.capital ?? 0 }],
      page: {
        figures: (c: Rights | null) => (c?.allowance ? [{ label: 'Draw limit', currency: base, value: c.allowance, kind: 'money' }] : []),
        blocks: [{ tab: 'membership', block: Capital }, { tab: 'membership', block: Subscribe }, { tab: 'membership', block: Owns }],
      },
    },
    accounts: {
      columns: [{ key: 'holder', label: 'Holder', role: 'hidden', value: (r: { holder?: string }) => r.holder ?? '' }],
    },
  },
}
