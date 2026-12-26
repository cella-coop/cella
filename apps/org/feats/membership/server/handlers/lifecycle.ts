import { atomic, call, personal, refusal, type Called, type Deps, type Write } from '@cella/org-db'
import { enrolling, entering } from '@cella/org-person/api'
import { actions } from '../../shared/models/commands.ts'
import { evolve, type Evolved } from '../../shared/models/evolve.ts'
import type { Accept, Accepted, Applied, Apply, End, Ended, Invite, Invited, Link, Withdraw } from '../../shared/models/member.ts'
import { known } from '../../shared/models/rules.ts'
import type { Open } from '../ports/index.ts'
import { happened, loading, moving, stale } from './member.ts'

type Command = keyof typeof actions
type Asked = { atomic?: boolean }

// A call of `op`, each item the write `each` makes of it, atomic as its
// label declares or its caller asks where the label leaves it to them
// (architecture/record-changes.md, "Plural calls").
const calling = <I, T, L>(op: Command, items: readonly I[], deps: Deps, o: Asked, each: (input: I) => Write<T, L>): Promise<Called<T>> =>
  call(deps, op, atomic(actions[op], o.atomic), items.map(each))

// Each handler reaches the database only through the Members port, which
// `open` opens on the reader's connection for a load and on the write's
// transaction for the rest; the api hands it the pg driver. An
// invitation, an application and each move load the membership, evolve
// it by membership's evolve and append it (architecture/code.md, "Handlers");
// a link and an acceptance change no membership. An application, a link
// and each move load it as their reader, before the write's transaction,
// a membership they cannot read loading as none; an invitation, which
// makes one, reads that none is there inside its transaction, and an
// acceptance, whose invitee reads nothing until it enrols their device,
// reads the link inside it too.

// The invitation: a person invited on the verdict date, holding nothing,
// and the link it is taken up by, if it comes with one. Someone the org
// knows already, as a worker, is the same person and keeps their name;
// someone new becomes a person, and their name is personal data, which
// the log commits to and the vault keeps. The membership is evolved from
// none and appended. `membership.invites` checks the write made the row
// and `membership.carries` that the link its payload names is the
// member's. An address a membership holds already is refused before the
// notary, and a link that is not 32 bytes in hex before it reaches it.
export function inviting(input: Invite, open: Open): Write<Invited> {
  const link = input.link ? digest(input.link) : undefined
  // Whether the invitation brought a new person in, so its payload commits
  // to their name.
  let fresh = false
  return {
    op: 'membership:member:invite' satisfies Command,
    request: input,
    state: async (tx) => {
      const op = 'membership:member:invite'
      const members = open(tx)
      const s = await members.load(input.address)
      const by = await members.by()
      if (s) {
        throw new Error(`${input.address} is a member's address already`)
      }
      fresh = (await entering(tx, { address: input.address, name: input.name })).new
      const next = evolve(null, happened(op, { member: input.address }, by))
      if (!(await members.append(next, null))) {
        throw stale()
      }
      if (link) {
        await members.link(input.address, link)
      }
      return { member: input.address, invited: next.invited ?? '', ...(link ? { link } : {}) }
    },
    payload: (v) => ({ ...v, ...(fresh ? { name: personal('person.person.name', input.address, input.name) } : {}) }),
  }
}

