import type { Query } from '@cella/org-db'

// Each project its reader reads, its id, its circle and the day it was
// archived, as the view `project.readable` reads it: a query the shell
// serves, and what a command loads one by.
export const readable: Query = {
  view: 'project.readable',
  by: ['id'],
  columns: ['id', 'circle', 'archived'],
  order: [],
}
