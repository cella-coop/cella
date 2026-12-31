import type { Move, Moves, Upcasters, Versions } from '@cella/org-models'
import type { Levied } from '@cella/org-vat'
import { minor as typedMinor, whole } from '@cella/org-db'
import { upcast } from '@cella/org-models'
import { status } from './status.ts'
import { actions } from './commands.ts'
import type { Category } from './jurisdiction.ts'

// In the board's order: the way forward, then the way out.
export type Status = (typeof status.states)[number]['value']
export const statuses: Status[] = status.states.map((s) => s.value)

// An expense, amounts in cents: before VAT, the deductible VAT, each levy
// stacked on it and the total; and where it stands.
export interface Expense {
  id: string
  member: string
  day: string
  label: string
  category: string
  // Its category's label, as the build's jurisdiction data names its
  // code, where a read gives it and the data labels it.
  named?: string | null
  // Its currency, the coop's base unless it says otherwise, which its
  // amounts are in, in minor units.
  currency: string
  net: number
  vat: number | null
  // Each levy its jurisdiction stacks on its VAT, by its key, its tax and
  // its name as a read gives it, `QST`; null where it bears none.
  levies: (Levied & { name?: string })[] | null
  total: number
  receipt: string | null
  status: Status
  submitted: string | null
  decided: string | null
  decider: string | null
  reimbursed: string | null
  // What its draft's form offers, as a new claim's does, on its own page
  // alone, which reads it with the expense.
  offered?: Offered
}

// What a new claim's form offers: its default day, the categories its
// jurisdiction charges an expense to, the name of the coop's VAT, and
// each levy its jurisdiction stacks on it, by its key and name, `qst` and
// `QST` in Quebec.
export interface Offered {
  today: string
  categories: Category[]
  vat: string
  levies: { levy: string; name: string }[]
}

// A member's claim, as the shell's form sends it. The label is their own
// words and stays out of the log.
export interface Capture {
  member: string
  day: string
  label: string
  category: string
  net: number
  vat: number | null
  // Each levy its jurisdiction stacks on its VAT, by its key and its tax as
  // the receipt prints it, `qst` in Quebec; none where it is left out.
  levies?: Levied[] | null
  // The currency its figures are in; the coop's base where it names none.
  currency?: string | null
  receipt: string | null
  // The circle it was spent for, by id; the root's, the assembly's, when
  // none is named.
  circle?: string | null
}

// A claim as its entry keeps it: its id, circle, claimant, day and
// category, its currency, and its figures in that currency's minor units,
// before VAT, the VAT, each levy stacked on it, a member left out where
// none is, and the total.
export interface Captured {
  expense: string
  circle: string
  member: string
  day: string
  category: string
  currency: string
  net: number
  vat: number | null
  levies?: Levied[]
  amount: number
}

// A claimant's edit of their draft, as the shell's form sends it: every
// field the draft is to hold, never a change from the one before. Its
// label and receipt are their own words and stay out of the log; its
// circle, claimant and currency stay the claim's.
export interface Update {
  expense: string
  day: string
  label: string
  category: string
  net: number
  vat: number | null
  // Each levy its jurisdiction stacks on its VAT, as a claim names it.
  levies?: Levied[] | null
  // The currency its figures are in, the draft's own, which is all an
  // edit may name; the draft's where it names none.
  currency?: string | null
  receipt: string | null
}

// An edit as its entry keeps it: the draft's id, circle, claimant and
// currency, read from it, and the day, category and figures it sets, in
// minor units, as a claim's entry keeps them.
export type Updated = Captured

export interface Act {
  expense: string
}

// A motion on an expense, or its reimbursement, for its whole amount.
export interface Acted {
  expense: string
  // Its owning circle, which the guard reads a mandate's scope against.
  circle: string
  currency: string
  amount: number
  day: string
}

// A personal value as the log keeps it: its commitment, in hex.
export interface Commitment {
  $commit: string
}

// An entry of the log as a fold reads it: its number, action, actor and
// date, and its payload as the log keeps it; `v` the version of each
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