// Invitations, a call of them, each standing alone.
export async function invite(items: readonly Invite[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Invited>> {
  return calling('membership:member:invite', items, deps, o, (i) => inviting(i, open))
}

// The application, an employee asking to join by their own right: the
// applicant's membership, none where they were never invited, loaded as
// they read it, before the write's transaction; evolve invites the
// applicant on the verdict date, holding nothing, or marks the
// invitation they hold already with the day they applied, once, and the
// append writes it only where the membership is still as loaded, its
// version. Someone who is or was a member, or has applied already, is
// refused before the notary. It is a write only membership-motion's
// `apply` runs, in the transaction that puts the motion to admit them:
// `membership.applies` checks the write made the row, and that graft's
// guard that it put the motion.
export function applying(input: Apply, open: Open): Write<Applied, Evolved | null> {
  return {
    op: 'membership:member:apply' satisfies Command,
    request: input,
    load: (db) => open(db).load(input.member),
    state: async (tx, _, s) => {
      const op = 'membership:member:apply'
      const members = open(tx)
      const by = await members.by()
      if (s && (s.status !== 'invited' || s.applied !== null)) {
        throw new Error(`${input.member} is or was a member, or has applied already: one applies once`)
      }
      const next = evolve(s, happened(op, { member: input.member }, by))
      if (!(await members.append(next, s))) {
        throw stale()
      }
      return { member: input.member, applied: next.applied ?? '' }
    },
    payload: (v) => ({ ...v }),
  }
}

// Applications, a call of them, each standing alone; where
// membership-motion is installed, its guard refuses one that puts no
// motion, so there an application is that graft's `apply`.
export async function apply(items: readonly Apply[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Applied>> {
  return calling('membership:member:apply', items, deps, o, (i) => applying(i, open))
}

// A link's digest as a write carries it: 32 bytes in hex.
export function digest(link: string): string {
  const d = link.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(d)) {
    throw new Error('an invitation link is 32 bytes in hex')
  }
  return d
}

// A new link for someone invited, under the power to invite, as a lost
// link is replaced or an imported member is first given one; someone the
// org never invited, or one its inviter cannot read, is refused before
// the notary, in the same words, and `membership.links` checks the rest.
// The membership is loaded as its inviter reads it, then read again
// inside the write's transaction, as the link is recorded.
export function linking(input: Link, open: Open): Write<Link> {
  const link = digest(input.link)
  const none = () => new Error(`no one invited is ${input.member}`)
  return {
    op: 'membership:member:link' satisfies Command,
    request: input,
    load: async (db) => {
      await loading(input.member, open, none)(db)
    },
    state: async (tx) => {
      const members = open(tx)
      if (!(await members.load(input.member))) {
        throw none()
      }
      await members.link(input.member, link)
      return { member: input.member, link }
    },
    payload: (v) => ({ ...v }),
  }
}

// New links, a call of them, each standing alone.
export async function link(items: readonly Link[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Link>> {
  return calling('membership:member:link', items, deps, o, (i) => linking(i, open))
}

// An invitation taken up by its link, signed by the first device it
// enrols: the device is the invitee's, enrolled on the verdict date by no
// device, so the keyring finds it in this write's own state, and the
// acceptance keeps its label. A secret no link of theirs is the digest
// of, or an invitation taken up already, is refused before the notary;
// `membership.accepts` checks the rest.
export function accepting(input: Accept, open: Open): Write<Accepted> {
  const secret = digest(input.secret)
  const key = input.key.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(key)) {
    throw new Error('a device key is 32 bytes in hex')
  }
  const label = input.label.trim() || 'first device'
  return {
    op: 'membership:member:accept' satisfies Command,
    request: input,
    state: async (tx) => {
      const members = open(tx)
      const link = await members.linked(secret, input.member)
      if (link === null) {
        throw new Error(`this link is not an invitation of ${input.member}`)
      }
      if (await members.accepted(input.member)) {
        throw new Error(`${input.member} has taken up their invitation already`)
      }
      // A first device is a browser's, which makes it in Ed25519.
      await enrolling(tx, { key, alg: 'ed25519', address: input.member, label })
      const accepted = await members.accept(input.member, key, label)
      return { member: input.member, link, key, accepted }
    },
    // The label is the invitee's wording and stays out.
    payload: (v) => ({
      ...v,
      label: personal('membership.invitation.label', input.member, label),
      device: personal('person.device.label', input.member, label),
    }),
  }
}

// Acceptances, a call of them, standing or falling whole.
export async function accept(items: readonly Accept[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Accepted>> {
  return calling('membership:member:accept', items, deps, o, (i) => accepting(i, open))
}

// A suspension or an exclusion, each citing the motion that asks it, or a
// withdrawal, the member's own, citing none. The status moves only along
// its lifecycle, and once: a member suspended or exited already is
// refused before evolve, in the lifecycle trigger's words, even that day
// (`moving`). `membership.ends` checks the write moved it, the
// membership-motion graft's guard that the cited motion asks it,
// membership-motion's that it carried; and `membership.withdraws` that a
// withdrawal is the actor's own, whatever mandate grants its power.
// An exit is the hook the books hang on: once it settles, a graft joining
// the books reacts to `membership:member:exclude` with a write of its own,
// citing the same motion, and to `membership:member:withdraw` with the
// member's own, as the member's capital is frozen and withdrawn.
// Evolve sets a suspension's status `suspended` and clears the day the
// last one was lifted, and an exclusion's or a withdrawal's `exited`,
// with how they left.
function ending<O extends 'membership:member:suspend' | 'membership:member:exclude' | 'membership:member:withdraw'>(
  op: O,
  input: End | Withdraw,
  open: Open,
): Write<Ended, Evolved> {
  // Someone who is no member withdrawing is refused before the notary; a
  // carried write naming no one is refused in `membership.ends`' words,
  // which name no one, and is forgone, letting the motion's next action
  // go. A membership its actor cannot read is refused as one not there.
  const none = () =>
    op === 'membership:member:withdraw' ? new Error(`${input.member} is no member`) : refusal(known.refuse.reason, known.refuse.fix)
  return {
    op,
    request: input,
    load: loading(input.member, open, none),
    state: async (tx, _, s) => {
      const next = await moving(open(tx), op, { member: input.member }, s)
      return { member: input.member, on: (op === 'membership:member:suspend' ? next.suspended : next.exited) ?? '' }
    },
    payload: (v) => ({ member: v.member, ...('motion' in input ? { motion: input.motion } : {}) }),
  }
}

// Suspensions, a call of them, each standing alone. Each write of an
// ending names its op and request as written, which `cella check public`
// reads its request by.
export async function suspend(items: readonly End[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Ended>> {
  return calling('membership:member:suspend', items, deps, o, (i) => ({ ...ending('membership:member:suspend', i, open), op: 'membership:member:suspend', request: i }))
}

// A suspension lifted, citing the motion that asks it: evolve makes the
// member active again from the verdict date, which `reinstated` keeps,
// the day of their suspension kept too. One invited, active or exited is
// refused before evolve, in the lifecycle trigger's words, even that
// day. The membership-motion graft's guard checks the cited motion asks
// it.
function reinstating(input: End, open: Open): Write<Ended, Evolved> {
  return {
    op: 'membership:member:reinstate',
    request: input,
    load: loading(input.member, open, () => refusal(known.refuse.reason, known.refuse.fix)),
    state: async (tx, _, s) => {
      const next = await moving(open(tx), 'membership:member:reinstate', { member: input.member }, s)
      return { member: input.member, on: next.reinstated ?? '' }
    },
    payload: (v) => ({ member: v.member, motion: input.motion }),
  }
}

// Reinstatements, a call of them, each standing alone.
export async function reinstate(items: readonly End[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Ended>> {
  return calling('membership:member:reinstate', items, deps, o, (i) => reinstating(i, open))
}

// Exclusions, a call of them, each standing alone.
export async function exclude(items: readonly End[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Ended>> {
  return calling('membership:member:exclude', items, deps, o, (i) => ({ ...ending('membership:member:exclude', i, open), op: 'membership:member:exclude', request: i }))
}

// Withdrawals, a call of them, standing or falling whole.
export async function withdraw(items: readonly Withdraw[], deps: Deps, open: Open, o: Asked = {}): Promise<Called<Ended>> {
  return calling('membership:member:withdraw', items, deps, o, (i) => ({ ...ending('membership:member:withdraw', { member: i.member }, open), op: 'membership:member:withdraw', request: { member: i.member } }))
}
