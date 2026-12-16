import { lazy, card, page, type ViewHandle } from '@cella/org-ui'
import { status } from '../../../shared/models/status.ts'
import { priorities, statuses, type Page, type Task } from '../../../shared/models/task.ts'
import { intended } from '../../../shared/models/evolve.ts'
import { Body } from '@cella/org-body/app'
import { properties } from '@cella/org-field/models'
import { tasks } from '../collections.ts'

// Its components, each fetched only by a route that draws it.
const Comments = lazy(() => import('../../components/Comments.svelte'))
const Complete = lazy(() => import('../../components/Complete.svelte'))

const taskCard = card(tasks, ['priority', 'due', 'created'])

const taskPage = page<any>(tasks, {
  eyebrow: 'Task',
  title: (t: Page) => t.title,
  subtitle: (t: Task) => t.id,
  properties: (t: Page) => [
    {
      label: 'Status',
      value: t.status,
      kind: 'status',
      states: status,
      edit: {
        kind: 'pick' as const,
        write: 'move',
        field: 'status',
        current: t.status,
        // Done is a completion, which sets its day.
        writes: { done: 'complete' },
        options: statuses.map((s) => ({ value: s, label: s, kind: 'status' as const, states: status })),
      },
    },
    {
      label: 'Priority',
      value: t.priority,
      kind: 'priority',
      edit: {
        kind: 'pick' as const,
        write: 'set',
        field: 'priority',
        extra: [['set', 'priority']],
        current: t.priority,
        options: priorities.map((p) => ({ value: p, label: p, kind: 'priority' as const })),
      },
    },
    { label: 'Due', value: t.due, kind: 'date', edit: { kind: 'date' as const, write: 'set', field: 'due', extra: [['set', 'due']], current: t.due } },
    { label: 'Created', value: t.created, kind: 'date' },
    { label: 'Completed', value: t.completed, kind: 'date' },
    // Its custom fields, core field's engine's, each filled in its
    // popover.
    ...properties(t.fields ?? [], 'fill'),
  ],
  activity: (t: Task) => [...(t.completed ? [{ at: t.completed, text: 'completed' }] : []), { at: t.created, text: 'created' }],
  layout: 'body',
  body: Body,
  comment: Comments,
  actions: Complete,
  // Its forms' writes show their result at once, by its own evolve.
  intends: intended,
})

// Its views by core's specs, which the shell mounts.
export const views: ViewHandle[] = [tasks, taskPage, taskCard]
