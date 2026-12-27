import type { Upcasters, Versions } from '@cella/org-models'
import { upcast } from '@cella/org-models'

// Core's policy register evolved from its domain events (architecture/getting-there.md,
// "Replay equality"): a policy registered, as an adopting motion's entry
// carries it for policy, with its wordings and the values its legal
// wording marks, a replacement ending the policy it replaces the day it
// applies; and a policy ended, as an ending motion's entry ends it. Its
// one command is its part of a founding, whose first policies its entry
// carries under `policies` (`founded`); every other write of the register
// is a passed motion's, and what an entry carries for it the caller hands
// evolve (`Carries`), read by policy's own keys, since a feat names no
// other feat's op. The folds
// stay the authority: its slice test holds the register `policy.adopt`
// and `policy.end` leave and the one this evolve replays equal, row for
// row, as every e2e scenario folded holds its log (`_e2e/fold.ts`).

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

// A policy as `policy.policy` holds it, its hash in hex.
export interface PolicyRow {
  id: string
  circle: string
  kind: string
  motion: string
  n: number
  hash: string
  adopted: string
  applies: string
  ends: string | null
  replaces: string | null
  ended_by: string | null
  protected: string | null
  takes: string | null
}

// Its wordings as `policy.wording` holds them, a friendly one trimmed and
// an empty one none.
export interface WordingRow {
  policy: string
  legal: string
  friendly: string | null
}

// A value its legal wording marks, as `policy.value` holds it, its typed
// value as the JSON Postgres prints.
export interface ValueRow {
  policy: string
  n: number
  name: string
  type: string
  literal: string
  value: string
  currency: string | null
  stricter: string | null
}

// The register: its policies and wordings by the policy's id, its values
// by the policy's id and the value's name (`valued`).
export interface Evolved {
  policies: Map<string, PolicyRow>
  wordings: Map<string, WordingRow>
  values: Map<string, ValueRow>
}

// The key of a value in `Evolved.values`.
export const valued = (v: { policy: string; name: string }): string => `${v.policy} ${v.name}`

// The register's domain events: a policy registered, with its wordings and
// values, its adopted day the entry's; and a policy ended on a day by an
// action, `m-2026-020/1`.
export type Event =
  | { type: 'registered'; n: number; policy: PolicyRow; wording: WordingRow; values: ValueRow[] }
  | { type: 'ended'; n: number; policy: string; ends: string; by: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { registered: 1, ended: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each; none while every event is at v1.
export const upcasters: Upcasters<Event> = Object.freeze({})

// What another slice's write carries for the register, read by policy's
// own keys, or null for an entry that changes none: an adoption, the
// policy its entry names, `policy`, with its terms, `circle`, `kind`,
// `legal`, `friendly`, `motion`, `n`, `applies`, `until`, `replaces`,
// `protected`, `takes` and `hash`; or an end, `policy`, `motion`, `n` and
// `ends`. The shell names the op, since a feat names no other feat's.
export type Carries = (entry: Entry) => { adopts?: Record<string, unknown> | null; ends?: Record<string, unknown> | null } | null

// A currency's exponent, as `cella.currency` holds it, or null for a code
// it does not hold: what an amount's value is read by.
export type Exponent = (currency: string) => number | null

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`policy: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// A value as its text, or none for null, undefined or an empty string, as
// the fold's `nullif(…, '')` reads it.
const text = (v: unknown): string | null => (v === null || v === undefined || v === '' ? null : String(v))

// A value the register writes to a column that takes no null.
const named = (v: unknown, n: number, what: string): string => {
  const t = text(v)
  if (t === null) {
    throw new Error(`policy: entry ${n} names no ${what}`)
  }
  return t
}

// Spaces trimmed from both ends, as Postgres's `btrim` trims them.
const btrim = (s: string): string => s.replace(/^ +| +$/g, '')

// A decimal as Postgres's numeric prints it: no leading zero but one
// before the point, its decimals as written, and no sign on nothing.
const numeric = (s: string): string => {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s)
  if (!m) {
    throw new Error(`policy: ${s} is no decimal`)
  }
  const whole = m[2].replace(/^0+(?=\d)/, '')
  const zero = /^0+$/.test(whole) && !/[1-9]/.test(m[3] ?? '')
  return `${zero ? '' : m[1]}${whole}${m[3] === undefined ? '' : `.${m[3]}`}`
}

const months = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

// A day as YYYY-MM-DD, refused where it is none, as Postgres refuses it.
const day = (y: number, m: number, d: number, literal: string): string => {
  const at = new Date(Date.UTC(y, m - 1, d))
  if (at.getUTCFullYear() !== y || at.getUTCMonth() !== m - 1 || at.getUTCDate() !== d) {
    throw new Error(`policy: ${literal} is no day`)
  }
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// An amount in its currency's minor units, read by string as
// `cella.parse` reads it: refused past its currency's exponent.
const minor = (figure: string, exponent: number, literal: string): string => {
  const [whole, decimals = ''] = figure.split('.')
  if (decimals.length > exponent) {
    throw new Error(`policy: ${literal} has ${decimals.length} decimals, more than its currency's ${exponent}`)
  }
  return String(BigInt(whole + decimals.padEnd(exponent, '0')))
}

