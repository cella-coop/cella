import { refusal } from '@cella/org-db'
import { day, decide } from '@cella/org-models'
import type { actions } from '../../shared/models/actions.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { rules, type Invoiced } from '../../shared/models/rules.ts'
import type { By, Version } from '../ports/index.ts'

// Each handler reaches the database only through the Invoices port, which
// `open` opens on the write's transaction; the api hands it the pg driver.
// Each item of an issue, send and void is a load, a decide, an evolve and
// an append (architecture.md, "Handlers", "Plural calls"), as expense's
// are; the guards still judge each item as the notary settles it, the
// authority.

export type Action = keyof typeof actions

// A personal value the notary commits to as it settles; evolve reads only
// that it is there.
export const pending = { $commit: '' }

// What invoice's rules judge of an invoice as evolve leaves it: an
// issue's number, and `next`, the one its series issues next once it is
// spent.
const judged = (s: Evolved, by: By, next: number | null): Invoiced => ({
  id: s.id,
  issued: day(s.issued),
  voided: s.voided === null ? null : day(s.voided),
  next,
  after: next === null ? null : s.number + 1,
  today: day(by.today),
})

// The command read as the domain event its entry will be, by the actor on
// the verdict date, evolved on the invoice loaded, none for an issue, and
// decided by invoice's rules over what evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words.
export const decided = (op: Action, s: Evolved | null, payload: Record<string, unknown>, by: By, next: number | null = null): Evolved => {
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, '')
  if (!e) {
    throw new Error(`invoice: ${op} is no event of an invoice`)
  }
  const after = evolve(s, e)
  const refused = decide(rules, op, judged(after, by, next))
  if (refused) {
    throw refusal(refused.refuse.reason, refused.refuse.fix)
  }
  return after
}

// The invoice loaded, refused in its guards' words where there is none,
// with its owning circle.
export const there = (loaded: { invoice: Evolved | null; circle: string | null }, invoice: string): { s: Evolved; circle: string } => {
  if (!loaded.invoice || !loaded.circle) {
    throw refusal(`no invoice ${invoice}`)
  }
  return { s: loaded.invoice, circle: loaded.circle }
}

// An invoice's version, the days it was loaded sent and voided on.
export const version = (s: Evolved): Version => ({ sent: s.sent, voided: s.voided })

export const moved = (s: Evolved) => refusal(`${s.id} moved on since it was read`)
