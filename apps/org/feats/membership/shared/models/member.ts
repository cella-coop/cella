import type { Tone } from '@cella/org-ui'
import type { Device } from '@cella/org-person/models'
import { attachments, ref, type Attachment } from '@cella/org-blob/models'
import { status } from './status.ts'

export type Status = (typeof status.states)[number]['value']

// A person's membership as a chip: a member, invited, suspended or a
// former member, each its state's word.
export const chips = Object.fromEntries(status.states.map((s) => [s.value, s.label])) as Record<Status, string>

// Where the person stands, as a membership panel's status badge draws
// it: a member positive, invited drawing the eye, suspended warning, a
// former member at rest.
export const statusTone: Record<Status, Tone> = { active: 'positive', invited: 'accent', suspended: 'warning', exited: 'neutral' }

// A joining step, done or still to do: done positive, to do accent, so
// it draws the eye until it is.
export type StepState = 'done' | 'to do'
export const stepTone = (state: StepState): Tone => (state === 'done' ? 'positive' : 'accent')

// A membership as the feat reads it, with the name of the person who holds
// it; `id` is their address.
export interface Member {
  id: string
  address: string
  name: string
  status: Status
  since: string | null
  shares: number
  // The days the membership moved, where the records hold them.
  invited: string | null
  suspended: string | null
  reinstated: string | null
  exited: string | null
}

// Admission cites the motion that admits; the membership-motion graft's
// guard resolves it, so this feat holds it as an id.
export interface Admit {
  member: string
  shares: number
  motion: string
}

// An admission's outcome: the member, the day they were admitted, and
// the root circle, the role there, if any, and the seat that made them
// its member.
export interface Admitted {
  member: string
  since: string
  circle: string
  role: string | null
  seat: number
}

// The founders of a coop, its first members, which membership's part of
// its founding makes members: each by the address they hold and the
// shares they hold from the founding day.
export interface Found {
  founders: { member: string; shares: number }[]
}

// The founders' memberships as the founding wrote them, each a member
// since the founding day.
export interface Founded {
  founders: { member: string; shares: number; since: string }[]
}

// Someone invited to join, by the address they will hold, and the link
// their invitation is taken up by, if it comes with one: the SHA-256 in
// hex of a secret the inviter's browser drew, which only the link holds.
// Someone the coop knows already, as a worker, keeps their name.
export interface Invite {
  address: string
  name: string
  link?: string
}

export interface Invited {
  member: string
  invited: string
  link?: string
}

// A new link for someone invited, as its digest.
export interface Link {
  member: string
  link: string
}

// An invitation taken up: the link's secret, in hex, and the first device
// the invitee's browser made, its public key in hex and what they call
// it; the device signs this write itself.
export interface Accept {
  member: string
  secret: string
  key: string
  label: string
}

export interface Accepted {
  member: string
  link: string
  key: string
  accepted: string
}

// A suspension, a reinstatement or an exclusion, citing the motion that asks it.
export interface End {
  member: string
  motion: string
}

// A withdrawal, the member's own: it cites no motion.
export interface Withdraw {
  member: string
}

export interface Ended {
  member: string
  on: string
}

// An erasure of one's own personal data: all of it, once one has left.
// It cites no motion.
export interface Erase {
  member: string
}

// The first device an invitation enrolled when it was taken up.
export interface First {
  key: string
  label: string
  accepted: string
}

// A person's membership on their page, if they hold one; the first device
// their invitation enrolled, once taken up, and the links it may still be
// taken up by; and every device enrolled under their address, for the
// step joining asks.
export interface Membership {
  member: Member | null
  first: First | null
  links: number
  devices: Device[]
  // Their records on file, core's attachments on their member record,
  // read behind the member's own read.
  attachments?: Attachment[]
  // Whether the page is the reader's own, where they may withdraw and
  // file a record, and once they have left erase their data.
  own: boolean
}

// A member's attachments socket: their records, `members/<address>`, take
// attachments of class profile about them, which a member files on their
// own by file-record, every person's right, which reaches only a record of
// one's own (architecture.md, "Attachments"). `server/drivers/pg/018-attach.sql`
// plugs it.
export const socket = attachments('members', 'file-record', 'profile')

// A member's record as a Ref names it, which their records on file are
// tied to: `members/<address>`.
export const memberRef = (address: string) => ref(socket, address)

// An application, an employee asking to join by their own right: the
// applicant, who is the actor.
export interface Apply {
  member: string
}

export interface Applied {
  member: string
  applied: string
}
