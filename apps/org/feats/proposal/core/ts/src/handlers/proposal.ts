import type { Outcome } from '@cella/org-actions'
import { personal, write, type Db, type Deps } from '@cella/org-db'
import type { actions } from '../models/actions.ts'
import type { AddAuthor, Added, Adopt, Adopted, Change, Draft, Drafted, Published, Revise, Revised, Withdrawn } from '../models/proposal.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

const circleOf = async (tx: Db, proposal: string) =>
  (await tx.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1', [proposal])).rows[0]?.circle ?? null

// Drafts a proposal on the verdict date, numbered by the server, in the
// circle it names or the assembly, its drafter its first author, and
// authored jointly by the circle it names, if any. The title may name a
// person, so the log keeps its commitment and the vault the title.
export async function draft(input: Draft, deps: Deps): Out<'proposal:proposal:draft', Drafted> {
  return write(deps, {
    op: 'proposal:proposal:draft' satisfies Action,
    request: input,
    state: async (tx) => {
      const { rows } = await tx.query<Drafted & { proposal: string }>(
        `INSERT INTO proposal.proposal (title, circle, joint, created)
         VALUES ($1, coalesce(nullif($2, ''), circle.assembly()), nullif($3, ''), cella.verdict_date())
         RETURNING id AS proposal, circle, joint, to_char(created, 'YYYY-MM-DD') AS created`,
        [input.title, input.circle ?? '', input.joint ?? ''],
      )
      await tx.query('INSERT INTO proposal.author (proposal, person, joined) VALUES ($1, $2, cella.verdict_date())', [rows[0].proposal, deps.actor])
      return rows[0]
    },
    payload: (v) => ({ ...v, title: personal('proposal.proposal.title', v.proposal, input.title) }),
  })
}

// Freezes a proposal's saved text as its next revision, on the verdict
// date, with what changed in its authors' words, numbered under a lock
// on the proposal. A proposal with no text yet makes none, and its guard
// says so; the entry names the revision by its number and the hash the
// database gave it, which its fold checks.
export async function revise(input: Revise, deps: Deps): Out<'proposal:proposal:revise', Revised> {
  return write(deps, {
    op: 'proposal:proposal:revise' satisfies Action,
    request: input,
    state: async (tx) => {
      const held = await tx.query<{ circle: string }>('SELECT circle FROM proposal.proposal WHERE id = $1 FOR UPDATE', [input.proposal])
      if (!held.rows[0]) {
        throw new Error(`no proposal ${input.proposal}`)
      }
      const { rows } = await tx.query<{ n: number; hash: string }>(
        `INSERT INTO proposal.revision (proposal, n, revised, note, snapshot)
         SELECT p.id, coalesce((SELECT max(r.n) FROM proposal.revision r WHERE r.proposal = p.id), 0) + 1, cella.verdict_date(), $2, p.body
         FROM proposal.proposal p WHERE p.id = $1 AND p.body IS NOT NULL
         RETURNING n, encode(hash, 'hex') AS hash`,
        [input.proposal, input.note],
      )
      return { proposal: input.proposal, circle: held.rows[0].circle, revision: rows[0]?.n ?? null, hash: rows[0]?.hash ?? null }
    },
    payload: (v) => ({ ...v, note: input.note }),
  })
}

// Opens a draft for discussion on the verdict date. One that is no draft
// is left as it is, and its guard says why.
export async function publish(input: Change, deps: Deps): Out<'proposal:proposal:publish', Published> {
  return write(deps, {
    op: 'proposal:proposal:publish' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await circleOf(tx, input.proposal)
      if (!circle) {
        throw new Error(`no proposal ${input.proposal}`)
      }
      const { rows } = await tx.query<{ opened: string }>(
        `UPDATE proposal.proposal SET state = 'open', opened = cella.verdict_date()
         WHERE id = $1 AND state = 'draft' RETURNING to_char(opened, 'YYYY-MM-DD') AS opened`,
        [input.proposal],
      )
      return { proposal: input.proposal, circle, opened: rows[0]?.opened ?? null }
    },
    payload: (v) => ({ ...v }),
  })
}

// Withdraws a draft or an open proposal on the verdict date. One adopted
// or withdrawn already is left as it is, and its guard says why.
export async function withdraw(input: Change, deps: Deps): Out<'proposal:proposal:withdraw', Withdrawn> {
  return write(deps, {
    op: 'proposal:proposal:withdraw' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await circleOf(tx, input.proposal)
      if (!circle) {
        throw new Error(`no proposal ${input.proposal}`)
      }
      const { rows } = await tx.query<{ ended: string }>(
        `UPDATE proposal.proposal SET state = 'withdrawn', ended = cella.verdict_date()
         WHERE id = $1 AND state IN ('draft', 'open') RETURNING to_char(ended, 'YYYY-MM-DD') AS ended`,
        [input.proposal],
      )
      return { proposal: input.proposal, circle, ended: rows[0]?.ended ?? null }
    },
    payload: (v) => ({ ...v }),
  })
}

// Adds a person as another author of a proposal, from the verdict date;
// one who authors it already is left as they are, and its guard says so.
export async function add(input: AddAuthor, deps: Deps): Out<'proposal:author:add', Added> {
  return write(deps, {
    op: 'proposal:author:add' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await circleOf(tx, input.proposal)
      if (!circle) {
        throw new Error(`no proposal ${input.proposal}`)
      }
      const { rows } = await tx.query<{ joined: string }>(
        `INSERT INTO proposal.author (proposal, person, joined)
         SELECT $1, $2, cella.verdict_date() WHERE EXISTS (SELECT FROM person.person q WHERE q.address = $2)
         ON CONFLICT DO NOTHING RETURNING to_char(joined, 'YYYY-MM-DD') AS joined`,
        [input.proposal, input.person],
      )
      return { proposal: input.proposal, circle, person: input.person, joined: rows[0]?.joined ?? null }
    },
    payload: (v) => ({ ...v }),
  })
}

// Adopts an open proposal at a revision it holds, on the verdict date,
// citing the motion that passed: the write a passing motion's close
// carries, through motion-proposal. A proposal no longer open, or a
// revision it does not hold, is left as it is, and its guard says why.
export async function adopt(input: Adopt, deps: Deps): Out<'proposal:proposal:adopt', Adopted> {
  return write(deps, {
    op: 'proposal:proposal:adopt' satisfies Action,
    request: input,
    state: async (tx) => {
      const circle = await circleOf(tx, input.proposal)
      if (!circle) {
        throw new Error(`no proposal ${input.proposal}`)
      }
      const { rows } = await tx.query<{ adopted: string }>(
        `UPDATE proposal.proposal SET state = 'adopted', ended = cella.verdict_date(), motion = $3, adopted = $2
         WHERE id = $1 AND state = 'open' AND EXISTS (SELECT FROM proposal.revision r WHERE r.proposal = $1 AND r.n = $2)
         RETURNING to_char(ended, 'YYYY-MM-DD') AS adopted`,
        [input.proposal, input.revision, input.motion],
      )
      return { proposal: input.proposal, circle, revision: input.revision, motion: input.motion, adopted: rows[0]?.adopted ?? null }
    },
    payload: (v) => ({ ...v }),
  })
}