// A personal value of the expense as the log committed to it, by the
// entry that did; its commitment null once an erasure took it.
export interface Committed {
  commitment: string | null
  n: number
}

// Expense's domain events, each an entry of one of its actions read as
// its folds read it: a decision's day is the entry's date and its decider
// the entry's actor, and a claim's label and receipt are commitments. An
// erasure of a member's expense-receipt data takes the commitments of
// each of their expenses, as its fold takes them (`cella.fold_erasures`).
export type Event =
  | ({ type: 'captured'; n: number; label: Commitment; receipt: Commitment | null } & Captured)
  | ({ type: 'updated'; n: number; label: Commitment; receipt: Commitment | null } & Updated)
  | { type: 'submitted'; expense: string; day: string }
  | { type: 'approved' | 'refused'; expense: string; day: string; decider: string }
  | { type: 'reimbursed'; expense: string; day: string }
  | { type: 'erased'; expense: string }

// Each domain event's version, frozen once written (architecture/record-changes.md,
// "Domain events over time").
export const versions = { captured: 2, updated: 2, submitted: 1, approved: 1, refused: 1, reimbursed: 1, erased: 1 } as const satisfies Versions<Event>

// Each domain event's steps from one version to the next, one pure
// function each: a claim or an edit at v1 named no levy stacked on its
// VAT, which v2 leaves out where there is none, so it reads at v2
// unchanged.
const unlevied = (e: Readonly<Record<string, unknown>>) => e
export const upcasters: Upcasters<Event> = Object.freeze({ captured: [unlevied], updated: [unlevied] })

// What an expense comes to in minor units: before VAT, its VAT and each
// levy stacked on it.
export const summed = (s: { net: number; vat: number | null; levies?: readonly Levied[] | null }): number =>
  s.net + (s.vat ?? 0) + (s.levies ?? []).reduce((t, l) => t + l.cents, 0)

// The version entry `entry`'s event of `type` was written at, as the
// notary stamped it; refused where the entry holds none, as a log made
// before the notary stamped versions does: until launch a log is
// rebuilt, never upgraded.
const written = (entry: Entry, type: Event['type']): number => {
  const v = entry.v[type]
  if (v === undefined) {
    throw new Error(`expense: entry ${entry.n}, ${entry.op}, holds no version of ${type}: the notary stamps each entry with the version of each event its op makes (cella.lets_version); rebuild the database with cella db reset`)
  }
  return v
}

// An expense as evolve makes it from the log: as `expense.expense` holds
// it, but its body, each personal value as its commitment and each
// amount in its currency's minor units.
export interface Evolved {
  circle: string
  id: string
  member: string
  day: string
  label: Committed
  category: string
  currency: string
  net: number
  vat: number | null
  levies: Levied[] | null
  receipt: Committed | null
  status: Status
  submitted: string | null
  decided: string | null
  decider: string | null
  reimbursed: string | null
  // The commitments an edit replaced, each by its field, which the log
  // keeps as the entry that made them did, until an erasure takes them;
  // none on an expense never edited.
  replaced?: { field: 'label' | 'receipt'; n: number; commitment: string }[]
}

const commitment = (value: unknown, n: number, what: string): Committed | null => {
  if (value === null || value === undefined) {
    return null
  }
  const hex = (value as Partial<Commitment>).$commit
  if (typeof value !== 'object' || typeof hex !== 'string') {
    throw new Error(`expense: entry ${n} keeps the ${what} as ${JSON.stringify(value)}, not as its commitment`)
  }
  return { commitment: hex, n }
}

