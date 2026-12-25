import { minor, type Form, type FormFields } from '@cella/org-db'
import { levied, levying } from '@cella/org-vat'
import { categories, type Capture, type Update } from '../../shared/models/expense.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it. Amounts are typed in the base
// currency, a comma or a point, and read by string into its minor units,
// never through a float; an expense is always the acting member's own.
// Each levy the build's jurisdiction stacks on its VAT is typed by its
// tax in a field of its own, named by its key (`qst`), the VAT core
// library's `levying`; one left empty is left out.

export const captured = {
  day: { kind: 'date', required: true },
  label: { kind: 'text', required: true },
  category: { kind: 'text', required: true, values: categories.map((c) => c.code) },
  net: { kind: 'money', required: true, currency: 'base' },
  vat: { kind: 'money', currency: 'base' },
  ...levying,
  receipt: { kind: 'text' },
} as const satisfies FormFields

// What a claim's form holds, a new claim's and an edit's alike.
function claimed(form: Form): Omit<Capture, 'member'> {
  const category = form.get('category')
  if (!categories.some((c) => c.code === category)) {
    throw new Error(`“${category}” is no category of expense`)
  }
  const vat = form.get('vat').trim()
  const levies = levied(form)
  return {
    day: form.get('day'),
    label: form.get('label'),
    category,
    net: minor(form.get('net')),
    vat: vat && !/^[\s0.,]*$/.test(vat) ? minor(vat) : null,
    ...(levies.length ? { levies } : {}),
    receipt: form.get('receipt').trim() || null,
  }
}

export function capture(form: Form, member: string): Capture {
  return { member, ...claimed(form) }
}

// An edit of a draft sends the claim's fields, every one as the draft is
// to hold it: its record is the expense, and its claimant, circle and
// currency stay the claim's.
export const updated = captured

export function update(form: Form, expense: string): Update {
  return { expense, ...claimed(form) }
}

// A submit or a refusal reads no field: its record is the expense.
export const recorded = {} as const satisfies FormFields
