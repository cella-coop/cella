import type { Query } from '@cella/org-db'

// The queries the grafts joining meeting read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture/grafts.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  calendar: {
    view: 'meeting.calendar',
    by: [],
    columns: ['id', 'circle', 'title', 'at', 'place', 'link', 'scheduled', 'status', 'settled', 'minuted'],
    order: ['id'],
  },
  agenda: {
    view: 'meeting.agenda',
    by: [],
    columns: ['circle', 'id', 'meeting', 'pos', 'title', 'presenter', 'minutes'],
    order: ['meeting', 'pos', 'id'],
  },
  settings: {
    view: 'meeting.settings',
    by: [],
    columns: ['circle', 'quorum', 'adopts'],
    order: ['circle'],
  },
}