// The domain event an entry of the log is, or null for one that changes
// no expense, as a body's save, whose fold is the body's. A claim is in
// the currency its entry names, `base`, the coop's, where it names none,
// as its fold reads it.
export function event(entry: Entry, base: string): Event | null {
  const p = entry.payload
  const expense = String(p.expense)
  switch (entry.op) {
    case 'expense:expense:capture':
      return {
        ...(p as unknown as Captured),
        currency: typeof p.currency === 'string' ? p.currency : base,
        type: 'captured',
        n: entry.n,
        label: p.label as Commitment,
        receipt: (p.receipt ?? null) as Commitment | null,
      }
    case 'expense:expense:update':
      return {
        ...(p as unknown as Updated),
        currency: typeof p.currency === 'string' ? p.currency : base,
        type: 'updated',
        n: entry.n,
        label: p.label as Commitment,
        receipt: (p.receipt ?? null) as Commitment | null,
      }
    case 'expense:expense:submit':
      return { type: 'submitted', expense, day: entry.date }
    case 'expense:expense:approve':
      return { type: 'approved', expense, day: entry.date, decider: entry.actor }
    case 'expense:expense:refuse':
      return { type: 'refused', expense, day: entry.date, decider: entry.actor }
    case 'expense:expense:reimburse':
      return { type: 'reimbursed', expense, day: entry.date }
    default:
      return null
  }
}

// The figures an entry claims, refused where they do not make the total
// it names, as its fold refuses them.
const figures = (e: { n: number; expense: string; net: number; vat: number | null; levies?: readonly Levied[] | null; amount: number; currency: string }, verb: string): void => {
  const made = summed(e)
  if (made !== e.amount) {
    throw new Error(`expense: entry ${e.n} ${verb} ${e.expense} for ${e.amount} minor units of ${e.currency}, but its figures come to ${made}`)
  }
}

// The expense after an event, from the one before it: a claim from none,
// refused where its figures do not make its total, as its fold refuses
// it, in its lifecycle's first status; an edit of one that is there, its
// day, category, figures, label and receipt as the entry sets them,
// refused as a claim is, and left a draft, an update no move, its guard
// refusing one of an expense no longer a draft; any other event on an
// expense that is there, a submission, a decision or a reimbursement by its
// lifecycle's step, which refuses a move from a status not its, as its
// trigger refuses it.
export function evolve(s: Evolved | null, e: Event): Evolved {
  if (e.type === 'captured') {
    if (s) {
      throw new Error(`expense: entry ${e.n} claims ${e.expense}, which is already there`)
    }
    figures(e, 'claims')
    const label = commitment(e.label, e.n, 'label')
    if (!label) {
      throw new Error(`expense: entry ${e.n} claims ${e.expense} with no label`)
    }
    return {
      circle: e.circle,
      id: e.expense,
      member: e.member,
      day: e.day,
      label,
      category: e.category,
      currency: e.currency,
      net: e.net,
      vat: e.vat,
      levies: e.levies ?? null,
      receipt: commitment(e.receipt, e.n, 'receipt'),
      status: status.states[0].value,
      submitted: null,
      decided: null,
      decider: null,
      reimbursed: null,
    }
  }
  if (!s) {
    throw new Error(`expense: an entry ${e.type} ${e.expense}, which no claim made`)
  }
  switch (e.type) {
    case 'updated': {
      figures(e, 'edits')
      const label = commitment(e.label, e.n, 'label')
      if (!label) {
        throw new Error(`expense: entry ${e.n} edits ${e.expense} with no label`)
      }
      const was = (['label', 'receipt'] as const).flatMap((field) => {
        const c = s[field]
        return c?.commitment ? [{ field, n: c.n, commitment: c.commitment }] : []
      })
      return {
        ...s, day: e.day, label, category: e.category, currency: e.currency, net: e.net, vat: e.vat, levies: e.levies ?? null, receipt: commitment(e.receipt, e.n, 'receipt'),
        replaced: [...(s.replaced ?? []), ...was],
      }
    }
    case 'submitted':
      return status.step(s, 'expense:expense:submit', e.day)
    case 'approved':
      return { ...status.step(s, 'expense:expense:approve', e.day), decider: e.decider }
    case 'refused':
      return { ...status.step(s, 'expense:expense:refuse', e.day), decider: e.decider }
    case 'reimbursed':
      return status.step(s, 'expense:expense:reimburse', e.day)
    case 'erased': {
      const { replaced: _, ...kept } = s
      return { ...kept, label: { ...s.label, commitment: null }, receipt: s.receipt && { ...s.receipt, commitment: null } }
    }
  }
}

