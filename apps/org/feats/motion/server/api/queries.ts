import type { Query } from '@cella/org-db'

// The queries the grafts joining motion read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture/grafts.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  docket: {
    view: 'motion.docket',
    by: [],
    columns: ['id', 'circle', 'author', 'proposer', 'title', 'method', 'proposed', 'deadline', 'body', 'closed', 'cutoff', 'procedure', 'ballot'],
    order: ['id'],
  },
  actions: {
    view: 'motion.actions',
    by: [],
    columns: ['circle', 'motion', 'n', 'kind', 'args', 'option', 'runs'],
    order: ['motion', 'n'],
  },
  options: {
    view: 'motion.options',
    by: [],
    columns: ['circle', 'motion', 'n', 'text', 'link', 'version', 'hash', 'attachment'],
    order: ['motion', 'n'],
  },
  messages: {
    view: 'motion.messages',
    by: [],
    columns: ['circle', 'receipt', 'motion', 'member', 'reply', 'body', 'mentions', 'links', 'at'],
    order: ['receipt'],
  },
  followed: {
    view: 'motion.followed',
    by: [],
    columns: ['id', 'label', 'method', 'share_num', 'share_den', 'quorum_num', 'quorum_den', 'policy', 'ballot'],
    order: ['id'],
  },
  votes: {
    view: 'motion.votes',
    by: [],
    columns: ['circle', 'receipt', 'motion', 'member', 'stance', 'at'],
    order: ['receipt'],
  },
  rolls: {
    view: 'motion.rolls',
    by: [],
    columns: ['circle', 'motion', 'member', 'veto'],
    order: ['motion', 'member'],
  },
  tallied: {
    view: 'motion.tallied',
    by: [],
    columns: ['circle', 'motion', 'member'],
    order: ['motion', 'member'],
  },
}
