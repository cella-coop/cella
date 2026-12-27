import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { erased } from '@cella/org-account/models'

// Account-membership-returns-transaction's state evolved from its own
// domain event (architecture/record-changes.md, "One command"): the credit of an
// associate's part of a distribution's work share employed in shares,
// read by its own payload keys from the write whose handler is this
// graft's. The entry is the transaction feat's evolve's to post and what
// the member holds the membership feat's to evolve, from the same entry,
// each handed the part it makes, `posting` and `crediting`; this evolve
// makes only the credit. A credit's circle, which no entry names, it
// leaves out; its shares and amount, personal, it holds as the
// commitments the log keeps, as its fold applies them. The folds stay the
// authority: its test holds a log folded by them and replayed by this
// evolve equal, row for row, as every e2e scenario folded holds its log
// (`_e2e/fold.ts`).

// An entry of the log, as evolve reads it: `v` the version of each
// domain event its op makes, as the notary stamped it when it was
// appended (`$v`).
export interface Entry {
  n: number
  op: string
  actor: string
  date: string
  payload: Record<string, unknown>
  v: Readonly<Record<string, number>>
}

// A personal value as the log committed to it, by the entry that did;
// its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// A credit as evolve holds it: as `credit` holds it but its circle, its
// shares and amount as their commitments.
export interface CreditMade {
  distribution: string
  member: string
  account: string
  currency: string
  until: string
  entry: string
  shares: Committed | null
  amount: Committed | null
}

// The fields of a credit's personal figures, as its payload commits to
// them.
export const fields = {
  shares: 'account_membership_returns_transaction.credit.shares',
  amount: 'account_membership_returns_transaction.credit.amount',
} as const

// Account-membership-returns-transaction's domain events: a part employed
// in shares, and an erasure of a member's `books` data, which takes their
// commitments, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'employed'; n: number; distribution: string; member: string; account: string; currency: string; until: string; entry: string; shares: Committed | null; amount: Committed | null }
  | { type: 'erased'; n: number; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { employed: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

const op = 'returns:part:employ'

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`account-membership-returns-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

// A personal value as its entry keeps it, `{ $commit }`, as
// `cella.commits` reads it; null for none.
const committed = (value: unknown, n: number, what: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as { $commit?: unknown }).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`account-membership-returns-transaction: entry ${n} keeps ${what} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The credits by distribution and member.
export type Credits = Map<string, CreditMade>

// The state with nothing in it.
export const empty = (): Credits => new Map()

// The domain event an entry of the log is, or null for another slice's;
// refused, as its fold refuses it, where it keeps no posting, so no fold
// rebuilds its entry. Its currency the coop's base, `base`, where the
// entry names none.
export function event(entry: Entry, base: string): Event | null {
  const { n, payload: p } = entry
  if (entry.op !== op) {
    return null
  }
  if (p.posting === null || p.posting === undefined) {
    throw new Error(`account-membership-returns-transaction: entry ${n} keeps no posting of the member's part in ${p.distribution}, so no fold rebuilds it`)
  }
  const member = String(p.member)
  return {
    type: 'employed',
    n,
    distribution: String(p.distribution),
    member,
    account: String(p.account),
    currency: text(p.currency) ?? base,
    until: String(p.until),
    entry: String(p.entry),
    shares: committed(p.shares, n, `the shares ${member}'s part bought`),
    amount: committed(p.amount, n, `the amount ${member}'s part bought`),
  }
}

// What the member holds once a part is employed, which the membership
// feat's evolve applies as the fold hands it `membership.fold_credit`;
// null for any other entry.
export function crediting(entry: Entry): { member: string; holds: number } | null {
  const p = entry.payload
  return entry.op === op ? { member: String(p.member), holds: Number(p.holds) } : null
}

// The entry an employing write posts and its posting, which the
// transaction feat's evolve posts as the fold hands it
// `transaction.fold_record`; null for any other entry.
export function posting(entry: Entry): { entry: string; posting: Record<string, unknown> } | null {
  const p = entry.payload
  const posted = p.posting as Record<string, unknown> | null | undefined
  return entry.op === op && typeof p.entry === 'string' && posted ? { entry: p.entry, posting: posted } : null
}

// The credits after an event, from those before it, as its fold writes
// them; fresh credits, those before unchanged. It refuses what the
// table's key refuses, a part credited twice.
export function evolve(before: Credits, e: Event): Credits {
  const s: Credits = new Map(before)
  switch (e.type) {
    case 'employed': {
      const key = `${e.distribution} ${e.member}`
      if (s.has(key)) {
        throw new Error(`account-membership-returns-transaction: entry ${e.n} credits ${e.member}'s part of ${e.distribution}, credited already by ${s.get(key)!.entry}`)
      }
      const { type: _, n: __, ...credit } = e
      s.set(key, credit)
      return s
    }
    case 'erased': {
      for (const [k, c] of s) {
        if (c.member === e.member) {
          s.set(k, {
            ...c,
            shares: c.shares && { ...c.shares, commitment: null },
            amount: c.amount && { ...c.amount, commitment: null },
          })
        }
      }
      return s
    }
  }
}

// The credits the log's founding, its first entry, carries, as evolve
// holds them: each as `credit` held it but its circle, its shares and
// amount the commitments the founding keeps; null for any other entry.
export function carried(entry: Entry): Credits | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const state = empty()
  for (const r of tables.find((t) => t.table === 'account_membership_returns_transaction.credit')?.rows ?? []) {
    const member = String(r.member)
    state.set(`${r.distribution} ${member}`, {
      distribution: String(r.distribution),
      member,
      account: String(r.account),
      currency: String(r.currency),
      until: String(r.until),
      entry: String(r.entry),
      shares: committed(r.shares, entry.n, `the shares ${member}'s part bought`),
      amount: committed(r.amount, entry.n, `the amount ${member}'s part bought`),
    })
  }
  return state
}

// The credits a log's settled entries make, in order: from those its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the credits before it, each
// currency the coop's base, `base`, where its entry names none. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>, base: string): Credits {
  let state = empty()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, base)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)))
    }
    for (const member of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, member })
    }
  }
  return state
}
