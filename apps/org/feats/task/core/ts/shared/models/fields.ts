import { fields } from '@cella/org-field/models'

// Task's field socket: a task takes custom fields of these of core's
// types, defined on `tasks` in its circle, core field's.
export const socket = fields('tasks', ['text', 'number', 'money', 'date'])
