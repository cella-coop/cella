// The graft's writes, POST /api/project-task/<op> once the server exists,
// its reads, and its slice, which the shell mounts.
import { command, plural, type Form, type FormFields, type Slice } from '@cella/org-db'
import { forms } from '@cella/org-task/api'
import { counts, filed, projectOf, tasks, tasksOf } from '../drivers/pg/filing.ts'
import type { File } from '../../shared/models/commands.ts'
import { fileTask, within } from './writes.ts'
import { tasks as imported } from './imports.ts'
import { contract } from './contract.ts'

export { fileTask, within } from './writes.ts'
export { counts, filed, projectOf, tasks, tasksOf } from '../drivers/pg/filing.ts'
export { against } from '../drivers/pg/replay.ts'

// A place a form names: `project` or `project#milestone`.
function placed(form: Form, task: string): File {
  const [project, n] = form.get('place').split('#')
  if (!project) {
    throw new Error('a task is filed under a project')
  }
  return { task, project, milestone: n ? Number(n) : undefined }
}

// What filing a task reads: its place. A task made in a project reads
// task's own fields and the milestone it is made under, its project the
// project's page.
const filing = { place: { kind: 'text', required: true } } as const satisfies FormFields
const created = { ...forms.created, milestone: { kind: 'number' } } as const satisfies FormFields

// Where a task is filed, and filing it; a project's tasks, and a new task
// already in it, its tasks a query the shell serves too; and tasks
// imported, each in the project it names.
export const slice: Slice = {
  name: 'project-task',
  imports: { tasks: imported },
  queries: { tasks, ...contract },
  extends: {
    tasks: {
      list: projectOf,
      item: async (db, id) => (await filed(db, [id]))[0],
      actions: {
        file: plural('project-task:task:file', (form, id) => placed(form, id ?? ''), fileTask, filing),
      },
    },
    projects: {
      list: counts,
      item: async (db, id) => (await tasksOf(db, [id]))[0],
      actions: {
        task: command(
          'task:task:create',
          (form, id) => ({ ...forms.create(form), project: id ?? '', milestone: form.get('milestone') ? Number(form.get('milestone')) : undefined }),
          within,
          created,
        ),
      },
    },
  },
}
