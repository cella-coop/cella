import { fields } from '@cella/org-field/models'

// Task's field socket: a task takes custom fields of these of core's
// types, defined on `tasks` in its circle, core field's, and whoever
// holds edit-task in the task's circle sets their values.
export const socket = fields('tasks', ['text', 'number', 'money', 'date'], 'edit-task')
