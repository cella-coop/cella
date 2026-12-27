import type { Upcasters, Versions } from '@cella/org-models'
import { hundredths, whole } from '@cella/org-db'
import { upcast } from '@cella/org-models'

// The returns feat's state evolved from its domain events
// (architecture/record-changes.md, "Domain events over time"): the terms each adoption
// copied, by the id, rule and day its entry names; each year's
// distribution drafted from the surplus and percents its entry keeps,
// drafted again while it is not approved, approved and distributed on
// the entry's day; its shares, each split from the surplus to the minor
// unit as `cella.allocate` splits it; and the workers' parts its
// approval keeps, each quantity and amount as its commitment. The values
// terms copy from their rule (the year they govern from, the weights of
// pay, hours and equal parts, the part employed in capital and the rate
// of interest) are read from core policy's register, which no returns
// entry names and no evolve rebuilds, so its evolve leaves them out, and
// with them a distribution's basis, which the terms governing its year
// make; and each record's body, which a body's save folds apart, and its
// circle, the assembly's. The folds stay the authority: its test holds a
// log folded by them and replayed by this evolve equal, row for row, as
// every e2e scenario folded holds its log (`_e2e/fold.ts`).

import type { Detail } from './distribution.ts'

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

// A part's quantity or amount as the log committed to it, by the entry
// that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// Terms as evolve makes them: their id, the rule they copy and the day
// they were adopted, as `returns.terms` holds them; the values they copy
// from the rule left out.
export interface Copied {
  id: string
  policy: string
  adopted: string
}

// A year's distribution as evolve makes it: as `returns.distribution`
// holds it, but its basis, its body and its circle; its surplus in its
// currency's minor units.
export interface Yearly {
  id: string
  year: number
  currency: string
  surplus: number
  approved: string | null
  distributed: string | null
}

// A share of a distribution's surplus: its percent in hundredths, its
// amount in minor units.
export interface Split {
  distribution: string
  kind: string
  hundredths: number
  amount: number
}

// A worker's part of a distribution's work share, by basis, as
// `returns.part` holds it, but its circle: its quantity and amount, which
// the fold leaves null, as their commitments.
export interface Made {
  distribution: string
  worker: string
  basis: string
  paid_in: string | null
  quantity: Committed | null
  amount: Committed | null
}

// The state a log evolves to: the terms by id, the distributions by id,
// the shares by distribution and kind, the parts by distribution, worker
// and basis.
export interface Evolved {
  terms: Map<string, Copied>
  distributions: Map<string, Yearly>
  shares: Map<string, Split>
  parts: Map<string, Made>
}

// A part as its approval's entry keeps it.
export interface Kept {
  worker: string
  basis: string
  paid_in: string | null
  quantity: unknown
  amount: unknown
}