// The values a legal wording marks, in the order they read, each typed as
// `policy.marks` and `policy.typed` type it: an amount in the minor units
// of its currency, by `exponent`, `€` the euro's sign; a share or a number
// as its decimal; a day as YYYY-MM-DD; a value named `role` or `power`, or
// ending so, by its id; the coop's SIREN and capital, and anything else,
// text; an amount in a currency `exponent` holds none of, text.
export function marked(policy: string, legal: string, exponent: Exponent): ValueRow[] {
  const out: ValueRow[] = []
  for (const m of legal.matchAll(/\{\s*([a-z][a-z0-9_]*)\s*:([^{}|]*)(\|([^{}]*))?\}/g)) {
    const name = m[1]
    const literal = btrim(m[2])
    const said = m[4] === undefined ? null : btrim(m[4])
    const way = said === null ? null : said.replace(/\s+/g, ' ').toLowerCase()
    const stricter = way === 'more is stricter' ? 'more' : way === 'less is stricter' ? 'less' : null
    const bare = literal.replace(/[   ]/g, '')
    const figure = /^([0-9]+(?:[.,][0-9]+)?)(?:€|[A-Z]{3})$/.exec(bare)?.[1] ?? null
    const code = bare.endsWith('€') ? 'EUR' : (/([A-Z]{3})$/.exec(bare)?.[1] ?? null)
    const spelled = /^[0-9]{1,2} (january|february|march|april|may|june|july|august|september|october|november|december) [0-9]{4}$/i.exec(literal)
    let type: string
    let value: string
    let currency: string | null = null
    if (/(^|_)role$/.test(name)) {
      type = 'role'
      value = JSON.stringify(literal)
    } else if (/(^|_)power$/.test(name)) {
      type = 'power'
      value = JSON.stringify(literal)
    } else if (name === 'particulars_siren' || name === 'particulars_capital') {
      type = 'text'
      value = JSON.stringify(literal)
    } else if (figure !== null) {
      const e = code === null ? null : exponent(code)
      if (e === null) {
        type = 'text'
        value = JSON.stringify(literal)
      } else {
        type = 'amount'
        value = minor(figure.replace(',', '.'), e, literal)
        currency = code
      }
    } else if (/^[0-9]+([.,][0-9]+)?%$/.test(bare)) {
      type = 'share'
      value = numeric(bare.replace(/%+$/, '').replace(',', '.'))
    } else if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(literal)) {
      type = 'day'
      const [y, mo, d] = literal.split('-').map(Number)
      value = JSON.stringify(day(y, mo, d, literal))
    } else if (spelled) {
      type = 'day'
      const [d, mo, y] = literal.split(' ')
      value = JSON.stringify(day(Number(y), months.indexOf(mo.toLowerCase()) + 1, Number(d), literal))
    } else if (/^-?[0-9]+([.,][0-9]+)?$/.test(bare)) {
      type = 'number'
      value = numeric(bare.replace(',', '.'))
    } else {
      type = 'text'
      value = JSON.stringify(literal)
    }
    out.push({ policy, n: out.length + 1, name, type, literal, value, currency, stricter })
  }
  return out
}

