import { atomic, call, type Called, type Db, type Deps, type Write } from '@cella/org-db'
import { actions } from '../../shared/models/commands.ts'
import type { Entry, Pay, Posted } from '../../shared/models/transaction.ts'
import type { OpenEntries } from '../ports/index.ts'
import { codes, committed, record } from './record.ts'

const op = 'transaction:transaction:pay' satisfies keyof typeof actions

// The payment's entry: the supplier role debited and the bank credited,
// each by its code in the jurisdiction's chart.
const entry = async (tx: Db, input: Pay, open: OpenEntries): Promise<Entry> => {
  const at = await codes(tx, ['supplier', 'bank'], open)
  return {
    date: input.date,
    label: input.label,
    lines: [
      { account: at.supplier, side: 'debit', cents: input.cents },
      { account: at.bank, side: 'credit', cents: input.cents },
    ],
  }
}

export const paying = (input: Pay, open: OpenEntries): Write<Posted> => {
  // The entry it posts, which its payload keeps for its fold.
  let posting: Entry | null = null
  return {
    op,
    request: input,
    state: async (tx) => {
      posting = await entry(tx, input, open)
      return record(tx, posting, undefined, open, op)
    },
    payload: (posted) => committed(posted, posting as Entry),
  }
}

// Pays suppliers, a call of payments whole or not: each the supplier role
// debited, the bank credited (401 and 512 in France). Confluent, as any
// entry; each payload's `amount` is what the actor's pay-supplier mandate
// caps, and `transaction.pays` checks the entry is that payment and
// nothing else.
export async function pay(items: readonly Pay[], deps: Deps, open: OpenEntries, o: { atomic?: boolean } = {}): Promise<Called<Posted>> {
  return call(deps, op, atomic(actions[op], o.atomic), items.map((i) => paying(i, open)))
}