// Returns' domain events: terms adopted; a year's split drafted, at the
// percents in hundredths its entry keeps, work, legal, development and
// interest in that order; a split approved with its parts; a split
// distributed. An erasure of a worker's `payroll` data takes their
// parts' commitments, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | { type: 'adopted'; n: number; policy: string; terms: string | null; adopted: string }
  | { type: 'drafted'; n: number; distribution: string; year: number; currency: string; surplus: number; percents: number[] }
  | { type: 'approved'; n: number; distribution: string; date: string; parts: Kept[] }
  | { type: 'distributed'; n: number; distribution: string; date: string }
  | { type: 'erased'; n: number; worker: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { adopted: 1, drafted: 1, approved: 1, distributed: 1, erased: 1 } as const satisfies Versions<Event>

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
    throw new Error(`returns: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// The kinds of share, in the order a draft's percents name them.
const kinds = ['work', 'legal', 'development', 'interest'] as const

const bases = ['salary', 'hours', 'equal']

const text = (v: unknown) => (v === null || v === undefined ? null : String(v))

const counted = (v: unknown, n: number, what: string): number => {
  try {
    return whole(v)
  } catch {
    throw new Error(`returns: entry ${n} names its ${what} as ${JSON.stringify(v)}, not as a whole number`)
  }
}

const committed = (value: unknown, n: number, what: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as { $commit?: unknown }).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`returns: entry ${n} keeps the ${what} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// A share's key, and a part's.
export const shareKey = (distribution: string, kind: string) => `${distribution}:${kind}`
export const partKey = (distribution: string, worker: string, basis: string) => `${distribution}:${worker}:${basis}`

// `total` minor units split in proportion to `weights`, as
// `cella.allocate` splits them: each part its floor, the units left over
// one each to the largest remainders, ties to the earlier part.
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((s, w) => s + BigInt(w), 0n)
  if (weights.some((w) => w < 0) || sum === 0n) {
    throw new Error(`returns: ${total} cannot be split by ${JSON.stringify(weights)}`)
  }
  const t = BigInt(total)
  const parts = weights.map((w) => (t * BigInt(w)) / sum)
  const rems = weights.map((w, i) => ({ r: (t * BigInt(w)) % sum, i }))
  const left = t - parts.reduce((s, p) => s + p, 0n)
  if (left < 0n) {
    throw new Error(`returns: ${total} cannot be split by ${JSON.stringify(weights)}`)
  }
  rems.sort((a, b) => (a.r === b.r ? a.i - b.i : a.r > b.r ? -1 : 1))
  for (const { i } of rems.slice(0, Number(left))) {
    parts[i] += 1n
  }
  return parts.map(Number)
}

// The domain event an entry of the log is, or null for one that changes
// none of returns' rows here: a body's save, a part employed, which its
// graft folds, or another feat's. A draft is in the currency its entry
// names, `base` where it names none.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  switch (entry.op) {
    case 'returns:terms:adopt':
      return { type: 'adopted', n: entry.n, policy: String(p.policy), terms: text(p.terms) || null, adopted: String(p.adopted) }
    case 'returns:distribution:draft':
      return {
        type: 'drafted',
        n: entry.n,
        distribution: String(p.distribution),
        year: counted(p.year, entry.n, 'year'),
        currency: typeof p.currency === 'string' ? p.currency : base,
        surplus: counted(p.surplus, entry.n, 'surplus'),
        percents: kinds.map((k) => counted(p[k], entry.n, k)),
      }
    case 'returns:distribution:approve':
      return {
        type: 'approved',
        n: entry.n,
        distribution: String(p.distribution),
        date: entry.date,
        parts: ((p.parts as Record<string, unknown>[] | undefined) ?? []).map((x) => ({
          worker: String(x.worker),
          basis: String(x.basis),
          paid_in: text(x.paid_in),
          quantity: x.quantity,
          amount: x.amount,
        })),
      }
    case 'returns:distribution:distribute':
      return { type: 'distributed', n: entry.n, distribution: String(p.distribution), date: entry.date }
    default:
      return null
  }
}

// An empty state, before the founding.
export const empty = (): Evolved => ({ terms: new Map(), distributions: new Map(), shares: new Map(), parts: new Map() })

