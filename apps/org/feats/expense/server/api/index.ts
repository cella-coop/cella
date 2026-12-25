// The feat's public writes, POST /api/expense/<op> once the server exists,
// the write specs and form readers a graft composes, its reads, and its
// slice, which the shell mounts.
import { plural, type Slice } from '@cella/org-db'
import { verdicts } from '@cella/org-commands'
import { actions } from '../../shared/models/commands.ts'
import { capture, refuse, submit, update } from './writes.ts'
import { expense, expenses, listing, offered } from '../drivers/pg/expense.ts'
import * as forms from './forms.ts'
import { contract } from './contract.ts'
import { queries } from './queries.ts'
import { readable } from './readable.ts'
import { bodyActions, bodyMount, withBody } from './body.ts'

export { approve, approving, capture, capturing, refuse, reimburse, reimbursing, saveBody, submit, update } from './writes.ts'
export { expense, expenses } from '../drivers/pg/expense.ts'
// Replay equality's reads: a log's entries, and how a folded scope differs
// from the expenses evolve made of them.
export { against, logged } from '../drivers/pg/replay.ts'
export * as forms from './forms.ts'

// The expenses, a claim as the acting member, and on an expense's page
// editing a draft, submitting or refusing it. Approving and reimbursing post to the books,
// so their writes are the expense-transaction graft's.
export const slice: Slice = {
  name: 'expense',
  // Its public ops, which other slices guard on, run or react to, and
  // whose requests only expand (tools/public.mjs).
  public: ['expense:expense:approve', 'expense:expense:capture', 'expense:expense:reimburse'],
  // Its verdicts, approve, refuse and reimburse, which a record's page
  // judges by their own guards before it draws them (architecture/code.md,
  // "Immediate intent").
  verdicts: verdicts(actions),
  queries: { ...contract, ...queries, readable },
  collections: {
    expenses: {
      list: listing,
      about: offered,
      item: withBody(async (db, id) => {
        const e = (await expense(db, [id]))[0]
        return e ? { ...e, offered: await offered(db) } : null
      }),
      index: async (db) => (await expenses(db)).map((e) => ({ id: e.id, title: e.label, sub: `${e.id}, ${e.status}` })),
      body: bodyMount,
      actions: {
        ...bodyActions,
        capture: plural('expense:expense:capture', (form, _, deps) => forms.capture(form, deps.actor), capture, forms.captured),
        update: plural('expense:expense:update', (form, id) => forms.update(form, id ?? ''), update, forms.updated),
        submit: plural('expense:expense:submit', (_, id) => ({ expense: id ?? '' }), submit, forms.recorded),
        refuse: plural('expense:expense:refuse', (_, id) => ({ expense: id ?? '' }), refuse, forms.recorded),
      },
    },
  },
}
