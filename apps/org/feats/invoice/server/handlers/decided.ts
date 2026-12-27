import { refusal, type Db } from '@cella/org-db'
import { day, decide, words } from '@cella/org-models'
import type { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules, there, type Invoiced } from '../../shared/models/rules.ts'
import type { By, Open, Version } from '../ports/index.ts'

// Each handler reaches the database only through the Invoices port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each item of
// an issue, send and void is a load, as its reader for a send and a void,
// a decide, an evolve and an append (architecture/code.md, "Handlers", "Plural
// calls"), as expense's are; the guards still judge each item as the
// notary settles it, the authority.

export type Command = keyof typeof actions

// A personal value the notary commits to as it settles; evolve reads only
// that it is there.
export const pending = { $commit: '' }

// What invoice's rules judge of an invoice as evolve leaves it: an
// issue's number, and `next`, the one its series issues next once it is
// spent, and its series and the number before it, which the words of a
// rule on them name.
const judged = (s: Evolved, by: By, next: number | null): Invoiced => ({
  named: s.id,
  id: s.id,
  issued: day(s.issued),
  voided: s.voided === null ? null : day(s.voided),
  next,
  after: next === null ? null : s.number + 1,
  series: s.series,
  before: null,
  missing: null,
  today: day(by.today),
})

// The command read as the domain event its entry will be, by the actor on
// the verdict date, evolved on the invoice loaded, none for an issue, and
// decided by invoice's rules over what evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words, its
// reason and its fix with the values it read.
export const decided = (op: Command, s: Evolved | null, payload: Record<string, unknown>, by: By, next: number | null = null): Evolved => {
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, '')
  if (!e) {
    throw new Error(`invoice: ${op} is no event of an invoice`)
  }
  const after = evolve(s, e)
  judge(op, after, by, next)
  return after
}

// The invoice decided by invoice's rules for `op`, as a write leaves it:
// one they refuse is refused before anything is written, in the rule's
// words, its reason and its fix with the values it read. A payment, a row
// of its own, leaves the invoice as it was loaded, so it is judged so.
export const judge = (op: Command, s: Evolved, by: By, next: number | null = null) => {
  const state = judged(s, by, next)
  const refused = decide(rules, op, state)
  if (refused) {
    const { reason, fix } = words(refused, state)
    throw refusal(reason, fix)
  }
}

// An invoice as its reader loads it, before the write's transaction,
// with its owning circle: one not there, or one they cannot read, refused
// in its guards' words, the same for both, so a refusal never tells that
// an invoice exists.
export type Loaded = { s: Evolved; circle: string }

export const loading = (invoice: string, open: Open) => async (db: Db): Promise<Loaded> => {
  const loaded = await open(db).load(invoice)
  if (!loaded) {
    const { reason, fix } = words(there, { named: invoice })
    throw refusal(reason, fix)
  }
  return { s: loaded.invoice, circle: loaded.circle }
}

// An invoice's version, the days it was loaded sent and voided on.
export const version = (s: Evolved): Version => ({ sent: s.sent, voided: s.voided })

export const moved = (s: Evolved) => refusal(`${s.id} moved on since it was read`)
