import type { App } from '@cella/org-ui'
import type { Assigned } from '../../../shared/models/assignment.ts'
import { extend, mounted } from '@cella/org-ui'
import { tasks } from '@cella/org-task/bindings'

// The graft's client side: who does each task, a column a board may group
// by, and by address the column a member's page jumps to their tasks by,
// in its Related; giving a task to someone on its page, the assignee set
// by a popover on its property, one its reader cannot read Restricted.
export const app: App = mounted('membership-task', [], [
  extend(tasks, {
    columns: [
      // A person, by the address they sign with, shown as their chip and
      // grouped as a person; one its reader cannot read, who has no
      // address, by the name `assignees` gives them, Restricted.
      { key: 'assigned', label: 'Assignee', kind: 'person', role: 'meta', value: (r: { assigned?: string | null; assignee?: string }) => r.assigned ?? r.assignee },
    ],
    page: {
      properties: (a: Assigned) => [
        {
          label: 'Assignee',
          // A member its reader cannot read: Restricted, a word and no
          // person's chip, linking nowhere.
          value: a.assignee ? (a.assignee.address ?? 'Restricted') : null,
          kind: a.assignee && a.assignee.address === null ? ('text' as const) : ('person' as const),
          href: a.assignee?.address ? `/people/${a.assignee.address}` : undefined,
          edit: {
            kind: 'pick' as const,
            write: 'assign',
            field: 'member',
            current: a.assignee?.address ?? '',
            none: 'No one',
            options: a.members.map((m) => ({ value: m.address, label: m.name, who: m.name })),
          },
        },
      ],
    },
  }),
])
