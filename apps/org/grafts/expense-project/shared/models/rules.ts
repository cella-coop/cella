import { rule, type Day } from '@cella/org-models'

// Expense-project's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guard in `server/drivers/pg/001-expense-project.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. Each rule
// refuses in the words its guard says, its reason and its fix, each
// `{field}` the value it read.

// What a rebilling's guard judges: the expense and the project the
// payload names, as it names them and as they are, every field null where
// there is none, and who wrote it.
export interface Rebilling {
  named: string | null
  id: string | null
  member: string | null
  status: 'draft' | 'submitted' | 'approved' | 'refused' | 'reimbursed' | null
  under: string | null
  project: string | null
  archived: Day | null
  actor: string | null
}

const rebill = 'expense-project:expense:rebill'

// The expense is there; a rebill of an expense not there, or one its
// reader cannot read, is refused in the same words before anything is
// written.
export const known = rule<Rebilling>({
  on: rebill,
  when: (s) => s.id.exists(),
  refuse: { reason: 'no expense {named}', fix: 'Name an expense the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  known,
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.member.eq(s.actor),
    refuse: { reason: '{id} is another member\'s expense, and a member files only their own', fix: 'File an expense of your own.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.status.in(['refused', 'reimbursed']).not(),
    refuse: { reason: '{id} is {status}', fix: 'File an expense still open.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.project.exists(),
    refuse: { reason: 'no project {under}', fix: 'Name a project the coop holds.' },
  }),
  rule<Rebilling>({
    on: rebill,
    when: (s) => s.archived.exists().not(),
    refuse: { reason: '{project} was archived on {archived}', fix: 'File it under a live project.' },
  }),
]
