// The graft's write, reads and slice, which the shell mounts: an
// expense's project, filing it under one from its page, and what each
// project's members spent for it, to bill on.
import { plural, type FormFields, type Slice } from '@cella/org-db'
import { rebillExpense } from './writes.ts'
import { filed, projects, spent } from '../drivers/pg/rebill.ts'
import { contract } from './contract.ts'

export { rebillExpense } from './writes.ts'
export { filed, projects, spent } from '../drivers/pg/rebill.ts'
export { against } from '../drivers/pg/replay.ts'

// Filing an expense posts the project it was spent for.
const filing = { project: { kind: 'text', required: true } } as const satisfies FormFields

export const slice: Slice = {
  name: 'expense-project',
  queries: contract,
  extends: {
    expenses: {
      list: projects,
      item: async (db, id) => (await filed(db, [id]))[0],
      actions: {
        rebill: plural('expense-project:expense:rebill', (form, id) => ({ expense: id ?? '', project: form.get('project') }), rebillExpense, filing),
      },
    },
    projects: { item: async (db, id) => (await spent(db, [id]))[0] },
  },
}
