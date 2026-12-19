import { extend, lazy, mounted, type App } from '@cella/org-ui'
import { people } from '@cella/org-person/bindings'

// Its components, each fetched only by a route that draws it.
const Add = lazy(() => import('../../components/Add.svelte'))

// The graft's client side, on core's people: the people collection's New
// form that brings an agent in, beside an invitation and a hire.
export const app: App = mounted('circle-person', [], [extend(people, { create: Add, title: 'Agent' })])
