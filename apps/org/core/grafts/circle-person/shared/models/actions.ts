import { ordered, type Actions } from '@cella/org-actions'

// Each command's label, and whether a call of several items stands or
// falls together (architecture.md, "Plural calls"): each agent's mandate
// is its own, so one refused keeps none of the others from standing, and
// so is each device enrolled.
export const actions = {
  // ordered against revoke: a grant made before a revocation must not
  // survive it; the agent's operator's
  'circle-person:mandate:grant': ordered({ power: 'keep-agents', atomic: false }),
  // ordered against revoke: a renewal by a taken key must not survive its
  // revocation; the agent's own
  'circle-person:mandate:renew': ordered({ power: 'keep-agents', atomic: false }),
  // ordered against the agent's writes, the next of which it refuses
  'circle-person:mandate:revoke': ordered({ power: 'keep-agents', atomic: false }),
  // ordered, as every enrolment is, against a revocation of the agent's
  // devices; the agent's operator's
  'circle-person:device:enrol': ordered({ power: 'keep-agents', atomic: false }),
  // ordered against the agent's writes, the next of which its key no
  // longer signs; the agent's operator's
  'circle-person:device:unenrol': ordered({ power: 'keep-agents', atomic: false }),
} satisfies Actions

// The longest term an agent's mandate holds, in whole days past the day
// it is granted or renewed, and the term a grant naming none holds.
export const TERM = { default: 1, cap: 7 } as const

// A grant: the agent, the circle whose records its mandate covers, or
// none for the whole coop's, and its term in whole days.
export interface Grant {
  agent: string
  scope?: string | null
  term?: number | string
}

// A renewal, by the agent itself, or a revocation, by its operator.
export interface Kept {
  agent: string
}

// A device its operator enrols for the agent: the public key `cella mcp`
// names, in hex, whose private key the OS keystore keeps, and its label.
export interface Enrol {
  agent: string
  key: string
  label?: string
}

// A device of the agent's its operator revokes, by its public key in hex.
export interface Unenrol {
  agent: string
  key: string
}
