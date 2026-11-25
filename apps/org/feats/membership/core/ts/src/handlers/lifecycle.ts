import type { Outcome } from '@cella/org-actions'
import { personal, write, type Db, type Deps, type Write } from '@cella/org-db'
import { enrolling, entering } from '@cella/org-person/api'
import type { actions } from '../models/actions.ts'
import type { Accept, Accepted, Applied, Apply, End, Ended, Invite, Invited, Link, Withdraw } from '../models/member.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// The invitation: a person invited on the verdict date, holding nothing,
// and the link it is taken up by, if it comes with one. Someone the coop
// knows already, as a worker, is the same person and keeps their name;
// someone new becomes a person, and their name is personal data, which
// the log commits to and the vault keeps. `membership.invites` checks the
// write made the row and `membership.carries` that the link its payload
// names is the member's. A link that is not 32 bytes in hex is refused
// before it reaches the notary.
export function inviting(input: Invite): Write<Invited> {
  const link = input.link ? digest(input.link) : undefined
  // Whether the invitation brought a new person in, so its payload commits
  // to their name.
  let fresh = false
  return {
    op: 'membership:member:invite' satisfies Action,
    request: input,
    state: async (tx) => {
      const taken = await tx.query('SELECT FROM membership.member WHERE address = $1', [input.address])
      if (taken.rowCount) {
        throw new Error(`${input.address} is a member's address already`)
      }
      fresh = (await entering(tx, { address: input.address, name: input.name })).new
      const { rows } = await tx.query<{ invited: string }>(
        `INSERT INTO membership.member (address, status, invited) VALUES ($1, 'invited', cella.verdict_date())
         RETURNING to_char(invited, 'YYYY-MM-DD') AS invited`,
        [input.address],
      )
      if (link) {
        await linked(tx, input.address, link)
      }
      return { member: input.address, invited: rows[0].invited, ...(link ? { link } : {}) }
    },
    payload: (v) => ({ ...v, ...(fresh ? { name: personal('person.person.name', input.address, input.name) } : {}) }),
  }
}

export async function invite(input: Invite, deps: Deps): Out<'membership:member:invite', Invited> {
  return write(deps, inviting(input))
}

// The application, an employee asking to join by their own right: invites
// the applicant on the verdict date, holding nothing, or marks the
// invitation they hold already, and records the day they applied, once.
// Someone who is or was a member, or has applied already, is refused
// before the notary. It is a write only
// membership-motion's `apply` runs, in the transaction that puts
// the motion to admit them: `membership.applies` checks the write made
// the row, and that graft's guard that it put the motion.
export function applying(input: Apply): Write<Applied> {
  return {
    op: 'membership:member:apply' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ applied: string }>(
        `INSERT INTO membership.member (address, status, invited, applied) VALUES ($1, 'invited', cella.verdict_date(), cella.verdict_date())
         ON CONFLICT (address) DO UPDATE SET applied = cella.verdict_date()
         WHERE membership.member.status = 'invited' AND membership.member.applied IS NULL
         RETURNING to_char(applied, 'YYYY-MM-DD') AS applied`,
        [input.member],
      )
      if (!rows[0]) {
        throw new Error(`${input.member} is or was a member, or has applied already: one applies once`)
      }
      return { member: input.member, applied: rows[0].applied }
    },
    payload: (v) => ({ ...v }),
  }
}

// A link's digest as a write carries it: 32 bytes in hex.
export function digest(link: string): string {
  const d = link.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(d)) {
    throw new Error('an invitation link is 32 bytes in hex')
  }
  return d
}

async function linked(tx: Db, member: string, link: string) {
  await tx.query(`INSERT INTO membership.link (digest, member, made) VALUES (decode($1, 'hex'), $2, cella.verdict_date())`, [link, member])
}

// A new link for someone invited, under the power to invite, as a lost
// link is replaced or an imported member is first given one; someone the
// coop never invited is refused before the notary, and `membership.links`
// checks the rest.
export function linking(input: Link): Write<Link> {
  const link = digest(input.link)
  return {
    op: 'membership:member:link' satisfies Action,
    request: input,
    state: async (tx) => {
      if (!(await tx.query('SELECT FROM membership.member WHERE address = $1', [input.member])).rowCount) {
        throw new Error(`no one invited is ${input.member}`)
      }
      await linked(tx, input.member, link)
      return { member: input.member, link }
    },
    payload: (v) => ({ ...v }),
  }
}

export async function link(input: Link, deps: Deps): Out<'membership:member:link', Link> {
  return write(deps, linking(input))
}

