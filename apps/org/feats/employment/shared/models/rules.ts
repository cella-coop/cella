import { rule, type Day, type Declared } from '@cella/org-models'
import type { Contract } from './worker.ts'

// Employment's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `server/drivers/pg/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the worker, so a rule reads that, the payload and the day it is
// written. Each rule refuses in the words its guard says, its reason and
// its fix, each `{field}` the value it read.

// What `employment.hires` judges: the worker the payload names, as the
// write leaves them, every field null where there is none, and the
// contract the payload names.
export interface Hiring {
  address: string | null
  hired: Day | null
  contract: Contract | null
  start: Day | null
  until: Day | null
  minutes: number | null
  namedContract: Contract | null
  namedStart: Day | null
  namedUntil: Day | null
  namedMinutes: number | null
  today: Day
}

// What `employment.carries` judges: the first device's key the payload
// names, null where it names none, and the device by its key's first 16
// digits, as a refusal names it.
export interface Carrying {
  key: string | null
  device: string | null
}

const hire = 'employment:worker:hire'

// Two guards judge a hire, `hires` and `carries`, each naming its own
// rules, in the order it tries them: the first that refuses says why.
export const hires: Declared[] = [
  rule<Hiring>({
    on: hire,
    when: (s) => s.address.exists().and(s.hired.eq(s.today)),
    refuse: { reason: 'the write did not hire the worker', fix: 'Hire them today, as a new worker.' },
  }),
  rule<Hiring>({
    on: hire,
    when: (s) =>
      s.contract
        .eq(s.namedContract)
        .and(s.start.eq(s.namedStart))
        .and(s.until.eq(s.namedUntil))
        .and(s.minutes.eq(s.namedMinutes)),
    refuse: { reason: 'the worker\'s contract is not what the write names', fix: 'Hire them on the contract the write names.' },
  }),
]

// `carries`': the hire names its worker's first device, and enrolled it.
export const carries: Declared[] = [
  rule<Carrying>({
    on: hire,
    when: (s) => s.key.exists(),
    refuse: { reason: 'the worker is hired with no first device', fix: 'Hire them with the key of their first device.' },
  }),
  rule({
    on: hire,
    sqlOnly: 'another slice\'s record: the device core person enrolled by this hire, under the worker\'s address on the day',
    refuse: { reason: 'the worker\'s first device, {device}, was not enrolled by this hire', fix: 'Enrol the device in the hire\'s own write.' },
  }),
]

// Every rule of employment's guards.
export const rules: Declared[] = [...hires, ...carries]
