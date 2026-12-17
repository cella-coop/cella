import type { Query } from '@cella/org-db'

// The queries the grafts joining proposal read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  filed: {
    view: 'proposal.filed',
    by: [],
    columns: ['circle', 'id', 'title', 'joint', 'state', 'created', 'opened', 'ended', 'motion', 'adopted', 'body'],
    order: ['id'],
  },
  revisions: {
    view: 'proposal.revisions',
    by: [],
    columns: ['circle', 'proposal', 'n', 'id', 'revised', 'note', 'snapshot', 'canonical', 'hash'],
    order: ['proposal', 'n'],
  },
  latest: {
    view: 'proposal.latest',
    by: [],
    columns: ['proposal', 'n', 'id', 'revised', 'hash'],
    order: ['proposal'],
  },
}
