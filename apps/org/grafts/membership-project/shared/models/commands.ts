import { bounded, confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // spends the project's budget, a right set in advance: waits only when
  // what is left of it runs out; a call's shares, one split of the
  // budget, granted all or none
  'membership-project:project:share': bounded('budget', { power: 'set-budget', amount: 'amount', atomic: true }),
  // the last placing written stands, its lead and its members, independent
  // of who edits the project; each project of a call placed alone
  'membership-project:project:place': confluent({ power: 'manage-project', atomic: false }),
} satisfies Commands

export interface Share {
  project: string
  member: string
  // In minor units of its currency; the field a mandate's limit caps.
  amount: number
  // Its currency, which must be its project's; the project's where it
  // names none.
  currency?: string | null
}

export interface Place {
  project: string
  // An address, or none to leave the project led by no one.
  lead: string | null
  members: string[]
}

// The role templates a project's lead and its members hold, each by a
// tenure naming the project, which `004-place.sql` registers.
export const roles = { lead: 'project-lead', member: 'project-member' } as const

// The record a tenure of either is held for: the project, as a Ref.
export const heldFor = (project: string) => `projects/${project}`

