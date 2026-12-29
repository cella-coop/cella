import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import { erased } from '@cella/org-account/models'
import { whole } from '@cella/org-db'
import type { Called } from './capital.ts'
import type { Account } from './draw.ts'

// Account-membership-transaction's state evolved from its own domain
// events (architecture/record-changes.md, "One command"): a member's capital, their
// subscription, payments in, draws, repayments and withdrawal, read by
// its own payload keys from the writes whose handler is this graft's.
// The capital account a subscription opens is the account feat's evolve's
// to open and each entry the transaction feat's to post, from the same
// entry, each handed the part it makes, `holding` and `posting`; this
// evolve makes only the graft's rows. A row's circle, which no entry
// names, it leaves out; a payment in's and a draw's amount and what a
// withdrawal cancelled, personal, it holds as the commitment the log
// keeps, as its fold applies it. A payment withheld from pay, which
// account-membership-payslip-transaction records by `pay_in`, is that
// graft's to evolve. The folds stay the authority: its test holds a log
// folded by them and replayed by this evolve equal, row for row, as every
// e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A subscription as evolve holds it: as `subscription` holds it but its
// circle, its amount in its currency's minor units, what the exit
// cancelled as its commitment.
export interface Subscription {
  member: string
  account: string
  shares: number
  entry: string
  currency: string
  amount: number | null
  cancelled: Committed | null
}

// A payment in as evolve holds it: as `paid` holds it but its circle, its
// amount as its commitment.
export interface PaidIn {
  entry: string
  member: string
  currency: string
  via: 'bank' | 'pay'
  committed: Committed | null
}

// A draw as evolve holds it: as `draw` holds it but its circle, its
// amount as its commitment.
export interface DrawMade {
  entry: string
  member: string
  currency: string
  committed: Committed | null
}

// A repayment as evolve holds it: as `repayment` holds it but its
// circle, its amount in its currency's minor units.
export interface RepaymentDue {
  member: string
  n: number
  due: string
  currency: string
  amount: number
  entry: string | null
  paid: string | null
}

// A withdrawal as evolve holds it: its member and the entry that moved
// their capital.
export interface Withdrawal {
  member: string
  entry: string
}

// The state a log evolves to: the subscriptions and withdrawals by
// member, the payments in by entry and member, the draws by entry, and
// the repayments by member and number.
export interface Capital {
  subscriptions: Map<string, Subscription>
  paid: Map<string, PaidIn>
  draws: Map<string, DrawMade>
  repayments: Map<string, RepaymentDue>
  withdrawals: Map<string, Withdrawal>
}

