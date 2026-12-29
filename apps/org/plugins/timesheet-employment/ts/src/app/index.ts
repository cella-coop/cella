import { plug, type Tie } from '@cella/org-ui'
import { hoursFor, panels } from '@cella/plugin/timesheet-employment/client'

// A worker's months on their employment: timesheet's `hoursFor`, the
// months timesheet serves on core's people, in employment's `panels`,
// on the worker's Work tab. It holds only the plug (architecture/plugins.md,
// "How a plugin acts").
export const tie: Tie = { name: 'timesheet-employment', plugs: [plug(panels, hoursFor)] }
