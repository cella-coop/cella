import type { App } from '@cella/org-ui'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Records = lazy(() => import('./blocks/Records.svelte'))

// The graft's client side: a worker's employment records in their Work tab,
// with another filed.
export const app: App = {
  name: 'employment-file',
  extends: {
    people: {
      page: { blocks: [{ tab: 'work', block: Records }] },
    },
  },
}
