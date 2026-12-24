import { base, minor, type Form, type FormFields } from '@cella/org-db'
import { lined, taxed } from '@cella/org-vat'
import type { Destination, Issue, Payment, Send, Void } from '../../shared/models/invoice.ts'

// What the shell's forms send, read into the handlers' inputs, each
// reader's fields declared beside it. Amounts are typed in the base
// currency and read by string into its minor units, VAT rates typed in
// percent to the thousandth and sent in thousandths; a line repeats its
// fields once per line, in order, read by the VAT core library as a
// bill's are.

// An invoice's fields: its series, whom it bills and at what address, a
// label, the day it is due, its lines and the levies stacked on them, the
// VAT core library's `lined` read by its `taxed`, and
// where the sale is delivered, its street, city and ZIP code, where the
// coop's data taxes a sale at its destination (index.md, "Sales tax").
export const issued = {
  series: { kind: 'text' },
  bill_to: { kind: 'text', required: true },
  bill_address: { kind: 'text', required: true },
  label: { kind: 'text', required: true },
  due: { kind: 'date' },
  ...lined,
  destination_street: { kind: 'text' },
  destination_city: { kind: 'text' },
  destination_zip: { kind: 'text' },
} as const satisfies FormFields

// The destination a form types, none where it types none of it: the lines
// its sales tax falls on are those whose rate is left empty, numbered from
// 1 as the VAT core library's `lines` keeps them, a line without a
// description dropped.
function destination(form: Form): Destination | undefined {
  const [street, city, zip] = ['destination_street', 'destination_city', 'destination_zip'].map((f) => form.get(f).trim())
  if (!street && !city && !zip) {
    return undefined
  }
  const rates = form.all('vat_rate')
  const taxed = form
    .all('description')
    .flatMap((d, i) => (d.trim() ? [!rates[i]?.trim()] : []))
    .flatMap((empty, n) => (empty ? [n + 1] : []))
  return { street, city, zip, taxed }
}

export const issue = (form: Form): Issue => {
  const at = destination(form)
  const { lines, stacked } = taxed(form)
  return {
    series: form.get('series'),
    bill_to: form.get('bill_to'),
    bill_address: form.get('bill_address').replace(/\r\n?/g, '\n'),
    label: form.get('label'),
    due: form.get('due') || undefined,
    lines,
    ...(stacked.length ? { stacked } : {}),
    ...(at ? { destination: at } : {}),
  }
}

// A payment's fields: the day the bank received it, its amount in the
// base currency, how it was paid and the bank's reference.
export const paid = {
  at: { kind: 'date', required: true },
  amount: { kind: 'money', required: true, currency: 'base' },
  method: { kind: 'text' },
  reference: { kind: 'text', required: true },
} as const satisfies FormFields

export const payment = (form: Form, invoice: string): Payment => ({
  invoice,
  at: form.get('at'),
  amount: minor(form.get('amount'), base, false),
  method: form.get('method') || undefined,
  reference: form.get('reference'),
})

// A void's field: why the invoice is voided.
export const voided = { reason: { kind: 'text', required: true } } as const satisfies FormFields

export const voiding = (form: Form, invoice: string): Void => ({ invoice, reason: form.get('reason') })

// Sending reads no field: its record is the invoice.
export const sent = {} as const satisfies FormFields

export const sending = (invoice: string): Send => ({ invoice })
