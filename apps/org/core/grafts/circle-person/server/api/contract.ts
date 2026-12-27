import type { Query } from '@cella/org-db'

// The queries circle-person serves: each agent's mandate as its reader
// reads it, by agent, with the verdict date it is read on, which `cella
// mcp` reads to renew its agent's before it ends (architecture/package.md,
// "Queries in SQL").
export const contract: Record<string, Query> = {
  mandates: {
    view: 'circle_person.agent_mandates',
    by: ['agent'],
    columns: ['agent', 'circle', 'scope', 'term', 'until', 'revoked', 'today'],
    order: ['agent'],
  },
  // Each support mandate as its reader reads it, by circle, with the
  // verdict date it is read on: its circle's readers', and its holder's own.
  supports: {
    view: 'circle_person.support_mandates',
    by: ['circle'],
    columns: ['person', 'circle', 'role', 'organisation', 'granted', 'until', 'revoked', 'today'],
    order: ['circle', 'role', 'person'],
  },
}
