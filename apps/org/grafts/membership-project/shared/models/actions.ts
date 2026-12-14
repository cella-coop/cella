import { bounded, confluent, type Actions } from '@cella/org-actions'

// Each command's label, and whether a call of several items stands or
// falls together (architecture.md, "Plural calls").
export const actions = {
  // spends the project's budget, a right set in advance: waits only when
  // what is left of it runs out; a call's shares, one split of the
  // budget, granted all or none
  'membership-project:project:share': bounded('budget', { power: 'set-budget', amount: 'amount', atomic: true }),
  // the last crew written stands, its lead and its members, independent
  // of who edits the project; each project of a call crewed alone
  'membership-project:project:crew': confluent({ power: 'manage-project', atomic: false }),
} satisfies Actions

export interface Share {
  project: string
  member: string
  // In cents; the field a mandate's limit caps.
  amount: number
}

export interface Crew {
  project: string
  // An address, or none to leave the project led by no one.
  lead: string | null
  members: string[]
}
