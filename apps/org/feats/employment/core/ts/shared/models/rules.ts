import { rule, type Day, type Declared } from '@cella/org-models'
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

// What `employment.carries` judges: the first device's key the payload
// names, null where it names none.
export interface Carrying {
  key: string | null
}

// What `employment.attaches` judges: the worker the payload names, and
// the attachment it names, tying its blob to the worker's record, as the
// write leaves them, each null where there is none.
export interface Attaching {
  worker: string | null
  attached: string | null
}

const hire = 'employment:worker:hire'
const attach = 'employment:worker:attach'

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
    refuse: { reason: 'the worker\'s first device was not enrolled by this hire', fix: 'Enrol the device in the hire\'s own write.' },
  }),
]

// `attaches`': the worker is one the coop employs, and the write attached
// its blob to their record; that the blob was uploaded by this write, of
// class payroll, about the worker, is core blob's own check, which the
// guard calls: that rule is SQL's alone.
export const attaches: Declared[] = [
  rule<Attaching>({
    on: attach,
    when: (s) => s.worker.exists(),
    refuse: { reason: 'no such worker', fix: 'Name a worker the coop employs.' },
  }),
  rule<Attaching>({
    on: attach,
    when: (s) => s.attached.exists(),
    refuse: { reason: 'the record is not attached to the worker', fix: 'Attach it to their record with this write.' },
  }),
  rule({
    on: attach,
    sqlOnly: 'core blob\'s check, blob.stored, its ELSE: the blob was uploaded by this write, of class payroll, about the worker',
    refuse: { reason: 'the record was not uploaded by this write as the worker\'s payroll record', fix: 'Upload it with this write, of class payroll, about the worker.' },
  }),
]

// Every rule of employment's guards.
export const rules: Declared[] = [...hires, ...carries, ...attaches]
