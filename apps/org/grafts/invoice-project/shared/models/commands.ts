import { confluent, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // the last writer wins; an invoice bills one project's work; each
  // invoice of a call linked alone
  'invoice-project:invoice:link': confluent({ power: 'issue-invoice', atomic: false }),
} satisfies Commands

export interface Link {
  invoice: string
  project: string
}
