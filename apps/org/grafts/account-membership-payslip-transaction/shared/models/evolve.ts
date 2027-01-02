import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { erased } from '@cella/org-account/models'
import type { Plan } from './plan.ts'

// Account-membership-payslip-transaction's state evolved from its own
// domain events (architecture/record-changes.md, "One command"): an associate's plan of
// instalments, read by its own payload keys from a spread, whose handler
// is this graft's; and what a run's payment withheld from each associate
// and paid in through their pay, read from the figures its payload keeps
// of this graft's (`kept`), as its fold reads them once
// payslip-transaction's has posted the payment. The payment in through
// pay is a row of `account_membership_transaction.paid`, which
// account-membership-transaction's evolve leaves to this graft; the
// payment's entry is the transaction feat's evolve's to post. A row's
// circle, which no entry names, it leaves out; an instalment and what a
// month withheld and paid in, personal, it holds as the commitment the
// log keeps, as its fold applies it. The folds stay the authority: its
// test holds a log folded by them and replayed by this evolve equal, row
// for row, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A plan as evolve holds it: as `plan` holds it but its circle, its
// instalment as its commitment.
export interface Planned {
  member: string
  instalments: number
  currency: string
  since: string
  prior: number
  each: Committed | null
}

// What a month's pay withheld from an associate as evolve holds it: as
// `withheld` holds it but its circle, its amount as its commitment.
export interface Withholding {
  month: string
  member: string
  currency: string
  entry: string
  amount: Committed | null
}

// A payment in through pay as evolve holds it: as
// `account_membership_transaction.paid` holds it but its circle, its
// amount as its commitment.
export interface PaidThrough {
  entry: string
  member: string
  currency: string
  via: 'pay'
  committed: Committed | null
}

// Each instalment a spread committed to, by member and entry, a plan
// spread again keeping the commitment of the one it replaced, as the log
// does.
export interface SpreadMade {
  member: string
  each: Committed | null
}

// The state a log evolves to: the plans by member, every instalment a
// spread committed to by member and entry, what each month withheld by
// month and member, and the payments in through pay by entry and member.
export interface Instalments {
  plans: Map<string, Planned>
  spreads: Map<string, SpreadMade>
  withheld: Map<string, Withholding>
  paid: Map<string, PaidThrough>
}

// One associate's figure a run's payment kept: what it withheld, or what
// it paid in through their pay.
export interface Kept {
  member: string
  amount: Committed | null
}

