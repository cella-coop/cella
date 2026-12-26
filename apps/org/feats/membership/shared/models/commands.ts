import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a fact; two invitations do no harm; each item of a call stands alone
  'membership:member:invite': confluent({ power: 'invite-member', atomic: false }),
  // a fact; two links do no harm, and the first taken up ends them all;
  // each item alone
  'membership:member:link': confluent({ power: 'invite-member', atomic: false }),
  // a fact, once to a person; an employee asks to join over their own,
  // and the same write puts the motion to admit them; each item
  // alone
  'membership:member:apply': confluent({ power: 'apply-membership', atomic: false }),
  // enrols the invitee's first device: ordered against revoke, as an
  // enrolment is; the invitee's own, so a call stands or falls whole; its
  // authority is the link its invitation made, no mandate
  'membership:member:accept': ordered({ check: 'link', atomic: true }),
  // changes who votes; the cited motion admits; each item alone
  'membership:member:admit': ordered({ decide: 'consent', power: 'admit-member', atomic: false }),
  // changes who votes; the cited motion suspends; each item alone
  'membership:member:suspend': ordered({ power: 'suspend-member', atomic: false }),
  // changes who votes; the cited motion lifts a suspension, by the power
  // that suspends; each item alone
  'membership:member:reinstate': ordered({ power: 'suspend-member', atomic: false }),
  // a member leaves by their own right; the freeze of their capital
  // follows it; their own, so a call stands or falls whole
  'membership:member:withdraw': ordered({ power: 'withdraw-membership', atomic: true }),
  // freezes the capital account; the cited motion excludes the member;
  // each item alone
  'membership:member:exclude': ordered({ power: 'exclude-member', atomic: false }),
  // erasure wins over every update; one who has left erases their own
  // data, so a call stands or falls whole
  'membership:member:erase': ordered({ power: 'erase-own-data', atomic: true }),
  // the founders' memberships, the founding's part of membership's: the
  // log's first entry, before any policy grants a power, all or nothing
  // as the founding is
  'membership:member:found': ordered({ check: 'first', atomic: true }),
} satisfies Commands