// Account-membership-transaction's domain events: a member's shares
// subscribed, a payment in from the bank, a draw, a repayment paid on the
// entry's day, and a withdrawal drawing up its repayments; and an erasure
// of a member's `books` data, which takes their commitments, as its fold
// takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'subscribed'; n: number; member: string; account: string; shares: number; entry: string; currency: string; amount: number }
  | { type: 'paid'; n: number; member: string; entry: string; currency: string; amount: Committed | null }
  | { type: 'drew'; n: number; member: string; entry: string; currency: string; amount: Committed | null }
  | { type: 'repaid'; n: number; member: string; repayment: number; entry: string; date: string }
  | { type: 'withdrawn'; n: number; member: string; entry: string; currency: string; cancelled: Committed | null; repayments: { n: number; due: string; cents: number }[] }
  | { type: 'erased'; n: number; member: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { subscribed: 1, paid: 1, drew: 1, repaid: 1, withdrawn: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`account-membership-transaction: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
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
    throw new Error(`account-membership-transaction: entry ${n} keeps ${what} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

const ops: Readonly<Record<string, Exclude<Event['type'], 'erased'>>> = {
  'account:capital:subscribe': 'subscribed',
  'account:capital:pay': 'paid',
  'account:account:draw': 'drew',
  'account:capital:repay': 'repaid',
  'account:capital:withdraw': 'withdrawn',
  'account:own:withdraw': 'withdrawn',
}

// The state with nothing in it.
export const empty = (): Capital => ({ subscriptions: new Map(), paid: new Map(), draws: new Map(), repayments: new Map(), withdrawals: new Map() })

// The domain event an entry of the log is, or null for another slice's;
// refused, as its folds refuse it, where it keeps no posting, so no fold
// rebuilds its entry. Each currency the coop's base, `base`, where the
// entry names none.
export function event(entry: Entry, base: string): Event | null {
  const { n, payload: p } = entry
  const type = ops[entry.op]
  if (!type) {
    return null
  }
  if (p.posting === null || p.posting === undefined) {
    throw new Error(`account-membership-transaction: entry ${n} keeps no posting, so no fold rebuilds it`)
  }
  const member = String(p.member)
  const entered = String(p.entry)
  const currency = text(p.currency) ?? base
  switch (type) {
    case 'subscribed':
      return { type, n, member, account: String(p.account), shares: Number(p.shares), entry: entered, currency, amount: whole(p.amount) }
    case 'paid':
    case 'drew':
      return { type, n, member, entry: entered, currency, amount: committed(p.amount, n, `the amount ${member} ${type === 'paid' ? 'paid in' : 'drew'}`) }
    case 'repaid':
      return { type, n, member, repayment: Number(p.n), entry: entered, date: entry.date }
    case 'withdrawn':
      return {
        type,
        n,
        member,
        entry: entered,
        currency,
        cancelled: committed(p.cancelled, n, `what ${member}'s exit cancelled`),
        repayments: ((p.repayments as { n: number; due: string; cents: number }[] | undefined) ?? []).map((r) => ({ n: Number(r.n), due: String(r.due), cents: whole(r.cents) })),
      }
  }
}

// The capital account a subscription opens, under the parent it was
// opened under, its label as its commitment, which the account feat's
// evolve opens as the fold hands it `account.fold_holding`; null for any
// other entry.
export function holding(entry: Entry): { code: string; parent: string; holder: string; label: unknown } | null {
  const p = entry.payload
  return entry.op === 'account:capital:subscribe' ? { code: String(p.account), parent: String(p.parent), holder: String(p.member), label: p.label } : null
}

// The entry a write of this graft's posts and its posting, which the
// transaction feat's evolve posts as the fold hands it
// `transaction.fold_record`; null for any other entry and for one that
// names no entry.
export function posting(entry: Entry): { entry: string; posting: Record<string, unknown> } | null {
  const p = entry.payload
  const posted = p.posting as Record<string, unknown> | null | undefined
  return ops[entry.op] && typeof p.entry === 'string' && posted ? { entry: p.entry, posting: posted } : null
}

// The state after an event, from the one before it, as its folds write
// it; a fresh state, the one before it unchanged. It refuses what the
// table's keys refuse, a member subscribed or withdrawn twice and an
// entry recorded twice, and a repayment no withdrawal drew up or one
// paid already, which its guard refused and `stays_repaid` keeps.
export function evolve(before: Capital, e: Event): Capital {
  const s: Capital = {
    subscriptions: new Map(before.subscriptions),
    paid: new Map(before.paid),
    draws: new Map(before.draws),
    repayments: new Map(before.repayments),
    withdrawals: new Map(before.withdrawals),
  }
  const refuse = (why: string): never => {
    throw new Error(`account-membership-transaction: entry ${e.n} ${why}`)
  }
  switch (e.type) {
    case 'subscribed': {
      if (s.subscriptions.has(e.member)) {
        refuse(`subscribes ${e.member}, who subscribed already`)
      }
      for (const x of s.subscriptions.values()) {
        if (x.account === e.account || x.entry === e.entry) {
          refuse(`subscribes ${e.member} by ${e.entry} in ${e.account}, and ${x.member}'s subscription holds it already`)
        }
      }
      s.subscriptions.set(e.member, { member: e.member, account: e.account, shares: e.shares, entry: e.entry, currency: e.currency, amount: e.amount, cancelled: null })
      return s
    }
    case 'paid': {
      const key = `${e.entry} ${e.member}`
      if (s.paid.has(key)) {
        refuse(`records ${e.member}'s payment in by ${e.entry}, which is recorded already`)
      }
      s.paid.set(key, { entry: e.entry, member: e.member, currency: e.currency, via: 'bank', committed: e.amount })
      return s
    }
    case 'drew': {
      if (s.draws.has(e.entry)) {
        refuse(`records a draw by ${e.entry}, which is recorded already`)
      }
      s.draws.set(e.entry, { entry: e.entry, member: e.member, currency: e.currency, committed: e.amount })
      return s
    }
    case 'repaid': {
      const key = `${e.member} ${e.repayment}`
      const r = s.repayments.get(key)
      if (!r) {
        refuse(`pays ${e.member}'s repayment ${e.repayment}, which no withdrawal drew up`)
      } else if (r.paid !== null) {
        refuse(`pays ${e.member}'s repayment ${e.repayment}, paid on ${r.paid} by ${r.entry}`)
      } else {
        s.repayments.set(key, { ...r, entry: e.entry, paid: e.date })
      }
      return s
    }
    case 'withdrawn': {
      if (s.withdrawals.has(e.member)) {
        refuse(`withdraws ${e.member}'s capital, withdrawn already`)
      }
      for (const w of s.withdrawals.values()) {
        if (w.entry === e.entry) {
          refuse(`withdraws ${e.member}'s capital by ${e.entry}, which withdrew ${w.member}'s`)
        }
      }
      if (e.cancelled) {
        const x = s.subscriptions.get(e.member)
        if (!x) {
          refuse(`cancels part of ${e.member}'s subscription, and they have none`)
        } else {
          s.subscriptions.set(e.member, { ...x, cancelled: e.cancelled })
        }
      }
      for (const r of e.repayments) {
        const key = `${e.member} ${r.n}`
        if (s.repayments.has(key)) {
          refuse(`draws up ${e.member}'s repayment ${r.n}, drawn up already`)
        }
        s.repayments.set(key, { member: e.member, n: r.n, due: r.due, currency: e.currency, amount: r.cents, entry: null, paid: null })
      }
      s.withdrawals.set(e.member, { member: e.member, entry: e.entry })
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
      gone(s.subscriptions, 'cancelled')
      gone(s.paid, 'committed')
      gone(s.draws, 'committed')
      return s
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it: each row as its table held it but its circle, a personal
// amount the commitment the founding keeps; null for any other entry.
export function carried(entry: Entry): Capital | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === `account_membership_transaction.${table}`)?.rows ?? []
  const state = empty()
  for (const r of rows('subscription')) {
    const member = String(r.member)
    state.subscriptions.set(member, {
      member,
      account: String(r.account),
      shares: Number(r.shares),
      entry: String(r.entry),
      currency: String(r.currency),
      amount: whole(r.amount, true),
      cancelled: committed(r.cancelled, entry.n, `what ${member}'s exit cancelled`),
    })
  }
  for (const r of rows('paid')) {
    const member = String(r.member)
    state.paid.set(`${r.entry} ${member}`, { entry: String(r.entry), member, currency: String(r.currency), via: r.via === 'pay' ? 'pay' : 'bank', committed: committed(r.amount, entry.n, `the amount ${member} paid in`) })
  }
  for (const r of rows('draw')) {
    const member = String(r.member)
    state.draws.set(String(r.entry), { entry: String(r.entry), member, currency: String(r.currency), committed: committed(r.amount, entry.n, `the amount ${member} drew`) })
  }
  for (const r of rows('repayment')) {
    state.repayments.set(`${r.member} ${r.n}`, {
      member: String(r.member),
      n: Number(r.n),
      due: String(r.due),
      currency: String(r.currency),
      amount: whole(r.amount),
      entry: text(r.entry),
      paid: text(r.paid),
    })
  }
  for (const r of rows('withdrawal')) {
    state.withdrawals.set(String(r.member), { member: String(r.member), entry: String(r.entry) })
  }
  return state
}

// The state a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the state before it, each
// currency the coop's base, `base`, where its entry names none. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>, base: string): Capital {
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

// A member's capital as their page shows it, this graft's data on the
// person: their account and draws, and their capital paid in and out.
export type Shown = Account & { called: Called }

// What a write of this graft's blocks on a member's page would leave what
// they show, as the page shows at once while the write is under way
// (immediate intent): Pay repayment, the entry its command would log for
// the repayment that comes next, the one its button names, by `actor` on
// `day`, read as `event` reads it and evolved on the repayments shown,
// the same evolve replay equality holds equal to the folds: that
// repayment repaid on the day, what is repaid and left moved by its
// amount, and the next still to repay the one that comes next. Its entry,
// which the server numbers as it posts, shows once it settles. The
// blocks' data names no member, so the repayments are evolved by a key
// of their own. Null where none is left to repay, and for a payment in
// and a draw, each a row keyed by the entry the server numbers, its
// amount personal, which show once they settle. Whether the repayment is
// due yet is its guard's, which still decides.
export function intended(action: string, s: Shown, by: { actor: string; day: string }): Shown | null {
  const c = s.called
  if (action !== 'repay' || c.next === null) {
    return null
  }
  const shown = empty()
  for (const r of c.repayments) {
    shown.repayments.set(` ${r.n}`, { member: '', n: r.n, due: r.due, currency: '', amount: r.amount, entry: r.entry, paid: r.paid })
  }
  let made: RepaymentDue | undefined
  try {
    const e = event({ n: 0, op: 'account:capital:repay', actor: by.actor, date: by.day, payload: { member: '', n: c.next, entry: '', posting: {} }, v: versions }, '')!
    made = evolve(shown, e).repayments.get(` ${c.next}`)
  } catch {
    return null
  }
  const next = made
  if (!next?.paid) {
    return null
  }
  const repayments = c.repayments.map((r) => (r.n === next.n ? { ...r, paid: next.paid } : r))
  const after = repayments.filter((r) => r.paid === null).map((r) => r.n)
  const called = { ...c, repaid: c.repaid + next.amount, left: c.left - next.amount, next: after.length ? Math.min(...after) : null, repayments }
  return { ...s, called }
}
