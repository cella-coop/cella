import type { Outcome } from '@cella/org-commands'
import { personal, refusal, write, type Db, type Deps } from '@cella/org-db'
import type { actions } from '../../shared/models/commands.ts'
import type { AddAuthor, Added, Adopt, Adopted, Change, Draft, Drafted, Published, Revise, Revised, Withdrawn } from '../../shared/models/proposal.ts'
import type { OpenProposals } from '../ports/index.ts'

type Command = keyof typeof actions
type Out<O extends Command, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Proposals port,
// which `open` opens on the reader's connection for its load and on the
// write's transaction for the rest; the api hands it the pg driver. A
// command naming a proposal loads it as its reader first, one not there,
// or one they cannot read, refused in the same words, so a refusal never
// tells that a proposal exists; what it writes it reads again inside the
// transaction, where its guard judges the whole.

// A proposal as its reader loads it, before the write's transaction: its
// owning circle.
export const loading = (proposal: string, open: OpenProposals) => async (db: Db): Promise<string> => {
  const circle = await open(db).circle(proposal)
  if (!circle) {
    throw refusal(`no proposal ${proposal}`)
  }
  return circle
}

// Drafts a proposal on the verdict date, numbered by the server, in the
// circle it names or the assembly, its drafter its first author, and
// authored jointly by the circle it names, if any. The title may name a
// person, so the log keeps its commitment and the vault the title.
export async function draft(input: Draft, deps: Deps, open: OpenProposals): Out<'proposal:proposal:draft', Drafted> {
  return write(deps, {
    op: 'proposal:proposal:draft' satisfies Command,
    request: input,
    state: (tx) => open(tx).draft(input, deps.actor),
    payload: (v) => ({ ...v, title: personal('proposal.proposal.title', v.proposal, input.title) }),
  })
}

// Freezes a proposal's saved text as its next revision, on the verdict
// date, with what changed in its authors' words, numbered under a lock
// on the proposal. A proposal with no text yet makes none, and its guard
// says so; the entry names the revision by its number and the hash the
// database gave it, which its fold checks.
export async function revise(input: Revise, deps: Deps, open: OpenProposals): Out<'proposal:proposal:revise', Revised> {
  return write(deps, {
    op: 'proposal:proposal:revise' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      const circle = await proposals.hold(input.proposal)
      if (!circle) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      const made = await proposals.revise(input.proposal, input.note)
      return { proposal: input.proposal, circle, revision: made?.n ?? null, hash: made?.hash ?? null }
    },
    payload: (v) => ({ ...v, note: input.note }),
  })
}

// Opens a draft for discussion on the verdict date. One that is no draft
// is left as it is, and its guard says why.
export async function publish(input: Change, deps: Deps, open: OpenProposals): Out<'proposal:proposal:publish', Published> {
  return write(deps, {
    op: 'proposal:proposal:publish' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      const circle = await proposals.circle(input.proposal)
      if (!circle) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      return { proposal: input.proposal, circle, opened: await proposals.publish(input.proposal) }
    },
    payload: (v) => ({ ...v }),
  })
}

// Withdraws a draft or an open proposal on the verdict date. One adopted
// or withdrawn already is left as it is, and its guard says why.
export async function withdraw(input: Change, deps: Deps, open: OpenProposals): Out<'proposal:proposal:withdraw', Withdrawn> {
  return write(deps, {
    op: 'proposal:proposal:withdraw' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      const circle = await proposals.circle(input.proposal)
      if (!circle) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      return { proposal: input.proposal, circle, ended: await proposals.withdraw(input.proposal) }
    },
    payload: (v) => ({ ...v }),
  })
}

// Adds a person as another author of a proposal, from the verdict date;
// one who authors it already is left as they are, and its guard says so.
export async function add(input: AddAuthor, deps: Deps, open: OpenProposals): Out<'proposal:author:add', Added> {
  return write(deps, {
    op: 'proposal:author:add' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      const circle = await proposals.circle(input.proposal)
      if (!circle) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      return { proposal: input.proposal, circle, person: input.person, joined: await proposals.add(input.proposal, input.person) }
    },
    payload: (v) => ({ ...v }),
  })
}

// Adopts an open proposal at a revision it holds, on the verdict date,
// citing the motion that passed: the write a passing motion's close
// carries, through motion-proposal. A proposal no longer open, or a
// revision it does not hold, is left as it is, and its guard says why.
export async function adopt(input: Adopt, deps: Deps, open: OpenProposals): Out<'proposal:proposal:adopt', Adopted> {
  return write(deps, {
    op: 'proposal:proposal:adopt' satisfies Command,
    request: input,
    load: loading(input.proposal, open),
    state: async (tx) => {
      const proposals = open(tx)
      const circle = await proposals.circle(input.proposal)
      if (!circle) {
        throw refusal(`no proposal ${input.proposal}`)
      }
      const adopted = await proposals.adopt(input.proposal, input.revision, input.motion)
      return { proposal: input.proposal, circle, revision: input.revision, motion: input.motion, adopted }
    },
    payload: (v) => ({ ...v }),
  })
}
