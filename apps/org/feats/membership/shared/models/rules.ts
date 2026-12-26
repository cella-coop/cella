import { rule, type Day, type Declared } from '@cella/org-models'
import type { Status } from './member.ts'

// Membership's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the membership, so a rule reads that, the payload and who wrote
// it when.

// Who the payload names, and who writes.
interface Named {
  named: string | null
  actor: string | null
}

// What a membership's lifecycle guards judge (`membership.invites`,
// `.applies`, `.admitted`, `.ends`, `.withdraws`): the member the payload
// names, as the write leaves them, every field of it null where there is
// none.
export interface Membered extends Named {
  // Their address, where the membership is there.
  address: string | null
  status: Status | null
  since: Day | null
  shares: number | null
  invited: Day | null
  applied: Day | null
  suspended: Day | null
  reinstated: Day | null
  exited: Day | null
  exit: 'withdrew' | 'excluded' | null
  // The command's verb: `membership.ends` judges three, a rule of each
  // holding on the others.
  act: string
  today: Day
}

// What `membership.erases` judges: the member the payload names, and the
// erasure it carries.
export interface Erasing extends Named {
  address: string | null
  status: Status | null
  // Whose personal data it erased, and how many classes, erased or
  // restricted, of those the org retains.
  subject: string | null
  classes: number
  retained: number
}

// What `membership.links` judges: the member the payload names, their
// invitation's acceptance, where they took it up, and the link the payload
// names.
export interface Linking extends Named {
  address: string | null
  status: Status | null
  // Whom the acceptance is of, where there is one.
  invitation: string | null
  // Whom the link invites, and the day it was made, where it is there.
  linked: string | null
  made: Day | null
  today: Day
}

// What `membership.accepts` judges: the invitee the payload names, the
// link and the key it names, their invitation's acceptance, and the device
// the acceptance enrolled, read by its key.
export interface Accepting extends Named {
  status: Status | null
  linked: string | null
  accepted: Day | null
  // The key the acceptance enrolled, the key the payload names, and the
  // key that signed the write, each in hex.
  enrolling: string | null
  key: string | null
  device: string | null
  // The enrolled device's holder, the device that enrolled it, if one
  // did, and its day.
  holder: string | null
  enroller: string | null
  enrolled: Day | null
  today: Day
}

// What `membership.carries` judges: the link an invitation's payload
// names, if any.
export interface Carrying extends Named {
  link: string | null
  linked: string | null
  made: Day | null
  today: Day
}

const invite = 'membership:member:invite'
const apply = 'membership:member:apply'
const link = 'membership:member:link'
const accept = 'membership:member:accept'
const admit = 'membership:member:admit'
const suspend = 'membership:member:suspend'
const reinstate = 'membership:member:reinstate'
const exclude = 'membership:member:exclude'
const withdraw = 'membership:member:withdraw'
const erase = 'membership:member:erase'
const ends = [suspend, reinstate, exclude]

// `membership.carries`' rules, the rules it names on invite: the link an
// invitation's payload names, if any, is the member's, made by the write.
export const carries: Declared[] = [
  rule<Carrying>({
    on: invite,
    when: (s) => s.link.exists().not().or(s.linked.eq(s.named)),
    refuse: { reason: 'the invitation carries no link its payload names', fix: 'Name the link made for the member.' },
  }),
  rule<Carrying>({
    on: invite,
    when: (s) => s.link.exists().not().or(s.made.eq(s.today)),
    refuse: { reason: 'the link was not made by the write', fix: 'Make the link as you invite.' },
  }),
]

// The member is there, named by no address in the words, since a
// carried write refused is forgone in the log with its reason; a handler
// refuses one it cannot load in the same words, before its payload is
// built.
export const known = rule<Membered>({
  on: [admit, invite, ...ends, withdraw, apply, erase, link],
  when: (s) => s.address.exists(),
  refuse: { reason: 'no such member', fix: 'Name a member the org holds.' },
})

