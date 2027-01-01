import type { templates } from '@cella/org-motion/models'

// What the founding page founds an org from: the template's parameters;
// its founders, each by the address they sign with, their name and the
// label of the device they sign from; and the actions of the template
// the founders struck, and those they edited with their wording, each by
// its place in the template, from 1.
export interface Chosen {
  parameters: templates.Parameters
  founders: { address: string; name: string; label: string }[]
  struck: number[]
  edited: { n: number; wording: string }[]
}
