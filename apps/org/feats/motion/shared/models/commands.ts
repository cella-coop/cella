import { confluent, ordered, type Commands } from '@cella/org-commands'

// Each command's label, and whether a call of several items stands or
// falls together (architecture/record-changes.md, "Plural calls").
export const actions = {
  // a proposal is a fact; put by a member of the motion's circle.
  // Motions proposed together stand or fall together
  'motion:motion:propose': confluent({ power: 'propose', atomic: true }),
  // signed by its giver; their latest stance counts. Needs the power the
  // motion's procedure gives the seats on its roll. Each stance of a call
  // stands alone: one on a motion closed since leaves the others given
  'motion:motion:vote': confluent({ power: 'vote', atomic: false }),
  // a ranked ballot on a motion of two or more options, signed by its
  // member; their latest counts, and gives their stance. Needs the power
  // a stance does. Each ballot of a call stands alone, as a stance does
  'motion:ballot:cast': confluent({ power: 'vote', atomic: false }),
  // the notary fixes which votes made the deadline; closed by a
  // member of the motion's circle. Each close of a call stands alone:
  // one closed since, or not yet due, leaves the rest to close; a verdict,
  // as its tally is the notary's
  'motion:motion:close': ordered({ power: 'propose', atomic: false, verdict: true }),
  // a message on its deliberation: messages add up in any order, each the
  // author's own; posted by a member of the motion's circle
  'motion:message:post': confluent({ power: 'discuss', atomic: true }),
  // a policy its circle adopts, a sentence that binds; the cited motion
  // carries it. Policies adopted together bind together
  'motion:policy:adopt': ordered({ power: 'adopt-policy', atomic: true }),
  // a policy its circle ends, which binds no longer from its verdict; the
  // cited motion ends it. Policies ended together end together
  'motion:policy:end': ordered({ power: 'end-policy', atomic: true }),
  // the founding motion, the founding's part of motion's: the log's
  // first entry, before any policy grants a power, all or nothing as the
  // founding is
  'motion:motion:found': ordered({ check: 'first', atomic: true }),
} satisfies Commands
