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
// guards, so the list only shrinks. It lists no graft's own op, which the
// check refuses, so no graft command is exempted silently. The repository
// checked holds it, so a tree the tests build lists its own.

export const pending = new Set([
  'account:account:draw',
  'account:account:freeze',
  'account:capital:pay',
  'account:capital:repay',
  'account:capital:subscribe',
  'account:capital:withdraw',
  'account:own:freeze',
  'account:own:withdraw',
  'account:terms:adopt',
  'bill:bill:approve',
  'bill:bill:pay',
  'circle:circle:amend',
  'circle:circle:arrange',
  'circle:circle:create',
  'circle:circle:enable',
  'circle:circle:hide-item',
  'circle:circle:install',
  'circle:circle:retire',
  'circle:circle:show',
  'circle:role:amend',
  'circle:role:make',
  'circle:role:seat',
  'circle:role:unseat',
  'circle:seat:add',
  'circle:seat:remove',
  'document:document:adopt',
  'expense:expense:approve',
  'expense:expense:reimburse',
  'invoice:invoice:issue',
  'invoice:invoice:void',
  'membership:member:admit',
  'membership:member:apply',
  'membership:member:exclude',
  'membership:member:reinstate',
  'membership:member:suspend',
  'motion:message:post',
  'motion:motion:propose',
  'payslip:run:approve',
  'payslip:run:generate',
  'payslip:run:pay',
  'proposal:proposal:adopt',
  'proposal:proposal:withdraw',
  'returns:distribution:approve',
  'returns:distribution:distribute',
  'returns:part:employ',
  'returns:terms:adopt',
  'timesheet:entry:log',
  'transaction:transaction:adjust',
  'transaction:transaction:post',
])

// unpowered: the grafts' own ops a graft guards that hold no power of
// their own, each with why. Core's guard on the power, which judges each
// end an op registers, attaches only to an op with a power
// (`circle_person.empowered`, on every `cella.power` row), so an end one
// of these registered would never be judged: its authority is the motion
// it carries out, the vote a motion's procedure gives, or the log's first
// entry, each judged by its own guards, and the motion they read is that
// authority, no record it binds. `cella check flows` refuses one listed
// that is no graft's own op, that holds a power, that registers an end,
// or that no graft guards.

export const unpowered = new Map([
  ['circle-person:support:end', 'an action a motion carries out, cited by membership-motion: its power, seat-member, is the collective mandate the motion grants, judged by motion.carried and membership_motion.ends_support'],
  ['circle-person:support:grant', 'an action a motion carries out, cited by membership-motion: its power, seat-member, is the collective mandate the motion grants, judged by motion.carried and membership_motion.supports'],
  ['membership-motion:scope:found', "the log's first entry, checked as first: no circle, seat or power stands before it to judge an end by"],
  ['motion-proposal:ballot:cast', "a member's stance on a motion, registered by motion.register_stance: its power, vote, is the one the motion's procedure gives the seats on its roll, judged by motion_proposal.casts and motion.operated"],
  ['motion-proposal:choices:adopt', 'an action a motion carries out, cited by motion-proposal: its power, adopt-policy, is the collective mandate the motion grants, judged by motion.carried'],
])
