import { atomic, call, refusal, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { capturing } from '@cella/org-expense/api'
import { actions as claims, type Captured } from '@cella/org-expense/models'
import { committed, request, storing } from '@cella/org-file/api'
import type { Stored } from '@cella/org-file/models'
import { decide, words, type Declared } from '@cella/org-models'
import { actions } from '../../shared/models/commands.ts'
import { event, evolve, versions } from '../../shared/models/evolve.ts'
import type { Attach, Attached, Claim } from '../../shared/models/receipt.ts'
import { known, rules } from '../../shared/models/rules.ts'
import type { Claimed, Open, Receipts } from '../ports/index.ts'

type Op = 'expense:expense:capture' | 'expense-file:expense:attach'

// A refusal in a rule's words, its reason and its fix, each `{field}`
// the value `state` holds, as its guard says them.
const refusing = (rule: Declared, state: Parameters<typeof words>[1]): Error => {
  const { reason, fix } = words(rule, state)
  return refusal(reason, fix)
}

// An expense not there, refused in the guard's words.
const none = (expense: string) => refusing(known, { named: expense })

// The expense an attachment names, as its reader loads it, before the
// write's transaction: one not there, or one they cannot read, refused in
// the same words, so a refusal never tells that an expense exists. A
// claim reads the expense it makes inside its transaction instead.
const loading = (expense: string, open: Open) => async (db: Db): Promise<Claimed> => {
  const x = await open(db).expense(expense)
  if (!x) {
    throw none(expense)
  }
  return x
}

// Attaches a receipt to an expense, loaded as above: its receipts read;
// the receipt stored about the acting member by the file feat's published
// write; the command read as its domain event, `receipted`, by the actor
// on the verdict date, and evolved on the receipts read; judged by
// expense-file's rules over the link evolve made, in the rule's words;
// and appended. The guard, `expense_file.attaches`, judges it again as
// the notary settles it, the authority, and alone checks that the file
// was uploaded by this write as the member's receipt. It returns the
// expense's circle, which the guards read, and the receipt stored.
async function keeping(tx: Db, receipts: Receipts, op: Op, x: Claimed, input: Attach['file'], actor: string): Promise<{ circle: string; stored: Stored }> {
  const { linked, by } = await receipts.load(x.id)
  const stored = await storing(tx, { ...input, class: 'expense-receipt', subject: actor }, actor)
  const e = event({ n: 0, op, actor: by.actor, date: by.today, payload: { expense: x.id, file: stored.file }, v: versions })!
  const next = evolve(linked, e).get(stored.file)!
  const state = {
    action: op,
    file: stored.file,
    named: x.id,
    id: x.id,
    member: x.member,
    status: x.status,
    attached: next.expense === x.id ? next.file : null,
    stored: null,
    actor: by.actor,
  }
  const refused = decide(rules, op, state)
  if (refused) {
    throw refusing(refused, state)
  }
  await receipts.append(next)
  return { circle: x.circle, stored }
}

// One expense claimed with its receipt in one write, replacing the
// expense feat's capture: the claim, by the expense feat's own load,
// decide, evolve and append, then the receipt attached to it. The log
// commits to the receipt's name and BLAKE3, as to the claim's label.
export const claiming = (input: Claim, open: Open, actor: string): Write<Captured & { file?: string }> => {
  const { file, ...claim } = input
  const w = capturing(claim)
  let stored: Stored | null = null
  return {
    op: w.op,
    request: { ...claim, file: file ? request(file) : null },
    state: async (tx, proof) => {
      const value = await w.state(tx, proof)
      const receipts = open(tx)
      const x = file ? await receipts.expense(value.expense) : null
      if (file && !x) {
        throw none(value.expense)
      }
      stored = file && x ? (await keeping(tx, receipts, w.op as Op, x, file, actor)).stored : null
      return stored ? { ...value, file: stored.file } : value
    },
    payload: (v) => ({ ...w.payload(v), ...(stored && file ? { ...committed(stored, file.name), expense: v.expense } : {}) }),
  }
}

// Claims expenses with their receipts, atomic as the expense feat's
// capture declares, each claim alone.
export async function capture(items: readonly Claim[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Captured & { file?: string }>> {
  const op = 'expense:expense:capture'
  return call(deps, op, atomic(claims[op], o.atomic), items.map((i) => claiming(i, open, deps.actor)))
}

const op = 'expense-file:expense:attach' satisfies keyof typeof actions

// One receipt attached to an expense already claimed, its member's own,
// naming the expense's circle, which the guards read.
export const attaching = (input: Attach, open: Open, actor: string): Write<Attached & { circle: string }, Claimed> => {
  let stored: Stored | null = null
  return {
    op,
    request: { expense: input.expense, file: request(input.file) },
    load: loading(input.expense, open),
    state: async (tx, _, x) => {
      const made = await keeping(tx, open(tx), op, x, input.file, actor)
      stored = made.stored
      return { expense: input.expense, file: stored.file, circle: made.circle }
    },
    payload: (v) => ({ ...(stored ? committed(stored, input.file.name) : {}), expense: v.expense, circle: v.circle }),
  }
}

// Attaches receipts to expenses, each item alone, as its label declares.
export async function attach(items: readonly Attach[], deps: Deps, open: Open, o: { atomic?: boolean } = {}): Promise<Called<Attached & { circle: string }>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => attaching(i, open, deps.actor)))
}
