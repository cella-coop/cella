import type { Form, FormFields } from '@cella/org-db'
import { lined, taxed } from '@cella/org-vat'
import { categories, type Act, type Incoming } from '../../shared/models/bill.ts'

// What the shell's forms send, read into the handlers' inputs. A bill's
// lines are typed as an invoice's are, amounts in euros and VAT rates in
// percent, and read by the VAT core library. Each reader's fields are
// declared beside it.

// A bill's fields: its supplier, their reference, the day it was issued
// and the day it is due, a label, its category and its lines and the
// levies stacked on them, the VAT core library's `lined` read by its
// `taxed`.
export const recorded = {
  supplier: { kind: 'text', required: true },
  reference: { kind: 'text', required: true },
  issued: { kind: 'date', required: true },
  due: { kind: 'date' },
  label: { kind: 'text', required: true },
  category: { kind: 'text', required: true, values: categories.map((c) => c.code) },
  ...lined,
} as const satisfies FormFields

export function record(form: Form): Incoming {
  const category = form.get('category')
  if (!categories.some((c) => c.code === category)) {
    throw new Error(`“${category}” is no category of bill`)
  }
  const { lines, stacked } = taxed(form)
  return {
    supplier: form.get('supplier').trim(),
    reference: form.get('reference').trim(),
    issued: form.get('issued'),
    due: form.get('due') || undefined,
    label: form.get('label'),
    category,
    lines,
    ...(stacked.length ? { stacked } : {}),
  }
}

// An approval or a payment reads no field: its record is the bill.
export const acted = {} as const satisfies FormFields

export const act = (bill: string): Act => ({ bill })
