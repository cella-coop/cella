import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'
import type { Kind, Period } from './account.ts'

// The account feat's state evolved from its domain events
// (architecture/record-changes.md, "Domain events over time"): the chart, its accounts
// opened by a graft's write as `account.fold_opening` and
// `account.fold_holding` open them and frozen by a freeze, a capital
// account's label as the commitment the log keeps; the periods, opened
// and closed on the entry's day; and the capital terms each adoption
// copied, by the id, rule and day its entry names. The values a term
// copies from its rule (the day it applies from, its currency, share,
// minimum, instalments, delay, repayments and interest) are read from
// core policy's register, which no account entry names and no evolve
// rebuilds, so its evolve leaves them out; and each record's body,
// which a body's save folds apart, and its circle, the assembly's. The
// folds stay the authority: its test holds a log folded by them and
// replayed by this evolve equal, row for row, as every e2e scenario
// folded holds its log (`_e2e/fold.ts`).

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

// A capital account's label as the log committed to it, by the entry
// that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// An account of the chart as evolve makes it: as `account.account` holds
// it, but its body and its circle; a capital account's label, which
// names its holder, as its commitment, `label` null.
export interface Charted {
  code: string
  label: string | null
  committed: Committed | null
  kind: Kind
  parent: string | null
  holder: string | null
  frozen: boolean
  cash: boolean
}

// A month of the books as evolve makes it: as `account.period` holds it,
// but its body and its circle.
export interface Kept {
  month: string
  closed: string | null
}

// Terms as evolve makes them: their id, the rule they copy and the day
// they were adopted, as `account.terms` holds them; the values they copy
// from the rule left out.
export interface Copied {
  id: string
  policy: string
  adopted: string
}

// The state a log evolves to: the chart by code, the periods by month
// and the terms by id.
export interface Evolved {
  accounts: Map<string, Charted>
  periods: Map<string, Kept>
  terms: Map<string, Copied>
}

