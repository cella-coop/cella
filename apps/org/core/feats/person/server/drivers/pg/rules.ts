import type { Columns, Guard } from '@cella/org-db'
import type { Disclosing, Enrolling, Forgetting, Profiling, Revoking } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in person's guards (`server/drivers/pg/`): the
// payload as `p`, the person as `x`, the device as `d`, a device the
// payload names by the first 16 characters of its key, and the notary's
// actor, device and verdict date. The actor is never null while the
// notary runs a guard, and a column never null once its record is there,
// which a rule before it holds, compares with `=`. The device that signed
// a write is null for an effect, and a first device names none that
// enrolled it.

const profiled: Columns<Profiling> = {
  person: { sql: 'x.address', notNull: true },
  actor: { sql: 'cella.actor()', notNull: true },
}

const disclosed: Columns<Disclosing> = {
  person: { sql: 'p.person' },
  actor: { sql: 'cella.actor()', notNull: true },
}

const forgot: Columns<Forgetting> = {
  subject: { sql: 'p.subject' },
  actor: { sql: 'cella.actor()', notNull: true },
}

const enrolled: Columns<Enrolling> = {
  address: { sql: 'p.address' },
  named: { sql: 'left(p.key, 16)' },
  key: { sql: 'd.key' },
  holder: { sql: 'd.address', notNull: true },
  enrolled: { sql: 'd.enrolled', notNull: true },
  enrolledBy: { sql: 'd.enrolled_by' },
  actor: { sql: 'cella.actor()', notNull: true },
  device: { sql: 'cella.device()' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

const revoked: Columns<Revoking> = {
  named: { sql: 'left(p.key, 16)' },
  key: { sql: 'd.key' },
  holder: { sql: 'd.address', notNull: true },
  revoked: { sql: 'd.revoked' },
  actor: { sql: 'cella.actor()', notNull: true },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Every guard person registers, each from rules but the founding's,
// which reads only the log's head and is SQL's alone. Its keyring,
// `person.verifies`, is no guard: the notary calls it for every write.
export const guards = [
  { fn: 'person.own_profile', on: ['person:person:profile'], columns: profiled } satisfies Guard<Profiling>,
  { fn: 'person.own_disclosure', on: ['person:person:disclose'], columns: disclosed } satisfies Guard<Disclosing>,
  { fn: 'person.forgets', on: ['person:person:forget'], columns: forgot } satisfies Guard<Forgetting>,
  { fn: 'person.enrols', on: ['person:device:enrol'], columns: enrolled } satisfies Guard<Enrolling>,
  { fn: 'person.revokes', on: ['person:device:revoke'], columns: revoked } satisfies Guard<Revoking>,
  {
    fn: 'person.founds',
    sqlOnly: 'no term at all: person\'s part of a founding is never a write of its own, so it is refused settled alone, whatever it carries',
  } satisfies Guard,
]
