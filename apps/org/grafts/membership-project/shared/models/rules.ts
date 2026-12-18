import { rule, type Day } from '@cella/org-models'

// Membership-project's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. That a budget still covers the
// shares granted from it reads every share of the project, several
// records: that guard is SQL's alone.

// What `membership_project.places` judges: the project the payload names,
// every field of it null where there is none.
export interface Placing {
  project: string | null
  archived: Day | null
}

const place = 'membership-project:project:place'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Placing>({
    on: place,
    when: (s) => s.project.exists(),
    refuse: { reason: 'no such project', fix: 'Name a project the coop holds.' },
  }),
  rule<Placing>({
    on: place,
    when: (s) => s.archived.exists().not(),
    refuse: { reason: 'the project was archived', fix: 'Set the members of a live project.' },
  }),
]
