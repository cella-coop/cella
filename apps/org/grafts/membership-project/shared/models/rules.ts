import { rule, type Day } from '@cella/org-models'

// Membership-project's rules, declared once as data (architecture/record-changes.md,
// "Rules, enforced twice"). Its guards in `server/drivers/pg/` are the authority, run
// by the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. That a budget still covers the
// shares granted from it reads every share of the project, several
// records: that guard is SQL's alone. Each rule refuses in the words its
// guard says, its reason and its fix, a `{field}` in them the value read
// (architecture/record-changes.md, "Conformance").

// What `membership_project.places` judges: the project the payload names,
// every field of it null where there is none, and the first person it
// names, the lead and then the members in their order, who is no active
// member on the verdict date, null where every one is.
export interface Placing {
  // The project the payload names, by its id as named.
  named: string | null
  project: string | null
  archived: Day | null
  inactive: string | null
}

const place = 'membership-project:project:place'

// The project a placing names is there: its handler refuses a placing
// in one that is not in these words before anything is written.
export const held = rule<Placing>({
  on: place,
  when: (s) => s.project.exists(),
  refuse: { reason: 'no project {named}', fix: 'Name a project the coop holds.' },
})

// In the order its guard tries them: the first that refuses says why.
export const rules = [
  held,
  rule<Placing>({
    on: place,
    when: (s) => s.archived.exists().not(),
    refuse: { reason: '{project} was archived on {archived}', fix: 'Set the members of a live project.' },
  }),
  rule<Placing>({
    on: place,
    when: (s) => s.inactive.exists().not(),
    refuse: { reason: 'a project member named is no active member: a project\'s members are active members', fix: 'Place active members of the coop alone.' },
  }),
]

