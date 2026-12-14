import { minor, hundredths, type Form } from '@cella/org-db'
import type { Draft } from '../../shared/models/distribution.ts'

// What the shell's drafting forms send, read into the handlers' inputs: a
// year, amounts read by string into the base currency's minor units, and
// percents in hundredths; a percent left empty is none.

const year = (typed: string) => {
  const n = Number(typed.trim())
  if (!Number.isInteger(n) || n < 1900 || n > 9999) {
    throw new Error(`“${typed}” is not a year`)
  }
  return n
}

const percent = (typed: string) => (typed.trim() ? hundredths(typed) : 0)

export const draft = (form: Form): Draft => ({
  year: year(form.get('year')),
  surplus: minor(form.get('surplus')),
  work: percent(form.get('work')),
  legal: percent(form.get('legal')),
  development: percent(form.get('development')),
  interest: percent(form.get('interest')),
})
