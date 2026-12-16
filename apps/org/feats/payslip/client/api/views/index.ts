import { lazy, page, type ViewHandle } from '@cella/org-ui'
import { tones, type Payslip } from '../../../shared/models/payslip.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { payslips } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Run = lazy(() => import('../../components/Run.svelte'))
const Slip = lazy(() => import('../../components/Slip.svelte'))

const payslipPage = page<any>(payslips, {
  eyebrow: 'Payslip',
  title: (p: Payslip) => `Payslip ${p.month}`,
  properties: (p: Payslip) => [
    { label: 'Run', value: p.state, kind: 'badge', tone: tones[p.state] },
    { label: 'Member', value: p.member, kind: 'person', href: `/people/${p.member}` },
  ],
  activity: (p: Payslip) => [
    ...(p.paid ? [{ at: p.paid, text: 'paid' }] : []),
    ...(p.approved ? [{ at: p.approved, text: 'approved', who: p.approver ?? undefined }] : []),
    { at: p.generated, text: 'prepared' },
  ],
  layout: 'panels',
  body: Body,
  blocks: [Slip],
  actions: Run,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [payslips, payslipPage]
