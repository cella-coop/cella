import type { Query } from '@cella/org-db'

// The queries the grafts joining membership read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture/grafts.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  roster: {
    view: 'membership.roster',
    by: [],
    columns: ['circle', 'address', 'status', 'since', 'shares', 'invited', 'applied', 'suspended', 'reinstated', 'exited', 'exit'],
    order: ['address'],
  },
  // The reader's own powers on the verdict date, as their Powers tab lists
  // them, which a client with no page reads to show only the commands its
  // person may make (architecture/shells.md, "User commands").
  powers: {
    view: 'membership.powers',
    by: [],
    columns: ['id', 'power', 'mandate', 'circle', 'circle_name', 'role', 'role_name', 'tenure', 'since', 'until', 'limit_minor', 'budget_minor', 'per', 'scope', 'scope_name', 'right_kind'],
    order: ['power', 'id'],
  },
}
