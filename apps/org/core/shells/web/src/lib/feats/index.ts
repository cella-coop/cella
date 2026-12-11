import type { App, Tie } from '@cella/org-ui'
import { tie as timesheetEmployment } from '@cella/org-plugin-timesheet-employment/app'
import { installed } from './registry.ts'

// The client sides above core, matching the server's (`server/feats/`) by
// name: each installed feat's views and pages and each graft's
// extensions, as the registry `cella registry` writes from the coop's
// `app.toml` holds them, and the root's own: the cards of the work
// collections, whose fields come from several grafts no one graft may
// name together.
const root: App = {
  name: 'org',
  extends: {
    projects: { look: { cards: ['contact', 'progress', 'budget', 'used'] } },
    tasks: { look: { cards: ['priority', 'due', 'assigned', 'project'] } },
  },
}

export const feats: App[] = [...installed, root]

// The plugins' client sides, each its plugs into its host's sockets,
// which the root's layout hands down (architecture.md, "How a plugin
// acts").
export const plugins: readonly Tie[] = Object.freeze([timesheetEmployment])
