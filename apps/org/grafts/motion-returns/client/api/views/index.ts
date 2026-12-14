import type { App } from '@cella/org-ui'
import type { Approval } from '../../../shared/models/approval.ts'
import type { Adoption } from '../../../shared/models/adoption.ts'
import { lazy } from '@cella/org-ui'

// Its components, each fetched only by a route that draws it.
const Approve = lazy(() => import('../../components/Approve.svelte'))

const link = (a: { motion: string; title: string; closed: string | null }) => ({
  label: a.motion,
  sub: a.closed ? `${a.title}, closed ${a.closed}` : a.title,
  href: `/motions/${a.motion}`,
})

// The graft's client side: the motion approving a distribution, and
// approving it from its page; the motion that adopted the rule the work
// share's terms copy, on theirs; what a motion approves and adopts, on
// the motion's.
export const app: App = {
  name: 'motion-returns',
  extends: {
    distributions: {
      page: {
        related: (a: Approval[]) => a.map(link),
        actions: Approve,
      },
    },
    bases: {
      page: {
        related: (a: Adoption[]) => a.map(link),
      },
    },
    motions: {
      page: {
        related: (d: { approvals: Approval[]; adoptions: Adoption[] }) => [
          ...d.approvals.map((x) => ({ label: `${x.year} distribution`, sub: x.approved ? `approved ${x.approved}` : 'to approve', href: `/distributions/${x.distribution}` })),
          ...d.adoptions.map((x) => ({ label: `Returns terms from ${x.from}`, sub: `adopted ${x.adopted}`, href: `/bases/${x.terms}` })),
        ],
      },
    },
  },
}
