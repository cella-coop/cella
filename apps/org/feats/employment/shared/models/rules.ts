import { rule, type Day, type Declared } from '@cella/org-models'
import type { Contract } from './worker.ts'

// Employment's rules, declared once as data (architecture/record-changes.md, "Rules,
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
  // The working circle the payload names, null where it names none.
  working: string | null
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

// A hire names the circle its worker works in, which is not the root
// circle, whose members are the membership feat's: core circle's record,
// which the hire's handler refuses in these words before it writes.
export const unworked = rule({
  on: hire,
  sqlOnly: 'core circle\'s record: the root circle, whose members are the membership feat\'s',
  refuse: { reason: 'the worker is hired into no working circle', fix: 'Name the circle they work in, which is not the root circle.' },
})

// A hire's working circle is one the scope holds: core circle's record,
// which the hire's handler refuses in these words before it writes,
// since a circle membership of a circle core lacks gives its worker
// nothing granted to that circle's members.
export const uncircled = rule({
  on: hire,
  sqlOnly: 'core circle\'s record: the circles the scope holds',
  refuse: { reason: 'the scope holds no circle {working}', fix: 'Name a circle the scope holds as the one they work in.' },
})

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
  unworked,
  uncircled,
  rule({
    on: hire,
    sqlOnly: 'core circle\'s record: the circle membership core\'s published write made by this hire, from the day',
    refuse: { reason: 'the write did not make the worker a member of {working}', fix: 'Make them a member of the circle they work in, in the hire\'s own write.' },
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

// What `employment.ends` judges: the worker the payload names, as the
// leaving leaves them, every field null where there is none, and the
// last day the payload names.
export interface Ending {
  address: string | null
  hired: Day | null
  until: Day | null
  namedUntil: Day | null
  today: Day
}

const end = 'employment:worker:end'

// `ends`': the leaving set the last day it names, on or after the hire
// and on or after its own day, since the days before were judged under
// the employment that held then, which a leaving never rewrites; and
// it ended the circle membership the hire gave by the day after it.
export const ends: Declared[] = [
  rule<Ending>({
    on: end,
    when: (s) => s.address.exists().and(s.until.eq(s.namedUntil)),
    refuse: { reason: 'the write did not end the contract on the day it names', fix: 'End it on the day the write names.' },
  }),
  rule<Ending>({
    on: end,
    when: (s) => s.until.ge(s.hired),
    refuse: { reason: 'the last day, {until}, is before the hire was recorded on {hired}', fix: 'Name a last day on or after it.' },
  }),
  rule<Ending>({
    on: end,
    when: (s) => s.until.ge(s.today),
    refuse: { reason: 'the last day, {until}, is before the leaving\'s own day, {today}', fix: 'Name {today} or a later day, and correct what was logged or claimed before it by those records\' own commands.' },
  }),
  rule({
    on: end,
    sqlOnly: 'core circle\'s record: the circle membership the hire gave, by its seat',
    refuse: { reason: 'the circle membership from the hire runs past the day after the last', fix: 'End it in the leaving\'s own write.' },
  }),
]

// Every rule of employment's guards.
export const rules: Declared[] = [...hires, ...carries, ...ends]
