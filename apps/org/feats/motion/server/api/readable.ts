import type { Query } from '@cella/org-db'

// Each motion its reader reads, its id, its circle and its title,
// as the view `motion.readable` reads it: a query the shell serves,
// and what a command loads one by.
export const readable: Query = {
  view: 'motion.readable',
  by: ['id'],
  columns: ['id', 'circle', 'title'],
  order: [],
}