// An invitation taken up by its link, signed by the first device it
// enrols: the device is the invitee's, enrolled on the verdict date by no
// device, so the keyring finds it in this write's own state, and the
// acceptance keeps its label. A secret no link of theirs is the digest
// of, or an invitation taken up already, is refused before the notary;
// `membership.accepts` checks the rest.
export function accepting(input: Accept): Write<Accepted> {
  const secret = digest(input.secret)
  const key = input.key.trim().toLowerCase()
  if (!/^[0-9a-f]{64}$/.test(key)) {
    throw new Error('a device key is 32 bytes in hex')
  }
  const label = input.label.trim() || 'first device'
  return {
    op: 'membership:member:accept' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ link: string }>(
        `SELECT encode(digest, 'hex') AS link FROM membership.link WHERE digest = sha256(decode($1, 'hex')) AND member = $2`,
        [secret, input.member],
      )
      if (!rows[0]) {
        throw new Error(`this link is not an invitation of ${input.member}`)
      }
      if ((await tx.query('SELECT FROM membership.invitation WHERE member = $1', [input.member])).rowCount) {
        throw new Error(`${input.member} has taken up their invitation already`)
      }
      await enrolling(tx, { key, address: input.member, label })
      const accepted = await tx.query<{ accepted: string }>(
        `INSERT INTO membership.invitation (member, key, label, accepted) VALUES ($1, decode($2, 'hex'), $3, cella.verdict_date())
         RETURNING to_char(accepted, 'YYYY-MM-DD') AS accepted`,
        [input.member, key, label],
      )
      return { member: input.member, link: rows[0].link, key, accepted: accepted.rows[0].accepted }
    },
    // The label is the invitee's wording and stays out.
    payload: (v) => ({
      ...v,
      label: personal('membership.invitation.label', input.member, label),
      device: personal('person.device.label', input.member, label),
    }),
  }
}

export async function accept(input: Accept, deps: Deps): Out<'membership:member:accept', Accepted> {
  return write(deps, accepting(input))
}

// A suspension or an exclusion, each citing the motion that asks it, or a
// withdrawal, the member's own, citing none. The status moves only along
// its lifecycle, and once (`membership.moves`): a member suspended or
// exited already is refused by it, even that day. `membership.ends`
// checks the write moved it, the membership-motion graft's guard that
// the cited motion asks it, membership-motion's that it carried; and
// `membership.withdraws` that a withdrawal is the actor's own.
// An exit is the hook the books hang on: once it settles, a graft joining
// the books reacts to `membership:member:exclude` with a write of its own,
// citing the same motion, and to `membership:member:withdraw` with the
// member's own, as the member's capital is frozen and withdrawn.
function ending<O extends 'membership:member:suspend' | 'membership:member:exclude' | 'membership:member:withdraw'>(
  op: O,
  input: End | Withdraw,
): Write<Ended> {
  // The status a write leaves, and the column dating it, are one name.
  const status = op === 'membership:member:suspend' ? 'suspended' : 'exited'
  // How an exited member left; a suspension leaves it none.
  const exit = { 'membership:member:suspend': null, 'membership:member:exclude': 'excluded', 'membership:member:withdraw': 'withdrew' }[op]
  // A suspension clears the day the last one was lifted, so `suspended`
  // and `reinstated` bound the latest.
  const lifted = op === 'membership:member:suspend' ? ', reinstated = NULL' : ''
  return {
    op,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ on: string }>(
        `UPDATE membership.member SET status = $2, ${status} = cella.verdict_date(), exit = $3${lifted}
         WHERE address = $1
         RETURNING to_char(${status}, 'YYYY-MM-DD') AS on`,
        [input.member, status, exit],
      )
      // Someone who is no member withdrawing is refused before the notary;
      // a carried write naming no one is left to its guards, and one
      // repeating a move to the lifecycle's trigger, which refuse it and
      // let the motion's next action go.
      if (!rows[0] && op === 'membership:member:withdraw') {
        throw new Error(`${input.member} is no member`)
      }
      return { member: input.member, on: rows[0]?.on ?? '' }
    },
    payload: (v) => ({ member: v.member, ...('motion' in input ? { motion: input.motion } : {}) }),
  }
}

export async function suspend(input: End, deps: Deps): Out<'membership:member:suspend', Ended> {
  return write(deps, ending('membership:member:suspend', input))
}

// A suspension lifted, citing the motion that asks it: the member active
// again from the verdict date, which `reinstated` keeps, the day of their
// suspension kept too. One active, or exited, is
// refused by the lifecycle's trigger, even that day; one invited, by
// `membership.ends`, since only admit makes them active. The
// membership-motion graft's guard checks the cited motion asks it.
export async function reinstate(input: End, deps: Deps): Out<'membership:member:reinstate', Ended> {
  return write(deps, {
    op: 'membership:member:reinstate',
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<{ on: string }>(
        `UPDATE membership.member SET status = 'active', reinstated = cella.verdict_date() WHERE address = $1
         RETURNING to_char(reinstated, 'YYYY-MM-DD') AS on`,
        [input.member],
      )
      return { member: input.member, on: rows[0]?.on ?? '' }
    },
    payload: (v) => ({ member: v.member, motion: input.motion }),
  })
}

export async function exclude(input: End, deps: Deps): Out<'membership:member:exclude', Ended> {
  return write(deps, ending('membership:member:exclude', input))
}

export async function withdraw(input: Withdraw, deps: Deps): Out<'membership:member:withdraw', Ended> {
  return write(deps, ending('membership:member:withdraw', { member: input.member }))
}
