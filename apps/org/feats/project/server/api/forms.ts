import { minor, type Form, type FormFields } from '@cella/org-db'
import type { Add, Budget, Complete, Create, Icon } from '../../shared/models/project.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it. Amounts are typed in the base
// currency and read by string into its minor units.

// A new project's fields: its title, and the circle it is filed under,
// its summary and the day it is due, if the form names them.
export const created = {
  title: { kind: 'text', required: true },
  circle: { kind: 'text' },
  summary: { kind: 'text' },
  due: { kind: 'date' },
} as const satisfies FormFields

export const create = (form: Form): Create => ({
  title: form.get('title'),
  circle: form.get('circle') || undefined,
  summary: form.get('summary') || undefined,
  due: form.get('due') || undefined,
})

// A milestone's fields: its title and, if it has one, the day it is due.
export const added = { title: { kind: 'text', required: true }, due: { kind: 'date' } } as const satisfies FormFields

export const add = (form: Form, project: string): Add => ({ project, title: form.get('title'), due: form.get('due') || undefined })

// Completing a milestone posts its number.
export const completed = { n: { kind: 'number', required: true } } as const satisfies FormFields

export const complete = (form: Form, project: string): Complete => ({ project, n: Number(form.get('n')) })

// A budget posts its amount, typed in the base currency.
export const budgeted = { amount: { kind: 'money', required: true, currency: 'base' } } as const satisfies FormFields

export const budget = (form: Form, project: string): Budget => ({ project, amount: minor(form.get('amount')) })

// A picker's own icon, or none: its "none" choice sends an empty string.
export const iconed = { icon: { kind: 'text' } } as const satisfies FormFields

export const icon = (form: Form, project: string): Icon => ({ project, icon: form.get('icon') || null })

// Archiving a project reads no field: its record is the project.
export const recorded = {} as const satisfies FormFields
