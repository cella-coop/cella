import type { Outcome } from '@cella/org-actions'
import { refusal, write, type Deps, type Write } from '@cella/org-db'
import type { actions } from '../../shared/models/actions.ts'
import type { Act, Acted, Incoming, Recorded } from '../../shared/models/bill.ts'
import type { Made, Open } from '../ports/index.ts'

type Action = keyof typeof actions
type Out<O extends Action, T> = Promise<Outcome<(typeof actions)[O], T>>

// Each handler reaches the database only through the Bills port, which
// `open` opens on the write's transaction; the api hands it the pg driver.

// What the log keeps of a bill recorded beyond its id and amounts, so its
// fold records it again (`bill.fold_record`): the supplier, its reference,
// the days it bears, its label and category, and its lines as written,
// `priced`, apart from the request's lines it was priced from, each
// quantity and VAT rate as their text, since a payload holds no float.
type Kept = Made & { supplier: string; reference: string; label: string; category: string }

// Records a supplier's bill and its lines in one statement, as the actor
// on the verdict date, its amounts computed in SQL from its lines by the
// VAT core library's `priced`, as an invoice's are, in the circle it
// names, or the root's. The same supplier's
// reference recorded again merges into the bill already recorded.
export const recording = (input: Incoming, actor: string, open: Open): Write<Recorded> => {
  let kept: Kept | null = null
  return {
    op: 'bill:bill:record' satisfies Action,
    request: input,
    state: async (tx) => {
      const { recorded, made } = await open(tx).record(input, actor)
      kept = made
        ? { supplier: input.supplier, reference: input.reference, issued: made.issued, due: made.due, label: input.label, category: input.category, priced: made.priced }
        : null
      return recorded
    },
    // The bill's id and amounts, and for a bill not merged what its fold
    // records again. The supplier and the label are the books' mentions
    // and the log keeps them as they are: no column of a bill says whose
    // its supplier is, so it is not registered personal (`003-personal.sql`).
    payload: (v) => ({ ...v, ...kept }),
  }
}

// Confluent: two records of one bill merge, and nothing waits.
export async function record(input: Incoming, deps: Deps, open: Open): Out<'bill:bill:record', Recorded> {
  return write(deps, recording(input, deps.actor, open))
}

// A bill moved, its owning circle named in the payload, which the guards
// read; a move of no bill is refused in the words of its guards.
const moved = (acted: Acted | null, input: Act): Acted => {
  if (!acted) {
    throw refusal(`no bill ${input.bill}`)
  }
  return acted
}

// Approves a recorded bill as the actor. The bill-transaction graft wraps
// it with the entry charging it; `bill.approves` refuses its recorder.
export const approving = (input: Act, actor: string, open: Open): Write<Acted> => ({
  op: 'bill:bill:approve' satisfies Action,
  request: input,
  state: async (tx) => moved(await open(tx).move(input.bill, 'approved', actor), input),
  payload: (v) => ({ ...v }),
})

export async function approve(input: Act, deps: Deps, open: Open): Out<'bill:bill:approve', Acted> {
  return write(deps, approving(input, deps.actor, open))
}

// Pays an approved bill. The bill-transaction graft wraps it with the
// payment from the bank.
export const paying = (input: Act, open: Open): Write<Acted> => ({
  op: 'bill:bill:pay' satisfies Action,
  request: input,
  state: async (tx) => moved(await open(tx).move(input.bill, 'paid'), input),
  payload: (v) => ({ ...v }),
})

export async function pay(input: Act, deps: Deps, open: Open): Out<'bill:bill:pay', Acted> {
  return write(deps, paying(input, open))
}
