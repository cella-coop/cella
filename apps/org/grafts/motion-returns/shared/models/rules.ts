import { rule } from '@cella/org-models'

// Motion-returns' rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by the
// notary; its pg driver lists them and compiles each rule to the `WHEN`
// its guard refuses under, and its conformance test holds the two equal,
// and refusing and allowing alike. A guard judges a write as it leaves
// the records, so a rule reads those, the payload and who wrote it when.
// Which of a motion's actions moves to approve a distribution, and what
// the actions it would adopt or end ask of the returns terms, read
// several records: those are SQL's alone.

// What `motion_returns.approves` judges: the motion the payload cites,
// as it cites it and as the docket holds it, and the distribution it
// names.
export interface Approving {
  cited: string | null
  id: string | null
  distribution: string | null
}

// What `motion_returns.adopts` judges: the motion the payload cites, the
// policy it names, and the action of its motion that adopted it, every
// field null where there is none.
export interface Adopting {
  cited: string | null
  id: string | null
  // The policy as the payload names it.
  policy: string | null
  // The policy's motion and kind, and its action's kind.
  motion: string | null
  kind: string | null
  action: string | null
}

const approve = 'returns:distribution:approve'
const distribute = 'returns:distribution:distribute'
const employ = 'returns:part:employ'
const adopt = 'returns:terms:adopt'

// In the order each guard tries them: the first that refuses says why.
export const rules = [
  rule<Approving>({
    on: [approve, distribute, employ],
    when: (s) => s.id.exists(),
    refuse: { reason: 'no motion {cited}', fix: 'Cite a motion the coop holds.' },
  }),
  rule({
    on: [approve, distribute, employ],
    sqlOnly: 'several records: the motion\'s actions, one of which moves to approve the distribution, by motion_returns.approval',
    refuse: { reason: 'motion {cited} does not approve distribution {distribution}', fix: 'Cite the motion that moved to approve it.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no motion {cited}', fix: 'Cite a motion the coop holds.' },
  }),
  rule<Adopting>({
    on: adopt,
    when: (s) => s.motion.eq(s.id).and(s.kind.eq('rule')).and(s.action.eq('policy')),
    refuse: { reason: 'motion {cited} adopted no rule {policy}', fix: 'Cite the motion whose policy action adopted the rule.' },
  }),
]
