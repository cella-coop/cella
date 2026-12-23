import type { Query } from '@cella/org-db'

// Each expense its reader reads, its id, its circle, whose it is and
// its status, as the view `expense.readable` reads it: a query the shell
// serves, and what a command loads one by.
export const readable: Query = {
  view: 'expense.readable',
  by: ['id'],
  columns: ['id', 'circle', 'member', 'status'],
  order: [],
}