// A policy an entry adopts, `a`, its terms by policy's own keys, as the
// register keeps it from the entry's day, with its wordings and the
// values its legal wording marks.
function registered(entry: Entry, a: Record<string, unknown>, exponent: Exponent): Event {
  const id = named(a.policy, entry.n, 'policy')
  const friendly = text(a.friendly) === null ? null : btrim(String(a.friendly)) || null
  const legal = named(a.legal, entry.n, 'legal wording')
  return {
    type: 'registered',
    n: entry.n,
    policy: {
      id,
      circle: named(a.circle, entry.n, 'circle'),
      kind: named(a.kind, entry.n, 'kind'),
      motion: named(a.motion, entry.n, 'motion'),
      n: Number(a.n),
      hash: named(a.hash, entry.n, 'hash'),
      adopted: entry.date,
      applies: named(a.applies, entry.n, 'day it applies'),
      ends: text(a.until),
      replaces: text(a.replaces),
      ended_by: null,
      protected: text(a.protected),
      takes: text(a.takes),
    },
    wording: { policy: id, legal, friendly },
    values: marked(id, legal, exponent),
  }
}

// The policies a founding adopted, under `policies` by policy's own keys,
// as `policy.fold_founded` adopts them: each registered from the entry's
// day, in the order the entry carries them. The founding's own entry
// carries them as policy's part of it, so its shell reads them by this.
export function founded(entry: Entry, exponent: Exponent = () => null): Event[] {
  const policies = (Array.isArray(entry.payload.policies) ? entry.payload.policies : []) as Record<string, unknown>[]
  return policies.map((a) => registered(entry, a, exponent))
}

// The domain event an entry of the log is, or null for one that changes
// no policy: an adoption or an end that adopted or ended none, or another
// feat's. What the entry carries for the register `carries` reads.
export function event(entry: Entry, carries: Carries = () => null, exponent: Exponent = () => null): Event | null {
  const c = carries(entry)
  const a = c?.adopts
  if (a && text(a.policy) !== null) {
    return registered(entry, a, exponent)
  }
  const e = c?.ends
  if (e && text(e.policy) !== null) {
    return {
      type: 'ended',
      n: entry.n,
      policy: named(e.policy, entry.n, 'policy'),
      ends: named(e.ends, entry.n, 'day it ends'),
      by: `${named(e.motion, entry.n, 'motion')}/${Number(e.n)}`,
    }
  }
  return null
}

// Whether a policy is in force on a day: applying from it or before, and
// not ended by it, as `policy.in_force` reads it.
const inForce = (p: PolicyRow, on: string): boolean => p.applies <= on && (p.ends === null || p.ends > on)

