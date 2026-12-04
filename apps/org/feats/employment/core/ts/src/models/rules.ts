import { rule, type Day } from '@cella/org-models'
import type { Contract } from './worker.ts'

// Employment's rules, declared once as data (architecture.md, "Rules,
// enforced twice"). Its guards in `core/sql/` are the authority, run by
// the notary; its pg driver lists them and compiles each rule to the
// `WHEN` its guard refuses under, and its conformance test holds the two
// equal, and refusing and allowing alike. A guard judges a write as it
// leaves the worker, so a rule reads that, the payload and the day it is
// written.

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

const hire = 'employment:worker:hire'

// In the order its guard tries them: the first that refuses says why.
export const rules = [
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