// Account-membership-payslip-transaction's domain events: an associate's
// plan spread on the entry's day; what a run's payment withheld and paid
// in through pay, each figure by its associate; and an erasure of a
// member's `books` data, which takes their commitments, as its fold takes
// them (`cella.fold_erasures`).
export type Event =
  | { type: 'spread'; n: number; member: string; instalments: number; currency: string; since: string; each: Committed | null }
  | { type: 'withheld'; n: number; month: string; entry: string; withheld: Kept[]; paid: Kept[] }
  | { type: 'erased'; n: number; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { spread: 1, withheld: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The fields of the figures a run's payment keeps of this graft's.
export const fields = {
  each: 'account_membership_payslip_transaction.plan.each',
  withheld: 'account_membership_payslip_transaction.withheld.amount',
  paid: 'account_membership_transaction.paid.amount',
} as const

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`account-membership-payslip-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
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
    throw new Error(`account-membership-payslip-transaction: entry ${n} keeps ${what} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The state with nothing in it.
export const empty = (): Instalments => ({ plans: new Map(), spreads: new Map(), withheld: new Map(), paid: new Map() })

// The domain event an entry of the log is, or null for another slice's
// and for a run's payment that kept nothing of this graft's. Each
// currency the org's base, `base`, where the entry names none.
export function event(entry: Entry, base: string): Event | null {
  const { n, payload: p } = entry
  if (entry.op === 'account:capital:spread') {
    const member = String(p.member)
    return { type: 'spread', n, member, instalments: Number(p.instalments), currency: text(p.currency) ?? base, since: entry.date, each: committed(p.each, n, `${member}'s instalment`) }
  }
  if (entry.op !== 'payslip:run:pay') {
    return null
  }
  const kept = ((p.kept as { field: string; subject: string; cents: unknown }[] | undefined) ?? []).filter((k) => k.field === fields.withheld || k.field === fields.paid)
  if (kept.length === 0) {
    return null
  }
  const of = (field: string, what: string) =>
    kept.filter((k) => k.field === field).map((k) => ({ member: String(k.subject), amount: committed(k.cents, n, `what ${k.subject}'s pay ${what}`) }))
  return { type: 'withheld', n, month: String(p.month), entry: String(p.entry), withheld: of(fields.withheld, 'withheld'), paid: of(fields.paid, 'paid in') }
}

// The state after an event, from the one before it, as its folds write
// it; a fresh state, the one before it unchanged. A spread makes or
// replaces the member's plan, counting what evolve holds withheld from
// them before it; a payment's figures are each in the currency of its
// associate's plan, the org's base, `base`, where they have none. It
// refuses what the tables' keys refuse, an instalment withheld twice in a
// month and a payment in recorded twice.
export function evolve(before: Instalments, e: Event, base: string): Instalments {
  const s: Instalments = { plans: new Map(before.plans), spreads: new Map(before.spreads), withheld: new Map(before.withheld), paid: new Map(before.paid) }
  const refuse = (why: string): never => {
    throw new Error(`account-membership-payslip-transaction: entry ${e.n} ${why}`)
  }
  switch (e.type) {
    case 'spread': {
      const prior = [...s.withheld.values()].filter((w) => w.member === e.member).length
      s.plans.set(e.member, { member: e.member, instalments: e.instalments, currency: e.currency, since: e.since, prior, each: e.each })
      s.spreads.set(`${e.member} ${e.n}`, { member: e.member, each: e.each })
      return s
    }
    case 'withheld': {
      const currency = (member: string) => s.plans.get(member)?.currency ?? base
      for (const k of e.withheld) {
        const key = `${e.month} ${k.member}`
        if (s.withheld.has(key)) {
          refuse(`withholds ${k.member}'s instalment of ${e.month}, withheld already`)
        }
        s.withheld.set(key, { month: e.month, member: k.member, currency: currency(k.member), entry: e.entry, amount: k.amount })
      }
      for (const k of e.paid) {
        const key = `${e.entry} ${k.member}`
        if (s.paid.has(key)) {
          refuse(`records ${k.member}'s payment in through pay by ${e.entry}, which is recorded already`)
        }
        s.paid.set(key, { entry: e.entry, member: k.member, currency: currency(k.member), via: 'pay', committed: k.amount })
      }
      return s
    }
    case 'erased': {
      const gone = <T extends { member: string }>(m: Map<string, T>, field: keyof T) => {
        for (const [k, x] of m) {
          const c = x[field] as Committed | null
          if (x.member === e.member && c) {
            m.set(k, { ...x, [field]: { ...c, commitment: null } })
          }
        }
      }
      gone(s.plans, 'each')
      gone(s.spreads, 'each')
      gone(s.withheld, 'amount')
      gone(s.paid, 'committed')
      return s
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it: each row as its table held it but its circle, a personal
// figure the commitment the founding keeps, the payments in through pay
// among `account_membership_transaction.paid`'s; null for any other
// entry.
export function carried(entry: Entry): Instalments | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const state = empty()
  for (const r of rows('account_membership_payslip_transaction.plan')) {
    const member = String(r.member)
    const each = committed(r.each, entry.n, `${member}'s instalment`)
    state.plans.set(member, { member, instalments: Number(r.instalments), currency: String(r.currency), since: String(r.since), prior: Number(r.prior), each })
    state.spreads.set(`${member} ${entry.n}`, { member, each })
  }
  for (const r of rows('account_membership_payslip_transaction.withheld')) {
    const member = String(r.member)
    state.withheld.set(`${r.month} ${member}`, { month: String(r.month), member, currency: String(r.currency), entry: String(r.entry), amount: committed(r.amount, entry.n, `what ${member}'s pay withheld`) })
  }
  for (const r of rows('account_membership_transaction.paid').filter((r) => r.via === 'pay')) {
    const member = String(r.member)
    state.paid.set(`${r.entry} ${member}`, { entry: String(r.entry), member, currency: String(r.currency), via: 'pay', committed: committed(r.amount, entry.n, `what ${member}'s pay paid in`) })
  }
  return state
}

// The state a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, each
// currency the org's base, `base`, where its entry names none. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>, base: string): Instalments {
  let state = empty()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, base)
    if (was) {
      state = evolve(state, upcast<Event>(versions, upcasters, was, written(entry, was.type)), base)
    }
    for (const member of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, member }, base)
    }
  }
  return state
}

const one = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? '')).trim()

// What a write of this graft's block on a member's page would leave the
// plan it shows, as the page shows at once while the write is under way
// (immediate intent): Spread from my pay, the entry its command would log
// for the count its form names, `by.fields.instalments`, by `actor` on
// `day`, read as `event` reads it and evolved on the plan and what pay
// withheld shown, the same evolve replay equality holds equal to the
// folds: a plan of that many instalments since the day, counting what was
// withheld before it. Its instalment, which the server works out from
// what is owed and the log keeps only as its commitment, is unknown until
// the write settles. The block's data names no member, so the plan is
// evolved by a key of its own. Null for a count that is no whole number
// above nought, which the shell refuses, where nothing is owed, and for
// any other write. Whether the count is within what the statutes allow
// is its guard's, and whether the plan is the actor's own core's guard
// on the power's, which still decide.
export function intended(action: string, p: Plan, by: { actor: string; day: string; fields: Record<string, string | string[]> }): Plan | null {
  const count = one(by.fields.instalments)
  if (action !== 'spread' || !/^[0-9]+$/.test(count) || Number(count) <= 0 || p.unpaid <= 0) {
    return null
  }
  const shown = empty()
  for (const w of p.withheld) {
    shown.withheld.set(`${w.month} `, { month: w.month, member: '', currency: '', entry: w.entry, amount: null })
  }
  let made: Planned | undefined
  try {
    const e = event({ n: 0, op: 'account:capital:spread', actor: by.actor, date: by.day, payload: { member: '', instalments: Number(count), each: { $commit: '' } }, v: versions }, '')!
    made = evolve(shown, e, '').plans.get('')
  } catch {
    return null
  }
  return made ? { ...p, instalments: made.instalments, since: made.since, each: null } : null
}
