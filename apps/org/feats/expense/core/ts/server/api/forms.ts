import { minor, type Form } from '@cella/org-db'
import { categories, type Capture } from '../../shared/models/expense.ts'

// What the shell's forms send, read into the handlers' inputs. Amounts are
// typed in the base currency, a comma or a point, and read by string into
// its minor units, never through a float; an expense
// is always the acting member's own.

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
