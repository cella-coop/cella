import type { App } from '@cella/org-ui'
import type { Adoption } from '../../../shared/models/adoption.ts'
import { extend, mounted } from '@cella/org-ui'
import { motions } from '@cella/org-motion/bindings'
import { terms } from '@cella/org-account/bindings'

// The graft's client side: the motion that adopted the rule capital terms
// copy, on the terms' page; the terms a motion's rules made, on the
// motion's.
export const app: App = mounted('account-motion', [], [
  extend(terms, {
    page: {
      related: (a: Adoption[]) =>
        a.map((x) => ({ label: x.motion, sub: x.closed ? `${x.title}, closed ${x.closed}` : x.title, href: `/motions/${x.motion}` })),
    },
  }),
  extend(motions, {
    page: {
      related: (d: Adoption[]) => d.map((x) => ({ label: `Capital terms from ${x.from}`, sub: `adopted ${x.adopted}`, href: `/terms/${x.terms}` })),
    },
  }),
])
