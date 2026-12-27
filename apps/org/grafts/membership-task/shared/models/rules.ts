import { rule } from '@cella/org-models'

// Membership-task's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guard in `server/drivers/pg/002-powers.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike. Each rule
// refuses in the words its guard says, its reason and its fix, a
// `{field}` in them the value read (architecture/record-changes.md, "Conformance").

// What `membership_task.assigns` judges: the task the payload names, by
// its id as named, and its id null where there is none.
export interface Assigning {
  named: string | null
  task: string | null
}

// The task an assign names is there: its handler refuses an assign of
// one that is not in these words before anything is written.
export const held = rule<Assigning>({
  on: 'membership-task:task:assign',
  when: (s) => s.task.exists(),
  refuse: { reason: 'no task {named}', fix: 'Name a task the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why.
export const rules = [held]
