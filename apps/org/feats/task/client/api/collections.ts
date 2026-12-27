import { lazy, icons, open, within, collection } from '@cella/org-ui'
import { status } from '../../shared/models/status.ts'
import { priorities, type Task } from '../../shared/models/task.ts'

// The feat's collections that other slices extend or list, by their
// handles, which its bindings share and its views mount (architecture/axioms.md,
// "IV. Composition").

const Create = lazy(() => import('../components/Create.svelte'))

// The feat's client side: the tasks as a board by status, on which a card
// dragged between columns is the move, or into Done the completion; a new
// task; and a task's page with its status in its header, its body in
// its content, edited live over core body's session, its threads under
// its Activity, and no tab of its own.
export const tasks = collection('tasks', {
  title: 'Tasks',
  icon: icons.CheckSquare,
  create: Create,
  columns: [
    { key: 'title', label: 'Task', kind: 'title', role: 'title', value: (t: Task) => t.title },
    { key: 'id', label: 'Id', kind: 'mono', role: 'hidden', value: (t: Task) => t.id },
    { key: 'circle', label: 'Circle', kind: 'circle', role: 'hidden', value: (t: Task & { circle?: string }) => t.circle },
    { key: 'priority', label: 'Priority', kind: 'priority', role: 'meta', value: (t: Task) => t.priority },
    { key: 'due', label: 'Due', kind: 'date', role: 'meta', value: (t: Task) => t.due },
    { key: 'status', label: 'Status', kind: 'status', states: status, role: 'meta', value: (t: Task) => t.status },
    { key: 'created', label: 'Created', kind: 'date', role: 'hidden', value: (t: Task) => t.created },
    { key: 'completed', label: 'Completed', kind: 'date', role: 'hidden', value: (t: Task) => t.completed },
  ],
  look: { layout: 'board', by: 'status', lanes: { priority: [...priorities] } },
  shifts: [
    { by: 'status', to: open(status), action: 'move' },
    { by: 'status', to: within(status, 'completed'), action: 'complete' },
  ],
})
