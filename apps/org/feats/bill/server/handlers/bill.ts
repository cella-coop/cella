import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { day, decide, words, type Declared, type Moves } from '@cella/org-models'
import { unstacked } from '@cella/org-vat'
import { actions } from '../../shared/models/commands.ts'
import type { Act, Acted, Incoming, Recorded } from '../../shared/models/bill.ts'
import { event, evolve, versions, type Evolved } from '../../shared/models/evolve.ts'
import { known, rules, type Judged } from '../../shared/models/rules.ts'
import { status } from '../../shared/models/status.ts'
import type { By, Open, Priced } from '../ports/index.ts'

type Command = keyof typeof actions
type Moving = Exclude<Command, 'bill:bill:record' | 'bill:body:save'>

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
export const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// Each handler reaches the database only through the Bills port, which
// `open` opens on the reader's connection for its load and on the write's
// transaction for the rest; the api hands it the pg driver. Each command
// takes a list of items and runs them as one call, each item's write a
// load, as its reader, a decide, an evolve and an append (architecture/code.md,
// "Handlers", "Plural calls"), as expense's are; the guards still judge
// each item as the notary settles it, the authority.

// The command read as the domain event its entry will be, by the actor
// on the verdict date. Its currency is the bill's own, never the base.
const happened = (op: Command, payload: Record<string, unknown>, by: By) =>
  event({ n: 0, op, actor: by.actor, date: by.today, payload, v: versions }, '')

// What bill's rules judge of a bill as evolve leaves it: a move's payload
// names its whole amount, as each handler's does, and a record merges
// into none.
const judged = (op: Command, s: Evolved, by: By): Judged => {
  const when = (d: string | null) => (d === null ? null : day(d))
  return {
    named: s.id,
    id: s.id,
    status: s.status,
    recorded: day(s.recorded),
    recorder: s.recorder,
    approved: when(s.approved),
    approver: s.approver,
    paid: when(s.paid),
    total: s.total,
    merged: false,
    amount: op === 'bill:bill:record' ? null : s.total,
    actor: by.actor,
    today: day(by.today),
  }
}

// Decides by bill's rules over the state evolve leaves, so a write they
// refuse is refused before anything is written, in the rule's words.
const decided = (op: Command, s: Evolved, by: By): Evolved => {
  const state = judged(op, s, by)
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
  return s
}

// What the log keeps of a bill recorded beyond its id and amounts, so its
// fold records it again (`bill.fold_record`): the supplier, its reference,
// the days it bears, its label and category, and its lines as written,
// `priced`, apart from the request's lines it was priced from, each
// quantity and VAT rate as their text, since a payload holds no float.
type Kept = { supplier: string; reference: string; issued: string; due: string; label: string; category: string; priced: Priced[] }

// Records a supplier's bill and its lines, as the actor on the verdict
// date, a levy stacked on a line it does not hold, one its jurisdiction,
// the one its database's record names, does not stack or one named twice
// on a line refused first, as the VAT core library's `unstacked` reads
// them: priced and numbered by the load, in the circle it names, or the
// root's, evolved from none, judged by the rules, then inserted. The same
// supplier's reference recorded again, before its load or since, merges
// into the bill already recorded, and writes nothing new.
export const recording = (input: Incoming, open: Open): Write<Recorded> => {
  let kept: Kept | null = null
  return {
    op: 'bill:bill:record' satisfies Command,
    request: input,
    state: async (tx) => {
      const op = 'bill:bill:record'
      const port = open(tx)
      if (input.stacked?.length) {
        const wrong = unstacked(input.stacked, input.lines.length, await port.levying())
        if (wrong) {
          throw refusal(wrong.reason, wrong.fix)
        }
      }
      const loaded = await port.claim(input)
      if (loaded.merged) {
        kept = null
        return loaded.merged
      }
      const { claim: c, by } = loaded
      const recorded: Recorded = { bill: c.bill, circle: c.circle, currency: c.currency, net: c.net, vat: c.vat, total: c.total, merged: false }
      const made: Kept = { supplier: input.supplier, reference: input.reference, issued: c.issued, due: c.due, label: input.label, category: input.category, priced: c.priced }
      const next = decided(op, evolve(null, happened(op, { ...recorded, ...made }, by)!), by)
      if (await port.append(next, null, c.priced)) {
        kept = made
        return recorded
      }
      const since = await port.claim(input)
      if (!since.merged) {
        throw refusal(`${input.supplier}'s ${input.reference} was not recorded`)
      }
      kept = null
      return since.merged
    },
    // The bill's id and amounts, and for a bill not merged what its fold
    // records again. The supplier and the label are the books' mentions
    // and the log keeps them as they are: no column of a bill says whose
    // its supplier is, so it is not registered personal (`003-personal.sql`).
    payload: (v) => ({ ...v, ...kept }),
  }
}

