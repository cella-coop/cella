import { rule, type Day } from '@cella/org-models'

// Expense-project's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-expense-project.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike.

// What a rebilling's guard judges: the expense and the project the
// payload names, every field null where there is none, and who wrote it.
export interface Rebilling {
  id: string | null
  member: string | null
  status: 'draft' | 'submitted' | 'approved' | 'refused' | 'reimbursed' | null
  project: string | null
  archived: Day | null
  actor: string | null
}

const rebill = 'expense-project:expense:rebill'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.id.exists(),
    refuse: { reason: 'no such expense', fix: 'Name an expense the coop holds.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: 'a member files only their own expense', fix: 'File an expense of your own.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.status.in(['refused', 'reimbursed']).not(),
    refuse: { reason: 'the expense is refused or reimbursed', fix: 'File an expense still open.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.project.exists(),
    refuse: { reason: 'no such project', fix: 'Name a project the coop holds.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.archived.exists().not(),
    refuse: { reason: 'the project is archived', fix: 'File it under a live project.' },
  }),
]
