import { minor, type Form, type FormFields } from '@cella/org-db'
import { categories, type Capture } from '../../shared/models/expense.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it. Amounts are typed in the base
// currency, a comma or a point, and read by string into its minor units,
// never through a float; an expense is always the acting member's own.

export const captured = {
  day: { kind: 'date', required: true },
  label: { kind: 'text', required: true },
  category: { kind: 'text', required: true, values: categories.map((c) => c.code) },
  net: { kind: 'money', required: true, currency: 'base' },
  vat: { kind: 'money', currency: 'base' },
  receipt: { kind: 'text' },
} as const satisfies FormFields

export function capture(form: Form, member: string): Capture {
  const category = form.get('category')
  if (!categories.some((c) => c.code === category)) {
    throw new Error(`“${category}” is no category of expense`)
  }
  const vat = form.get('vat').trim()
  return {
    member,
    day: form.get('day'),
    label: form.get('label'),
    category,
    net: minor(form.get('net')),
    vat: vat && !/^[\s0.,]*$/.test(vat) ? minor(vat) : null,
    receipt: form.get('receipt').trim() || null,
  }
}

// A submit or a refusal reads no field: its record is the expense.
export const recorded = {} as const satisfies FormFields
