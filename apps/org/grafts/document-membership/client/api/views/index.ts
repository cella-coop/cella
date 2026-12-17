import type { App } from '@cella/org-ui'
import { intended } from '../../../shared/models/evolve.ts'
import { mounted, extend, lazy } from '@cella/org-ui'
import { people, peopleTabs } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Texts = lazy(() => import('../../components/Texts.svelte'))

// The graft's client side: on a member's page, under joining, the texts
// the coop adopted and whether they read each.
export const app: App = mounted('document-membership', [], [
  extend(people, {
    page: {
      blocks: [{ tab: peopleTabs.membership, block: Texts }],
      // Marking a text read shows it read at once, by its own evolve.
      intends: intended,
    },
  }),
])
