import { rule, type Day } from '@cella/org-models'

// Membership-project's rules, declared once as data (architecture.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. That a budget still covers the
// shares granted from it reads every share of the project, several
// records: that guard is SQL's alone.

// What `membership_project.crews` judges: the project the payload names,
// every field of it null where there is none.
export interface Crewing {
  project: string | null
  archived: Day | null
}

const crew = 'membership-project:project:crew'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  rule<Crewing>({
    on: crew,
    when: (s) => s.project.exists(),
    refuse: { reason: 'no such project', fix: 'Name a project the coop holds.' },
  }),
  rule<Crewing>({
    on: crew,
    when: (s) => s.archived.exists().not(),
    refuse: { reason: 'the project was archived', fix: 'Crew a live project.' },
  }),
]