// Why a founding in an earlier shape is refused: until launch a log is
// rebuilt, never upgraded, as `cella.fold_carried` refuses it.
const stale = (n: number, id: unknown, what: string) =>
  new Error(`expense: entry ${n} carries ${String(id)} ${what}, a shape before this one; until launch a log is rebuilt, never upgraded: rebuild the database with cella db reset`)

// An amount as the founding carries it, `cella.amount`'s text, its
// whole minor units, `1250` for 12.50 EUR, read by string, refused past
// what a number holds exactly, and as an earlier shape where it is not
// minor units, as `40.00`.
const minor = (amount: unknown, n: number, id: unknown): number | null => {
  if (amount === null || amount === undefined) {
    return null
  }
  try {
    return whole(amount)
  } catch {
    throw stale(n, id, `with an amount of ${JSON.stringify(amount)}, not in minor units`)
  }
}

// A carried row's currency, refused as an earlier shape where it names none.
const currency = (r: Record<string, unknown>, n: number): string => {
  if (typeof r.currency !== 'string') {
    throw stale(n, r.id, 'with no currency')
  }
  return r.currency
}

// A carried row's levies, null where it bears none, refused as an earlier
// shape where the row holds no such column, as the fold refuses it.
const levied = (r: Record<string, unknown>, n: number): Levied[] | null => {
  if (!Object.hasOwn(r, 'levies')) {
    throw stale(n, r.id, 'with no levies')
  }
  return (r.levies ?? null) as Levied[] | null
}

// The expenses the log's founding, its first entry, carries, as evolve
// holds them, each in the currency its row names; a row naming none is
// of an earlier shape, and refused. None for any other entry.
export function carried(entry: Entry): Evolved[] {
  if (entry.n !== 1) {
    return []
  }
  const tables = (entry.payload.carried as { tables?: { table: string; rows: Record<string, unknown>[] }[] } | undefined)?.tables ?? []
  return (tables.find((t) => t.table === 'expense.expense')?.rows ?? []).map((r) => {
    const label = commitment(r.label, entry.n, 'label')
    if (!label) {
      throw new Error(`expense: entry ${entry.n} carries ${String(r.id)} with no label`)
    }
    return {
      circle: String(r.circle),
      id: String(r.id),
      member: String(r.member),
      day: String(r.day),
      label,
      category: String(r.category),
      currency: currency(r, entry.n),
      net: minor(r.net, entry.n, r.id) as number,
      vat: minor(r.vat, entry.n, r.id),
      levies: levied(r, entry.n),
      receipt: commitment(r.receipt, entry.n, 'receipt'),
      status: r.status as Status,
      submitted: (r.submitted ?? null) as string | null,
      decided: (r.decided ?? null) as string | null,
      decider: (r.decider ?? null) as string | null,
      reimbursed: (r.reimbursed ?? null) as string | null,
    }
  })
}

// The members whose expense-receipt data entry `entry` erased, each
// `$erasure` its payload keeps, as `cella.fold_erasures` reads them.
export function erased(entry: Entry): string[] {
  const found: string[] = []
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      v.forEach(walk)
    } else if (v && typeof v === 'object') {
      for (const [k, w] of Object.entries(v)) {
        const e = w as { subject?: string; erased?: string[] }
        if (k === '$erasure' && e.subject && e.erased?.includes('expense-receipt')) {
          found.push(e.subject)
        }
        walk(w)
      }
    }
  }
  walk(entry.payload)
  return found
}

// The expenses a log's settled entries make, in order: from the rows its
// founding carried, each event upcast from the version its entry was
// written at to the latest and evolved on the expense it names. An
// entry's erasures follow its event, as its folds are followed by them.
// `base` is the coop's base currency, `cella.base()`, which an expense is
// in where its entry names none.
export function replay(entries: Iterable<Entry>, base: string): Map<string, Evolved> {
  const state = new Map<string, Evolved>()
  for (const entry of entries) {
    for (const row of carried(entry)) {
      state.set(row.id, row)
    }
    const was = event(entry, base)
    if (was) {
      const e = upcast<Event>(versions, upcasters, was, written(entry, was.type))
      state.set(e.expense, evolve(state.get(e.expense) ?? null, e))
    }
    for (const member of erased(entry)) {
      for (const s of state.values()) {
        if (s.member === member) {
          state.set(s.id, evolve(s, { type: 'erased', expense: s.id }))
        }
      }
    }
  }
  return state
}

