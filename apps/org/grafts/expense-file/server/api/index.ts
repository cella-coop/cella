// The graft's writes, reads and slice, which the shell mounts: a claim
// carrying its receipt, replacing the expense feat's, and on an
// expense's page its receipts and another attached; and a receipt opened
// to whoever approves or reimburses expenses.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { forms as expense } from '@cella/org-expense/api'
import { forms as file } from '@cella/org-file/api'
import { attachExpense, capture } from './writes.ts'
import { counts, receipted, receipts } from '../drivers/pg/receipt.ts'
import { opens } from '../drivers/pg/opens.ts'

export { attachExpense, capture } from './writes.ts'
export { counts, receipts } from '../drivers/pg/receipt.ts'
export { opens } from '../drivers/pg/opens.ts'
export { against } from '../drivers/pg/replay.ts'

// A claim's fields are expense's own and the receipt's file, which a
// claim may carry; an attachment's, the file alone.
const captured = { ...expense.captured, file: { kind: 'file' } } as const satisfies FormFields
const attached = { file: { kind: 'file', required: true } } as const satisfies FormFields

export const slice: Slice = {
  name: 'expense-file',
  extends: {
    expenses: {
      list: receipted,
      item: async (db, id) => ({ receipts: (await receipts(db, [id]))[0] }),
      actions: {
        capture: plural(
          'expense:expense:capture',
          (form, _, deps) => ({
            ...expense.capture(form, deps.actor),
            file: form.file('file') ? file.store(form, 'file', 'expense-receipt', deps.actor) : null,
          }),
          capture,
          captured,
        ),
        attach: plural(
          'expense-file:expense:attach',
          (form, id, deps) => ({ expense: id ?? '', file: file.store(form, 'file', 'expense-receipt', deps.actor) }),
          attachExpense,
          attached,
        ),
      },
    },
    files: { allows: opens },
  },
}
