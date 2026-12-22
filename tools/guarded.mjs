// guarded: the feats' ops a graft guards that register no end yet, until
// each registers the circle of every record its guards read of a feat a
// graft guarding it joins, with the power that end's feat names
// (architecture.md, "Permission propagation"). A graft's guard on an op,
// a feat's or its own, binds what it reads, so core's guard on the power
// judges the actor's power over that record's circle too, by each end
// the op registers (`circle_person.register_binding`). `cella check
// flows` refuses an op a graft guards whose guards read an end no binding
// of it registers, unless it is listed here, and a listed op that
// registers an end, that a graft registers a power for, or that no graft
// guards, so the list only shrinks. An op a motion carries out reads
// that motion as its authority and binds no end by it, so it is listed
// here only for another end its guards read, and apart, in unpowered,
// where it holds no power of its own. It lists no graft's own op,
// which the check refuses, so no graft command is exempted silently. The
// repository checked holds it, so a tree the tests build lists its own.

export const pending = new Set([
  'account:account:draw',
  'account:own:withdraw',
  'membership:member:apply',
  'motion:motion:propose',
  'payslip:run:generate',
  'proposal:proposal:adopt',
  'proposal:proposal:withdraw',
])

// unpowered: the grafts' own ops a graft guards that hold no power of
// their own, and the feats' ops a motion carries out
// (`motion.register_cite`) that hold none, each with why. Core's guard on
// the power, which judges each end an op registers, attaches only to an
// op with a power (`circle_person.empowered`, on every `cella.power`
// row), so an end one of these registered would never be judged: its
// authority is the motion it carries out, the vote a motion's procedure
// gives, or the log's first entry, each judged by its own guards, and the
// motion they read is that authority, no record it binds. `cella check
// flows` refuses one listed that is a feat's op no motion carries out,
// that holds a power, that registers an end, or that no graft guards.

export const unpowered = new Map([
  ['account:account:freeze', "an action a motion carries out, cited by account-motion: the motion excluding the member, judged by motion.carried and account_membership.freezes"],
  ['account:capital:subscribe', "an action a motion carries out, cited by account-motion: the motion admitting the member, judged by motion.carried and account_membership_transaction.subscribes"],
  ['account:capital:withdraw', "an action a motion carries out, cited by account-motion: the motion excluding the member, judged by motion.carried and account_membership_transaction.withdraws"],
  ['account:terms:adopt', "a rule a motion adopts, cited by account-motion: the motion adopting the statutes' capital terms, judged by motion.carried, motion.mandated, account_motion.adopts and account.adopts"],
  ['circle-person:support:end', 'an action a motion carries out, cited by membership-motion: its power, seat-member, is the collective mandate the motion grants, judged by motion.carried and membership_motion.ends_support'],
  ['circle-person:support:grant', 'an action a motion carries out, cited by membership-motion: its power, seat-member, is the collective mandate the motion grants, judged by motion.carried and membership_motion.supports'],
  ['circle:circle:amend', "an action a motion carries out, cited by membership-motion: the motion amending the circle, judged by motion.carried, motion.mandated and membership_motion.amends"],
  ['membership-motion:scope:found', "the log's first entry, checked as first: no circle, seat or power stands before it to judge an end by"],
  ['motion-proposal:ballot:cast', "a member's stance on a motion, registered by motion.register_stance: its power, vote, is the one the motion's procedure gives the seats on its roll, judged by motion_proposal.casts and motion.operated"],
  ['motion-proposal:choices:adopt', 'an action a motion carries out, cited by motion-proposal: its power, adopt-policy, is the collective mandate the motion grants, judged by motion.carried'],
  ['returns:distribution:approve', "an action a motion carries out, cited by motion-returns: the motion approving the year's distribution, judged by motion.carried, motion_returns.approves and the books grafts' guards on the split"],
  ['returns:distribution:distribute', "an action a motion carries out, cited by motion-returns: the motion approving the year's distribution, judged by motion.carried and returns_transaction.posted"],
  ['returns:part:employ', "an action a motion carries out, cited by motion-returns: the motion approving the year's distribution, judged by motion.carried and account_membership_returns_transaction.employs"],
  ['returns:terms:adopt', "a rule a motion adopts, cited by motion-returns: the motion adopting the work share's terms, judged by motion.carried, motion.mandated, motion_returns.adopts and returns.copies"],
])
