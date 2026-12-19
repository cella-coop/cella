import type { Form, FormFields } from '@cella/org-db'
import type { Add, Move, Remove, Schedule } from '../../shared/models/meeting.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it.

// A meeting's fields: its circle, title, day and time, and where it is
// held, a place, a link or both.
export const scheduled = {
  circle: { kind: 'text', required: true },
  title: { kind: 'text', required: true },
  day: { kind: 'date', required: true },
  time: { kind: 'text', required: true },
  place: { kind: 'text' },
  link: { kind: 'text' },
} as const satisfies FormFields

export const schedule = (form: Form): Schedule => ({
  circle: form.get('circle'),
  title: form.get('title'),
  day: form.get('day'),
  time: form.get('time'),
  place: form.get('place') || undefined,
  link: form.get('link') || undefined,
})

const minutes = (typed: string): number | undefined => {
  if (!typed.trim()) {
    return undefined
  }
  const n = Number(typed)
  if (!Number.isInteger(n) || n <= 0) {
    throw new Error(`“${typed}” is not a number of minutes`)
  }
  return n
}

// An agenda item's fields: its title, who presents it and how many
// minutes it is given.
export const added = { title: { kind: 'text', required: true }, presenter: { kind: 'text' }, minutes: { kind: 'number' } } as const satisfies FormFields

export const add = (form: Form, meeting: string): Add => ({
  meeting,
  title: form.get('title'),
  presenter: form.get('presenter') || undefined,
  minutes: minutes(form.get('minutes')),
})

// The agenda's drop posts the item and the index it lands at.
export const moved = { item: { kind: 'number', required: true }, to: { kind: 'number', required: true } } as const satisfies FormFields

export const move = (form: Form, meeting: string): Move => ({ meeting, item: Number(form.get('item')), to: Number(form.get('to')) })

export const removed = { item: { kind: 'number', required: true } } as const satisfies FormFields

export const remove = (form: Form, meeting: string): Remove => ({ meeting, item: Number(form.get('item')) })

// Holding, cancelling and minuting a meeting read no field: its record is
// the meeting.
export const recorded = {} as const satisfies FormFields