// The state after an event, from the one before it: terms copied once
// from their rule, under the id its fold makes of it; a year's split
// drafted, or drafted again under the id and in the currency it was
// first drafted with, its shares replaced by those of a percent above
// nothing; a split approved on the entry's day with the parts its entry
// keeps; a split distributed on the entry's day; an erasure taking a
// worker's commitments. It refuses what the folds and triggers refuse,
// and an event on a distribution not there, which the folds pass over.
export function evolve(s: Evolved, e: Event): Evolved {
  switch (e.type) {
    case 'adopted': {
      if (e.terms === null) {
        return s
      }
      if (e.terms !== e.policy.replaceAll('/', '-')) {
        throw new Error(`returns: entry ${e.n} adopts ${e.terms} from ${e.policy}, but its rule makes ${e.policy.replaceAll('/', '-')}`)
      }
      if ([...s.terms.values()].some((t) => t.policy === e.policy) || s.terms.has(e.terms)) {
        throw new Error(`returns: entry ${e.n} adopts ${e.policy}, which are copied into terms already`)
      }
      const terms = new Map(s.terms)
      terms.set(e.terms, { id: e.terms, policy: e.policy, adopted: e.adopted })
      return { ...s, terms }
    }
    case 'drafted': {
      const held = [...s.distributions.values()].find((d) => d.year === e.year)
      if (held && held.id !== e.distribution) {
        throw new Error(`returns: entry ${e.n} drafts ${e.year} as ${e.distribution}, which ${held.id} holds`)
      }
      if (held?.approved) {
        throw new Error(`returns: entry ${e.n} drafts ${e.year} again, approved on ${held.approved}`)
      }
      const distributions = new Map(s.distributions)
      distributions.set(e.distribution, held ? { ...held, surplus: e.surplus } : {
        id: e.distribution, year: e.year, currency: e.currency, surplus: e.surplus, approved: null, distributed: null,
      })
      const shares = new Map([...s.shares].filter(([, x]) => x.distribution !== e.distribution))
      if (e.percents.some((h) => h > 0)) {
        const amounts = allocate(e.surplus, e.percents)
        kinds.forEach((kind, i) => {
          if (e.percents[i] > 0) {
            shares.set(shareKey(e.distribution, kind), { distribution: e.distribution, kind, hundredths: e.percents[i], amount: amounts[i] })
          }
        })
      }
      return { ...s, distributions, shares }
    }
    case 'approved': {
      const d = s.distributions.get(e.distribution)
      if (!d) {
        throw new Error(`returns: entry ${e.n} approves ${e.distribution}, which the distributions do not hold`)
      }
      if (d.distributed) {
        throw new Error(`returns: entry ${e.n} approves ${e.distribution}, distributed on ${d.distributed}`)
      }
      if (d.approved && d.approved !== e.date) {
        throw new Error(`returns: entry ${e.n} approves ${e.distribution}, approved on ${d.approved}`)
      }
      const parts = new Map(s.parts)
      for (const x of e.parts) {
        const key = partKey(e.distribution, x.worker, x.basis)
        if (parts.has(key)) {
          throw new Error(`returns: entry ${e.n} makes the ${x.basis} part of ${x.worker} in ${e.distribution}, which is made already`)
        }
        if (!bases.includes(x.basis) || (x.basis === 'salary') !== (x.paid_in !== null)) {
          throw new Error(`returns: entry ${e.n} makes a part of ${x.worker} by ${x.basis}, paid in ${x.paid_in ?? 'nothing'}`)
        }
        parts.set(key, {
          distribution: e.distribution,
          worker: x.worker,
          basis: x.basis,
          paid_in: x.paid_in,
          quantity: committed(x.quantity, e.n, `quantity of ${x.worker}`),
          amount: committed(x.amount, e.n, `amount of ${x.worker}`),
        })
      }
      const distributions = new Map(s.distributions)
      distributions.set(e.distribution, { ...d, approved: e.date })
      return { ...s, distributions, parts }
    }
    case 'distributed': {
      const d = s.distributions.get(e.distribution)
      if (!d) {
        throw new Error(`returns: entry ${e.n} distributes ${e.distribution}, which the distributions do not hold`)
      }
      if (d.distributed) {
        throw new Error(`returns: entry ${e.n} distributes ${e.distribution}, distributed on ${d.distributed}`)
      }
      if (!d.approved || e.date < d.approved) {
        throw new Error(`returns: entry ${e.n} distributes ${e.distribution}, not approved by ${e.date}`)
      }
      const distributions = new Map(s.distributions)
      distributions.set(e.distribution, { ...d, distributed: e.date })
      return { ...s, distributions }
    }
    case 'erased': {
      const parts = new Map(s.parts)
      const take = (c: Committed | null) => (c ? { ...c, commitment: null } : null)
      for (const [k, p] of parts) {
        if (p.worker === e.worker) {
          parts.set(k, { ...p, quantity: take(p.quantity), amount: take(p.amount) })
        }
      }
      return { ...s, parts }
    }
  }
}

