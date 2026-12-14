import { rule } from '@cella/org-models'

// Membership-task's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guard in `server/drivers/pg/002-powers.sql` is the
// authority, run by the notary; its pg driver lists it and compiles each
// rule to the `WHEN` its guard refuses under, and its conformance test
// holds the two equal, and refusing and allowing alike.

// What `membership_task.assigns` judges: the task the payload names, its
// id null where there is none.
export interface Assigning {
  task: string | null
}

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Assigning>({
    on: 'membership-task:task:assign',
    when: (s) => s.task.exists(),
    refuse: { reason: 'no such task', fix: 'Name a task the coop holds.' },
  }),
]