// The state after an event, from the one before it, as `policy.adopt` and
// `policy.end` write it: a policy registered is kept with its wordings and
// values, refused where it is there already, ends on or before the day it
// applies, or replaces no policy of its circle and kind in force that day,
// or one another replaced already, a replacement ending the policy it
// replaces that day; a policy ended ends on its day by its action, refused
// where it is not in force that day.
export function evolve(s: Evolved, e: Event): Evolved {
  const policies = new Map(s.policies)
  if (e.type === 'ended') {
    const p = policies.get(e.policy)
    if (!p || !inForce(p, e.ends)) {
      throw new Error(`policy: entry ${e.n} ends ${e.policy}, which is no policy in force on ${e.ends}`)
    }
    policies.set(p.id, { ...p, ends: e.ends, ended_by: e.by })
    return { policies, wordings: s.wordings, values: s.values }
  }
  const p = e.policy
  if (policies.has(p.id)) {
    throw new Error(`policy: entry ${e.n} adopts ${p.id}, which is adopted already`)
  }
  if (p.ends !== null && p.ends <= p.applies) {
    throw new Error(`policy: entry ${e.n} adopts ${p.id} ending on ${p.ends}, not after ${p.applies}, the day it applies`)
  }
  if (p.replaces !== null) {
    const prior = policies.get(p.replaces)
    if (!prior || prior.circle !== p.circle || prior.kind !== p.kind || prior.applies > p.applies || (prior.ends !== null && prior.ends <= p.applies)) {
      throw new Error(`policy: entry ${e.n} adopts ${p.id}, which replaces no ${p.kind} of ${p.circle} in force on ${p.applies}`)
    }
    const again = [...policies.values()].find((o) => o.replaces === p.replaces)
    if (again) {
      throw new Error(`policy: entry ${e.n} adopts ${p.id}, replacing ${p.replaces}, which ${again.id} replaced already`)
    }
    policies.set(prior.id, { ...prior, ends: p.applies })
  }
  policies.set(p.id, p)
  const values = new Map(s.values)
  for (const v of e.values) {
    values.set(valued(v), v)
  }
  return { policies, wordings: new Map(s.wordings).set(p.id, e.wording), values }
}

// A day as the founding carries it, YYYY-MM-DD, or none.
const carriedDay = (v: unknown): string | null => (v === null || v === undefined ? null : String(v).slice(0, 10))

// The policies, wordings and values the log's founding, its first entry,
// carries, as evolve holds them, each as its table held it, a hash carried
// as `\x` and its hex and a value as its text; none for any other entry.
export function carried(entry: Entry): Evolved {
  const state: Evolved = { policies: new Map(), wordings: new Map(), values: new Map() }
  if (entry.n !== 1) {
    return state
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  const rows = (table: string) => tables.find((t) => t.table === table)?.rows ?? []
  for (const r of rows('policy.policy')) {
    const id = String(r.id)
    state.policies.set(id, {
      id, circle: String(r.circle), kind: String(r.kind), motion: String(r.motion), n: Number(r.n),
      hash: String(r.hash).replace(/^\\x/, ''), adopted: String(carriedDay(r.adopted)), applies: String(carriedDay(r.applies)),
      ends: carriedDay(r.ends), replaces: text(r.replaces), ended_by: text(r.ended_by), protected: text(r.protected), takes: text(r.takes),
    })
  }
  for (const r of rows('policy.wording')) {
    state.wordings.set(String(r.policy), { policy: String(r.policy), legal: String(r.legal), friendly: r.friendly === null || r.friendly === undefined ? null : String(r.friendly) })
  }
  for (const r of rows('policy.value')) {
    const v: ValueRow = {
      policy: String(r.policy), n: Number(r.n), name: String(r.name), type: String(r.type), literal: String(r.literal),
      value: String(r.value), currency: text(r.currency), stricter: text(r.stricter),
    }
    state.values.set(valued(v), v)
  }
  return state
}

// The register a log's settled entries make, in order: from the rows its
// founding carried, each policy policy's own part of a founding adopted
// (`founded`), and each adoption and end an entry carries for it
// (`carries`), upcast from the version its entry was written at to the
// latest and evolved, an amount read by its currency's `exponent`.
export function replay(entries: Iterable<Entry>, carries: Carries = () => null, exponent: Exponent = () => null): Evolved {
  let state: Evolved = { policies: new Map(), wordings: new Map(), values: new Map() }
  for (const entry of entries) {
    const c = carried(entry)
    if (c.policies.size || c.wordings.size || c.values.size) {
      state = {
        policies: new Map([...state.policies, ...c.policies]),
        wordings: new Map([...state.wordings, ...c.wordings]),
        values: new Map([...state.values, ...c.values]),
      }
    }
    const was = entry.op === 'policy:policy:found' ? founded(entry, exponent) : [event(entry, carries, exponent)]
    for (const e of was) {
      if (e) {
        state = evolve(state, upcast<Event>(versions, upcasters, e, written(entry, e.type)))
      }
    }
  }
  return state
}