// The state the log's founding, its first entry, carries, as evolve
// holds it: the terms, distributions, shares and parts as their tables
// held them but their bodies and circles, the values terms copy and a
// distribution's basis, a part's quantity and amount the commitments the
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
  for (const r of rows('returns.terms')) {
    state.terms.set(String(r.id), { id: String(r.id), policy: String(r.policy), adopted: String(r.adopted) })
  }
  for (const r of rows('returns.distribution')) {
    state.distributions.set(String(r.id), {
      id: String(r.id),
      year: counted(r.year, entry.n, 'year'),
      currency: String(r.currency),
      surplus: counted(r.surplus, entry.n, 'surplus'),
      approved: text(r.approved),
      distributed: text(r.distributed),
    })
  }
  for (const r of rows('returns.share')) {
    const distribution = String(r.distribution)
    const kind = String(r.kind)
    state.shares.set(shareKey(distribution, kind), {
      distribution, kind, hundredths: hundredths(String(r.percent)), amount: counted(r.amount, entry.n, 'amount'),
    })
  }
  for (const r of rows('returns.part')) {
    const distribution = String(r.distribution)
    const worker = String(r.worker)
    const basis = String(r.basis)
    state.parts.set(partKey(distribution, worker, basis), {
      distribution, worker, basis, paid_in: text(r.paid_in),
      quantity: committed(r.quantity, entry.n, `quantity of ${worker}`),
      amount: committed(r.amount, entry.n, `amount of ${worker}`),
    })
  }
  return state
}

// The workers whose `payroll` data entry `entry` erased, each `$erasure`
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
        if (k === '$erasure' && e.subject && e.erased?.includes('payroll')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The state a log's settled entries make, in order, from the rows its
// founding carried; each event upcast from the version its entry was
// written at to the latest and evolved on the state before it. An
// entry's erasures follow its event, as its folds are followed by them.
export function replay(entries: Iterable<Entry>, base: string): Evolved {
  let state = empty()
  for (const entry of entries) {
    state = carried(entry) ?? state
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state = evolve(state, e)
    }
    for (const worker of erased(entry)) {
      state = evolve(state, { type: 'erased', n: entry.n, worker })
    }
  }
  return state
}

// What a write of a distribution's page would leave it, as the page shows
// at once while the write is under way (immediate intent): the entry its
// command would log for the distribution, by `actor` on `day`, read as
// `event` reads it and applied to the split shown by `evolve`, the same
// evolve replay equality holds equal to the folds: Approve, the split
// approved that day; Distribute, distributed that day; its stage reads
// them as the page does. Its figures, shares and basis stay the page's,
// and the parts an approval makes, which its entry carries and the page
// does not show, are left out. Null for a write that makes no event of
// the split, a draft, a body's save or a terms' adoption, which no page
// of this feat posts, and for a write evolve refuses from the split
// shown, an approval of one distributed or approved on another day or a
// distribution of one not approved or distributed already, whose refusal
// the write's answer brings. The server's guard still decides whether
// the write may be made.
export function intended<T extends Detail>(action: string, s: T, by: { actor: string; day: string }): T | null {
  if (action !== 'approve' && action !== 'distribute') {
    return null
  }
  const shown = empty()
  shown.distributions.set(s.id, { id: s.id, year: s.year, currency: s.currency, surplus: s.surplus, approved: s.approved, distributed: s.distributed })
  let next: Yearly | undefined
  try {
    const e = event({ n: 0, op: `returns:distribution:${action}`, actor: by.actor, date: by.day, payload: { distribution: s.id }, v: versions }, s.currency)!
    next = evolve(shown, e).distributions.get(s.id)
  } catch {
    return null
  }
  if (!next) {
    return null
  }
  return { ...s, approved: next.approved, distributed: next.distributed }
}