// Confluent: two records of one bill merge, and nothing waits; each item
// of a call stands alone.
export async function record(items: readonly Incoming[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Recorded>> {
  const op = 'bill:bill:record'
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => recording(i, open)))
}

// A move the lifecycle does not make from the status loaded, refused in
// `bill.moves`'s words before evolve's step would throw.
const movable = (op: Moving, s: Evolved): void => {
  const { from, to } = (status.moves as Moves)[op]
  if (!from.includes(s.status)) {
    throw refusal(s.status === to ? `${s.id} is ${s.status} already` : `${s.id} is ${s.status}, and cannot become ${to}`)
  }
}

// A bill as its reader loads it, before the write's transaction: one not
// there, or one they cannot read, refused in the same words, so a refusal
// never tells that a bill exists.
export const loading = (bill: string, open: Open) => async (db: Db): Promise<Evolved> => {
  const s = await open(db).load(bill)
  if (!s) {
    throw refusing(known, { named: bill })
  }
  return s
}

// Moves a bill along its lifecycle: loaded as its reader, evolved by the
// command's event, judged by the rules, and appended only where it is
// still in the status it was loaded in, its version. It returns the
// bill's owning circle, which the guards read, its currency, its whole
// total and the day; a move of no bill is refused in the words of its
// guards.
const moving = (op: Moving, input: Act, open: Open): Write<Acted, Evolved> => ({
  op,
  request: input,
  load: loading(input.bill, open),
  state: async (tx, _, s) => {
    const port = open(tx)
    const by = await port.by()
    movable(op, s)
    const next = decided(op, evolve(s, happened(op, { bill: s.id }, by)!), by)
    if (!(await port.append(next, s.status))) {
      throw refusal(`${s.id} moved on since it was read`)
    }
    return { bill: s.id, circle: s.circle, currency: s.currency, amount: s.total, day: by.today }
  },
  payload: (v) => ({ ...v }),
})

// A call of moves of `op`, each item one bill's, the atomic its label
// declares.
const moves = (op: Moving, items: readonly Act[], deps: Deps, open: Open, asked?: boolean): Promise<Called<Acted>> =>
  call(deps, op, atomic(actions[op], asked), items.map((i) => moving(op, i, open)))

// Approves a recorded bill as the actor. The bill-transaction graft wraps
// it with the entry charging it; bill's rules and `bill.approves` refuse
// its recorder.
export const approving = (input: Act, open: Open): Write<Acted, Evolved> => moving('bill:bill:approve', input, open)

export async function approve(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('bill:bill:approve', items, deps, open, o.atomic)
}

// Pays an approved bill. The bill-transaction graft wraps it with the
// payment from the bank.
export const paying = (input: Act, open: Open): Write<Acted, Evolved> => moving('bill:bill:pay', input, open)

export async function pay(items: readonly Act[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Acted>> {
  return moves('bill:bill:pay', items, deps, open, o.atomic)
}
