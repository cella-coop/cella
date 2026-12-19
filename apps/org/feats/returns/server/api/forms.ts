import { minor, hundredths, type Form, type FormFields } from '@cella/org-db'
import type { Draft } from '../../shared/models/distribution.ts'

// What the shell's drafting forms send, read into the handlers' inputs: a
// year, amounts read by string into the base currency's minor units, and
// percents in hundredths; a percent left empty is none. Each reader's
// fields are declared beside it.

const year = (typed: string) => {
  const n = Number(typed.trim())
  if (!Number.isInteger(n) || n < 1900 || n > 9999) {
    throw new Error(`“${typed}” is not a year`)
  }
  return n
}

const percent = (typed: string) => (typed.trim() ? hundredths(typed) : 0)

// A draft's fields: its year, the surplus it distributes in the base
// currency, and the percents of it to work, the legal reserve,
// development and interest on capital.
export const drafted = {
  year: { kind: 'number', required: true },
  surplus: { kind: 'money', required: true, currency: 'base' },
  work: { kind: 'number' },
  legal: { kind: 'number' },
  development: { kind: 'number' },
  interest: { kind: 'number' },
} as const satisfies FormFields

export const draft = (form: Form): Draft => ({
  year: year(form.get('year')),
  surplus: minor(form.get('surplus')),
  work: percent(form.get('work')),
  legal: percent(form.get('legal')),
  development: percent(form.get('development')),
  interest: percent(form.get('interest')),
})

// An approval's field: the motion that decided the distribution.
export const approved = { motion: { kind: 'text', required: true } } as const satisfies FormFields