// In the order each guard tries them: the first that refuses says why.
// An invitation's link is `membership.carries`', a second guard on
// invite, which names its own rules, `carries`; `membership.invites`
// names every other. A withdrawal and an erasure are the member's own
// whatever mandate grants their power, since whose membership it is is
// identity, not a power; an application is the actor's own by core's
// guard on its power alone.
export const rules = [
  rule<Named>({
    on: [withdraw, erase],
    when: (s) => s.named.eq(s.actor),
    refuse: { reason: 'a member withdraws and erases for themselves alone', fix: 'Sign in as the member it is of.' },
  }),
  known,
  rule<Membered>({
    on: admit,
    when: (s) => s.status.eq('active'),
    refuse: { reason: 'the write left the member {status}, not active', fix: 'Admit someone invited.' },
  }),
  rule<Membered>({
    on: admit,
    when: (s) => s.since.eq(s.today),
    refuse: { reason: 'the write did not admit the member on its day', fix: 'Admit someone invited.' },
  }),
  rule<Membered>({
    on: admit,
    when: (s) => s.shares.ne(0),
    refuse: { reason: 'a member holds shares', fix: 'Admit them with their shares.' },
  }),
  rule<Membered>({
    on: invite,
    when: (s) => s.status.eq('invited').and(s.invited.eq(s.today)),
    refuse: { reason: 'the write did not invite the member on its day', fix: 'Invite someone by an address no one holds.' },
  }),
  rule<Membered>({
    on: ends,
    when: (s) => s.act.ne('suspend').or(s.status.eq('suspended').and(s.suspended.eq(s.today))),
    refuse: { reason: 'the write did not suspend the member on its day', fix: 'Suspend an active member.' },
  }),
  rule<Membered>({
    on: ends,
    when: (s) => s.act.ne('suspend').or(s.reinstated.exists().not()),
    refuse: { reason: 'a suspension clears the day the last was lifted', fix: 'Clear the member\'s reinstatement as you suspend them.' },
  }),
  rule<Membered>({
    on: ends,
    when: (s) => s.act.ne('reinstate').or(s.suspended.exists()),
    refuse: { reason: 'only a suspended member is reinstated', fix: 'Reinstate a suspended member.' },
  }),
  rule<Membered>({
    on: ends,
    when: (s) => s.act.ne('reinstate').or(s.status.eq('active').and(s.reinstated.eq(s.today))),
    refuse: { reason: 'the write did not reinstate the member on its day', fix: 'Reinstate a suspended member.' },
  }),
  rule<Membered>({
    on: ends,
    when: (s) => s.act.ne('exclude').or(s.status.eq('exited').and(s.exited.eq(s.today)).and(s.exit.eq('excluded'))),
    refuse: { reason: 'the write did not exclude the member on its day', fix: 'Exclude an active or suspended member.' },
  }),
  rule<Membered>({
    on: withdraw,
    when: (s) => s.status.eq('exited').and(s.exited.eq(s.today)).and(s.exit.eq('withdrew')),
    refuse: { reason: 'the write did not withdraw the member on its day', fix: 'Withdraw as an active or suspended member.' },
  }),
  rule<Membered>({
    on: apply,
    when: (s) => s.status.eq('invited'),
    refuse: { reason: 'the applicant is {status}, and only someone not yet a member applies', fix: 'Apply before you are a member.' },
  }),
  rule<Membered>({
    on: apply,
    when: (s) => s.applied.eq(s.today),
    refuse: { reason: 'the write did not apply on its day', fix: 'Apply for yourself.' },
  }),
  rule<Erasing>({
    on: erase,
    when: (s) => s.status.eq('exited'),
    refuse: { reason: 'the member is {status}, and only a member who has left is erased', fix: 'Withdraw first.' },
  }),
  rule<Erasing>({
    on: erase,
    when: (s) => s.subject.eq(s.address).and(s.classes.eq(s.retained)),
    refuse: { reason: 'the erasure is not of all of the member\'s personal data', fix: 'Erase or restrict every class the org retains.' },
  }),
  rule<Linking>({
    on: link,
    when: (s) => s.status.eq('invited'),
    refuse: { reason: 'the member is {status}, and a link is for someone invited', fix: 'Invite them first.' },
  }),
  rule<Linking>({
    on: link,
    when: (s) => s.invitation.exists().not(),
    refuse: { reason: 'the member has taken up their invitation', fix: 'They need no new link.' },
  }),
  rule<Linking>({
    on: link,
    when: (s) => s.linked.eq(s.named).and(s.made.eq(s.today)),
    refuse: { reason: 'the write did not make the link', fix: 'Make a new link for the member.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.actor.eq(s.named),
    refuse: { reason: 'an invitation is taken up by whom it invites', fix: 'Sign in as the invitee.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.status.eq('invited'),
    refuse: { reason: 'the member named is not invited', fix: 'Take up an invitation still open.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.linked.eq(s.named),
    refuse: { reason: 'the link is not the invitee\'s', fix: 'Open a link the invitation made.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.accepted.eq(s.today).and(s.enrolling.eq(s.key)),
    refuse: { reason: 'the write did not take up the invitation', fix: 'Take it up with the key the payload names.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.device.eq(s.key),
    refuse: { reason: 'an invitation is taken up by the device it enrols', fix: 'Sign with the new device.' },
  }),
  rule<Accepting>({
    on: accept,
    when: (s) => s.holder.eq(s.named).and(s.enroller.exists().not()).and(s.enrolled.eq(s.today)),
    refuse: { reason: 'the write did not enrol the device', fix: 'Enrol the invitee\'s first device as you take it up.' },
  }),
  ...carries,
]
