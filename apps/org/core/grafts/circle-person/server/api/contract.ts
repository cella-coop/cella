import type { Query } from '@cella/org-db'

// The query circle-person serves: each agent's mandate as its reader
// reads it, by agent, with the verdict date it is read on, which `cella
// mcp` reads to renew its agent's before it ends (architecture.md,
// "Queries in SQL").
export const contract: Record<string, Query> = {
  mandates: {
    view: 'circle_person.agent_mandates',
    by: ['agent'],
    columns: ['agent', 'circle', 'scope', 'term', 'until', 'revoked', 'today'],
    order: ['agent'],
  },
}
