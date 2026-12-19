import { confluent, type Actions } from '@cella/org-actions'

// Each command's label, and whether a call of several items stands or
// falls together (architecture.md, "Plural calls").
export const actions = {
  // the last writer wins; an invoice bills one contact; each invoice of
  // a call linked alone
  'contact-invoice:billing:link': confluent({ power: 'issue-invoice', atomic: false }),
} satisfies Actions

export interface Link {
  invoice: string
  contact: string
}