// What a write of an expense's page would leave it, as the page shows at
// once while the write is under way (immediate intent): the entry its
// command would log, by `actor` on `day`, read as `event` reads it and
// applied to the expense shown by `evolve`, the same evolve replay
// equality holds equal to the folds. The fields evolve keeps in their
// own shape, the label and receipt as commitments and the circle the
// page never shows, stay the page's. An edit sets the fields its form
// sends, read as its command reads them, its title, amounts, category,
// day and receipt so; the label and receipt shown are the typed words,
// which the log keeps as commitments. Null for a write that makes no
// event of an expense it already holds, a claim or a body's save; for a
// verdict, an approve, a refusal or a reimbursement, whose guard reads a
// budget or a limit the page cannot see, so it shows once the notary
// answers; and for a move its lifecycle does not make from the status
// shown, whose refusal the write's answer brings; and for an edit whose
// fields its command would refuse. It keeps the expense's own currency,
// which no event of it changes. The server's guard still decides whether
// the write may be made.
export function intended(action: string, s: Expense, by: { actor: string; day: string; fields?: Record<string, string | string[]> }): Expense | null {
  const op = `expense:expense:${action}`
  if ((actions as Record<string, { verdict?: boolean }>)[op]?.verdict) {
    return null
  }
  const typed = (name: string) => {
    const v = by.fields?.[name]
    return typeof v === 'string' ? v : ''
  }
  const payload = op === 'expense:expense:update' ? edit(s, typed, Object.keys(by.fields ?? {})) : { expense: s.id }
  if (!payload) {
    return null
  }
  const e = event({ n: 0, op, actor: by.actor, date: by.day, payload, v: versions }, s.currency)
  const move: Move | undefined = (status.moves as Moves)[op]
  if (!e || e.type === 'captured' || (move && !move.from.includes(s.status))) {
    return null
  }
  const { circle: _, label: __, receipt: ___, replaced: ____, ...next } = evolve({ ...s, circle: '', label: { commitment: null, n: 0 }, receipt: null }, e)
  const words = e.type === 'updated' ? { label: typed('label'), receipt: typed('receipt').trim() || null } : {}
  return { ...s, ...next, total: summed(next), ...words }
}

// The payload an edit's command would log from its form's fields, as its
// reader reads them (`server/api/forms.ts`): amounts typed in the base
// currency, by string, the VAT none where it is nothing, and each field
// it sends beyond a claim's own a levy stacked on its VAT, by its key,
// as `levying` names them, left out where it is nothing; its words stand
// as commitments, which the notary makes. Null where its command would
// refuse the fields: a category its page offers none of, an amount not
// typed so.
const claim = new Set(['day', 'label', 'category', 'net', 'vat', 'receipt'])

function edit(s: Expense, typed: (name: string) => string, sent: readonly string[]): Record<string, unknown> | null {
  const category = typed('category')
  if (s.offered && !s.offered.categories.some((c) => c.code === category)) {
    return null
  }
  try {
    const net = typedMinor(typed('net'))
    const v = typed('vat').trim()
    const vat = v && !/^[\s0.,]*$/.test(v) ? typedMinor(v) : null
    const levies = sent.filter((k) => !claim.has(k)).flatMap((levy) => {
      const t = typed(levy).trim()
      return t && !/^[\s0.,]*$/.test(t) ? [{ levy, cents: typedMinor(t) }] : []
    })
    const receipt = typed('receipt').trim() ? { $commit: '' } : null
    return { expense: s.id, circle: '', member: s.member, day: typed('day'), category, currency: s.currency, net, vat, ...(levies.length ? { levies } : {}), amount: summed({ net, vat, levies }), label: { $commit: '' }, receipt }
  } catch {
    return null
  }
}
