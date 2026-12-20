import { minutes as typedMinutes, type Db, type Form, type FormFields } from '@cella/org-db'
import type { Correct, Log, Period } from '../../shared/models/timesheet.ts'

// What the shell's forms send, read into the handlers' inputs. Hours are
// typed as a decimal, a comma or a point, and sent in whole minutes; time
// is always the acting member's own, worked for the circle the form
// names, the root's where it names none. Each reader's fields are
// declared beside it.

export function minutes(typed: string): number {
  const n = within(typed)
  if (n <= 0) {
    throw new Error(`“${typed}” is not a number of hours in a day`)
  }
  return n
}

// Hours typed, read by string into whole minutes by core's `minutes`, past
// two decimals refused, none to a whole day.
function within(typed: string): number {
  let n: number
  try {
    n = typedMinutes(typed.trim())
  } catch {
    throw new Error(`“${typed}” is not a number of hours in a day`)
  }
  if (n > 24 * 60) {
    throw new Error(`“${typed}” is not a number of hours in a day`)
  }
  return n
}

// An entry's fields: its day and hours, whether it is billable or
// internal, a note and the circle it was worked for.
export const logged = {
  day: { kind: 'date', required: true },
  hours: { kind: 'number', required: true },
  billable: { kind: 'text' },
  note: { kind: 'text' },
  circle: { kind: 'text' },
} as const satisfies FormFields

export const log = (form: Form, member: string): Log => ({
  member,
  day: form.get('day'),
  minutes: minutes(form.get('hours')),
  billable: form.get('billable') !== 'internal',
  note: form.get('note') || undefined,
  circle: form.get('circle') || undefined,
})

// The month a person's page acts on, as a row of their months keys it:
// its month and its circle, `YYYY-MM/<circle>`.
export const months = { month: { kind: 'text', required: true } } as const satisfies FormFields

export function month(form: Form, person: string | undefined): Period {
  const named = /^(\d{4}-\d{2})\/(.+)$/.exec(form.get('month'))
  if (!person || !named) {
    throw new Error('a timesheet is a person’s month in a circle, YYYY-MM/<circle>')
  }
  return { member: person, month: named[1], circle: named[2] }
}

// The period an entry's page acts on: its member's month in its circle,
// read from the entry, from no field.
export const recorded = {} as const satisfies FormFields

export async function period(db: Db, entry: string | undefined): Promise<Period> {
  const { rows } = await db.query<Period>(
    'SELECT member, timesheet.month_of(day) AS month, circle FROM timesheet.entry WHERE id::text = $1',
    [entry ?? ''],
  )
  if (!rows[0]) {
    throw new Error(`no entry ${entry}`)
  }
  return rows[0]
}

// A correction from an entry's page: the hours it comes down to, none
// where the time was never worked.
export const corrected = { hours: { kind: 'number', required: true } } as const satisfies FormFields

export function correct(form: Form, entry: string | undefined): Correct {
  const typed = form.get('hours').trim()
  if (!entry) {
    throw new Error(`“${typed}” is not a number of hours in a day`)
  }
  return { entry, minutes: within(typed) }
}