// Account's domain events: a period opened, or closed on the entry's
// day; terms adopted; accounts frozen; and the accounts a graft's write
// opens through this feat's folds, an account of the chart (`opened`,
// as `account.fold_opening`) and a holder's capital account (`held`, as
// `account.fold_holding`), which `replay` is handed by its caller. An
// erasure of a holder's `books` data takes their labels' commitments,
// as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'opened'; n: number; code: string; label: string }
  | { type: 'held'; n: number; code: string; parent: string; holder: string; label: unknown }
  | { type: 'begun'; n: number; month: string }
  | { type: 'closed'; n: number; month: string; date: string }
  | { type: 'adopted'; n: number; policy: string; terms: string | null; adopted: string }
  | { type: 'frozen'; n: number; accounts: string[] }
  | { type: 'erased'; n: number; holder: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { opened: 1, held: 1, begun: 1, closed: 1, adopted: 1, frozen: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`account: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

const committed = (value: unknown, n: number, code: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as { $commit?: unknown }).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`account: entry ${n} keeps the label of ${code} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The kind a code's class makes an account, as `account.kind_of` reads
// it, or null for a code of no class of the books.
export function kindOf(code: string): Kind | null {
  if (/^1[0-4]/.test(code)) return 'equity'
  if (/^1/.test(code)) return 'liability'
  if (/^[235]/.test(code)) return 'asset'
  if (/^(409|41|4456|4562)/.test(code)) return 'asset'
  if (/^4/.test(code)) return 'liability'
  if (/^6/.test(code)) return 'expense'
  if (/^7/.test(code)) return 'income'
  return null
}

// The event of an account opened in the chart, as a graft's fold calls
// `account.fold_opening(code, label)`.
export const opened = (n: number, code: string, label: string): Event => ({ type: 'opened', n, code, label })

// The event of a holder's capital account opened, as a graft's fold
// calls `account.fold_holding(n, code, parent, holder, label)`.
export const held = (n: number, code: string, parent: string, holder: string, label: unknown): Event => ({ type: 'held', n, code, parent, holder, label })

// The domain event an entry of the log is, or null for one that changes
// none of account's rows here: a body's save, a write a graft folds, or
// another feat's.
export function event(entry: Entry): Event | null {
  const p = entry.payload
  switch (entry.op) {
    case 'account:period:open':
      return { type: 'begun', n: entry.n, month: String(p.month) }
    case 'account:period:close':
      return { type: 'closed', n: entry.n, month: String(p.month), date: entry.date }
    case 'account:terms:adopt':
      return { type: 'adopted', n: entry.n, policy: String(p.policy), terms: text(p.terms) || null, adopted: String(p.adopted) }
    case 'account:account:freeze':
    case 'account:own:freeze':
      return { type: 'frozen', n: entry.n, accounts: Array.isArray(p.accounts) ? p.accounts.map(String) : [] }
    default:
      return null
  }
}

// An empty state, before the founding.
export const empty = (): Evolved => ({ accounts: new Map(), periods: new Map(), terms: new Map() })

// The state after an event, from the one before it: an account opened
// under the longest code the chart holds that begins its own, of its
// code's class, where the chart lacks it and its code has a class; a
// capital account under the parent its entry names, of its kind, which
// the chart must hold; a period opened where none is, or closed on the
// entry's day; terms copied once from their rule, under the id its
// fold makes of it; accounts frozen; an erasure taking a holder's
// commitments. It refuses what the folds and triggers refuse, and an
// event on a period or account not there, which the folds pass over.
export function evolve(s: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'opened': {
      const kind = kindOf(e.code)
      if (kind === null || s.accounts.has(e.code)) {
        return s
      }
      const parent = [...s.accounts.keys()].filter((c) => c !== e.code && e.code.startsWith(c)).sort((a, b) => b.length - a.length)[0] ?? null
      const accounts = new Map(s.accounts)
      accounts.set(e.code, { code: e.code, label: e.label, committed: null, kind, parent, holder: null, frozen: false, cash: false })
      return { ...s, accounts }
    }
    case 'held': {
      const parent = s.accounts.get(e.parent)
      if (!parent) {
        throw new Error(`account: entry ${e.n} opens ${e.code} under ${e.parent}, which the chart does not hold`)
      }
      if (s.accounts.has(e.code)) {
        throw new Error(`account: entry ${e.n} opens ${e.code}, which the chart holds already`)
      }
      const label = committed(e.label, e.n, e.code)
      if (!label) {
        throw new Error(`account: entry ${e.n} opens ${e.code} with no label`)
      }
      const accounts = new Map(s.accounts)
      accounts.set(e.code, { code: e.code, label: null, committed: label, kind: parent.kind, parent: parent.code, holder: e.holder, frozen: false, cash: false })
      return { ...s, accounts }
    }
    case 'begun': {
      if (!/^[0-9]{4}-(0[1-9]|1[0-2])$/.test(e.month)) {
        throw new Error(`account: entry ${e.n} opens ${e.month}, which is no month`)
      }
      if (s.periods.has(e.month)) {
        return s
      }
      const periods = new Map(s.periods)
      periods.set(e.month, { month: e.month, closed: null })
      return { ...s, periods }
    }
    case 'closed': {
      const p = s.periods.get(e.month)
      if (!p) {
        throw new Error(`account: entry ${e.n} closes ${e.month}, which the periods do not hold`)
      }
      if (p.closed !== null) {
        throw new Error(`account: entry ${e.n} closes ${e.month}, closed on ${p.closed}`)
      }
      const periods = new Map(s.periods)
      periods.set(e.month, { ...p, closed: e.date })
      return { ...s, periods }
    }
    case 'adopted': {
      if (e.terms === null) {
        return s
      }
      if (e.terms !== e.policy.replaceAll('/', '-')) {
        throw new Error(`account: entry ${e.n} adopts ${e.terms} from ${e.policy}, but its rule makes ${e.policy.replaceAll('/', '-')}`)
      }
      if ([...s.terms.values()].some((t) => t.policy === e.policy) || s.terms.has(e.terms)) {
        throw new Error(`account: entry ${e.n} adopts ${e.policy}, which are copied into terms already`)
      }
      const terms = new Map(s.terms)
      terms.set(e.terms, { id: e.terms, policy: e.policy, adopted: e.adopted })
      return { ...s, terms }
    }
    case 'frozen': {
      const accounts = new Map(s.accounts)
      for (const code of e.accounts) {
        const a = accounts.get(code)
        if (!a) {
          throw new Error(`account: entry ${e.n} freezes ${code}, which the chart does not hold`)
        }
        accounts.set(code, { ...a, frozen: true })
      }
      return { ...s, accounts }
    }
    case 'erased': {
      const accounts = new Map(s.accounts)
      for (const a of accounts.values()) {
        if (a.holder === e.holder && a.committed) {
          accounts.set(a.code, { ...a, committed: { ...a.committed, commitment: null } })
        }
      }
      return { ...s, accounts }
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it: each account, period and terms as their tables held them but
// their bodies and circles, a capital account's label the commitment the
// founding keeps; null for any other entry.
export function carried(entry: Entry): Evolved | null {
  if (entry.n !== 1) {
    return null
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables
  if (!tables) {
    return null
  }
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  const state = empty()
  for (const r of rows('account.account')) {
    const code = String(r.code)
    const holder = text(r.holder)
    state.accounts.set(code, {
      code,
      label: holder === null ? text(r.label) : null,
      committed: holder === null ? null : committed(r.label, entry.n, code),
      kind: String(r.kind) as Kind,
      parent: text(r.parent),
      holder,
      frozen: r.frozen === true,
      cash: r.cash === true,
    })
  }
  for (const r of rows('account.period')) {
    state.periods.set(String(r.month), { month: String(r.month), closed: text(r.closed) })
  }
  for (const r of rows('account.terms')) {
    state.terms.set(String(r.id), { id: String(r.id), policy: String(r.policy), adopted: String(r.adopted) })
  }
  return state
}

// The holders whose `books` data entry `entry` erased, each `$erasure`
// its payload keeps naming one as its subject, as `cella.fold_erasures`
// reads them.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('books')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The state a log's settled entries make, in order: from the rows its
// founding carried, the accounts a graft's write opens through this
// feat's folds, as `grafted` reads them from its entry, each upcast from
// the version its entry was written at, then the entry's own event,
// upcast the same way. An entry's erasures follow its events, as its
// folds are followed by them.
export function replay(entries: Iterable<Entry>, grafted?: (entry: Entry) => Event[]): Evolved {
  let state = empty()
  for (const entry of entries) {
    state = carried(entry) ?? state
    for (const was of grafted?.(entry) ?? []) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    const was = event(entry)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    for (const holder of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, holder })
    }
  }
  return state
}

// What a write of a period's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the period shown by `evolve`, the same evolve replay
// equality holds equal to the folds: a close sets its closed day to the
// day. The entries and balances its panels sum are no evolve's of this
// feat, so they stay as read until the write's answer reads the period
// again. Null for a write that makes no such event of a period it holds,
// and for a close of a period closed, which evolve refuses, whose
// refusal the write's answer brings. The server's guard still decides
// whether the write may be made: the month ended, every month before it
// closed and its closer holding close-period.
const predicted = new Set(['close'])

export function intended(action: string, p: Period, by: { actor: string; day: string }): Period | null {
  if (!predicted.has(action) || p.closed !== null) {
    return null
  }
  const e = event({ n: 0, op: `account:period:${action}`, actor: by.actor, date: by.day, payload: { month: p.month }, v: versions })
  if (!e) {
    return null
  }
  const next = evolve({ ...empty(), periods: new Map([[p.month, { month: p.month, closed: p.closed }]]) }, e).periods.get(p.month)
  return next ? { ...p, closed: next.closed } : null
}
