import { ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls"): each agent's mandate
// is its own, so one refused keeps none of the others from standing, and
// so is each device enrolled and each agent brought in; what a motion
// carries, a support mandate's grant or end, stands or falls whole.
export const actions = {
  // ordered: an agent's address is unique in the scope, and who answers
  // for its operator is read on the verdict date; whoever would answer
  // for its operator's
  'circle-person:agent:add': ordered({ power: 'keep-agents', atomic: false }),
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
  // ordered against the writes its holder makes in the circle, which it
  // allows from its verdict; granted by the motion it cites, which stands
  // or falls whole
  'circle-person:support:grant': ordered({ power: 'seat-member', atomic: true }),
  // ordered against its holder's writes, the next of which it refuses;
  // ended by the motion it cites
  'circle-person:support:end': ordered({ power: 'seat-member', atomic: true }),
} satisfies Commands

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
// names, in hex, whose private key the OS keystore keeps, the algorithm it is
// in, which the enrolment names and the notary verifies its signatures
// by, and its label.
export interface Enrol {
  agent: string
  key: string
  alg: 'ed25519' | 'p256'
  label?: string
}

// A device of the agent's its operator revokes, by its public key in hex.
export interface Unenrol {
  agent: string
  key: string
}

// A support mandate's grant, by the motion it cites: the circle the role
// is held in, the person by address, the role, the organisation they act
// for, and the day it ends, exclusive, `YYYY-MM-DD`.
export interface Support {
  circle: string
  person: string
  role: string
  organisation: string
  until: string
  motion: string
}

// A support mandate's end, by the motion it cites.
export interface Unsupport {
  circle: string
  person: string
  role: string
  motion: string
}

// An agent brought in: its address, which no one holds yet, its name,
// its operator, `person:<address>`, `role:<id>` or `circle:<id>`, as
// `circle_person.operator_of` names one, the actor where it names none,
// and its owning circle, the assembly's where it names none. Never
// `operator`, which core's db keeps for the operator of an agent writing.
export interface Add {
  agent: string
  name: string
  operated?: string | null
  circle?: string | null
}

// What the people collection's New form offers a new agent: the circles
// it may be owned by, each by its id and its name.
export interface Offered {
  circles: { id: string; name: string }[]
}
