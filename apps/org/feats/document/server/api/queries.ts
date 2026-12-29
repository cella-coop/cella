import type { Query } from '@cella/org-db'

// The queries the grafts joining document read it through, each a view of
// `server/drivers/pg/` reading as its reader, never its tables: a graft's
// read shows a record only to whoever reads it (architecture/grafts.md,
// "Permission propagation").
export const queries: Record<string, Query> = {
  written: {
    view: 'document.written',
    by: [],
    columns: ['circle', 'id', 'title', 'embeds'],
    order: ['id'],
  },
  versions: {
    view: 'document.versions',
    by: [],
    columns: ['circle', 'id', 'document', 'n', 'saved', 'snapshot', 'canonical', 'hash', 'plain', 'frontier', 'vv'],
    order: ['document', 'n'],
  },
  adopted: {
    view: 'document.adopted',
    by: [],
    columns: ['document', 'version', 'adopted', 'receipt'],
    order: ['document'],
  },
  adoptions: {
    view: 'document.adoptions',
    by: [],
    columns: ['circle', 'n', 'receipt', 'document', 'version', 'base', 'adopted'],
    order: ['document', 'receipt', 'n'],
  },
  generating: {
    view: 'document.generating',
    by: [],
    columns: ['document', 'circle', 'template'],
    order: ['document'],
  },
}
