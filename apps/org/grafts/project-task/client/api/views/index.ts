import { mounted, extend, lazy, icons, open, type App } from '@cella/org-ui'
import { status } from '@cella/org-task/models'
import type { Filed, Tasks as Listed } from '../../../shared/models/filing.ts'
import { projects, projectsTabs } from '@cella/org-project/bindings'
import { tasks } from '@cella/org-task/bindings'

// Its components, each fetched only by a route that draws it.
const Tasks = lazy(() => import('../../components/Tasks.svelte'))

// The graft's client side: each task's project, a column a board may group
// by, and filing a task by a popover on its property; on a project's page, the
// Tasks tab its owner gives it, the tasks collection scoped to the project,
// its board, filters and grouping as on its page, a list long enough to
// crowd the overview, with a new task already in the project under it.
export const app: App = mounted('project-task', [], [
  extend(tasks, {
    columns: [
      { key: 'project', label: 'Project', kind: 'badge', role: 'hidden', record: projects.name, value: (r: { project?: string }) => r.project },
      { key: 'project_id', label: 'Project id', kind: 'mono', role: 'hidden', of: projects.name, value: (r: { project_id?: string }) => r.project_id },
    ],
    // A kanban by status, a swimlane for each project a task is filed
    // in (the operator, 20 Nov); one in no project gathers under none.
    look: { layout: 'board', columns: 'status', by: 'project' },
    page: {
      properties: (f: Filed) => [
        {
          label: 'Project',
          value: f.place?.title ?? null,
          href: f.place ? `/projects/${f.place.project}` : undefined,
          edit: {
            kind: 'pick' as const,
            write: 'file',
            field: 'place',
            current: f.place ? (f.place.milestone ? `${f.place.project}#${f.place.milestone}` : f.place.project) : '',
            options: f.options,
          },
        },
        ...(f.place?.phase ? [{ label: 'Milestone', value: f.place.phase, glyph: icons.Flag, lead: 'milestone' }] : []),
      ],
      related: (f: Filed) => (f.place ? [{ label: f.place.title, sub: 'project', href: `/projects/${f.place.project}` }] : []),
    },
  }),
  extend(projects, {
    columns: [{ key: 'tasks', label: 'Tasks done', role: 'hidden', value: (r: { tasks: string }) => r.tasks }],
    page: {
      // The work left, where any is: its tasks in an open state.
      figures: (t: Listed) => {
        const left = t.tasks.filter((x) => x.status !== null && (open(status) as string[]).includes(x.status)).length
        return left ? [{ label: 'Tasks open', value: left, kind: 'number' }] : []
      },
      // A task filed under it that its reader cannot read, as a Ref they
      // cannot read shows: Restricted, a task, linking nowhere.
      related: (t: Listed) => t.tasks.filter((x) => x.id === null).map(() => ({ label: 'Restricted', sub: 'task' })),
      scoped: [{ tab: projectsTabs.tasks, collection: tasks }],
      blocks: [{ tab: projectsTabs.tasks, block: Tasks }],
    },
  }),
])
