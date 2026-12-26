import type { Columns, Guard } from '@cella/org-db'
import type { Adding } from '../../../shared/models/rules.ts'

// Where each field a rule reads sits in circle-person's guard that
// brings an agent in (`006-agent.sql`): the payload as `p`, the person at
// its address as `x`, its operator's row as `o`, and the notary's actor
// and verdict date. The actor is never null while the notary runs a
// guard, and whether it is an agent, and answers, is never null either.
const adding: Columns<Adding> = {
  agentActor: { sql: 'circle_person.agent(cella.actor())', notNull: true },
  operated: { sql: 'p.operated' },
  kind: { sql: 'x.kind' },
  held: { sql: 'circle_person.operator_of(p.agent)' },
  added: { sql: 'o.added', type: 'date' },
  answers: { sql: 'circle_person.answers(cella.actor(), p.agent, cella.verdict_date())', notNull: true },
  answerer: { sql: 'circle_person.answerer(p.agent)' },
  today: { sql: 'cella.verdict_date()', notNull: true, type: 'date' },
}

// Where each other value circle-person's words name sits in its guards
// (`server/drivers/pg/`): the payload, and the payload as `p` where a
// guard reads it so. Those rules are each SQL's alone, so none compares
// a column; the words read them alone.
const unanswered = { sql: 'circle_person.unanswered(payload)' }
const device = { sql: 'left(p.key, 16)' }

// Every guard circle-person registers: who brings an agent in from its
// rules, three SQL's alone, attaching to commands as they are registered,
// and seven on its own commands, their rules each sqlOnly.
export const guards: Guard[] = [
  { fn: 'circle_person.adds', on: ['circle-person:agent:add'], columns: adding } satisfies Guard<Adding>,
  {
    fn: 'circle_person.empowered',
    sqlOnly: 'authority: whether the actor holds the power by a seat\'s mandate or a legal mandate, over the record\'s circle on the day and within its limit, read by the notary; on every op with a power, as each is registered; the scope\'s own write (cella.by_scope()) it holds, the notary letting the scope\'s key sign only the ops a slice lists',
  },
  {
    fn: 'circle_person.hosted',
    sqlOnly: 'authority: whether the actor holds the power a record\'s own feat names for a socket\'s command, over the record\'s circle on the day, by a seat\'s mandate or a legal mandate over a record of their own, read by the notary; on every socket\'s command, as each is declared',
  },
  {
    fn: 'circle_person.human',
    sqlOnly: 'core\'s agent check: whether an agent\'s entry names its operator, whether it holds an agent\'s mandate in force on the day, and whether a rule of the assembly\'s in force on the day makes the command human-only, read by the notary; on every command, as each is folded',
  },
  { fn: 'circle_person.grants', on: ['circle-person:mandate:grant'], columns: { unanswered, term: { sql: 'payload ->> \'term\'' } } },
  { fn: 'circle_person.renews', on: ['circle-person:mandate:renew'], columns: {} },
  { fn: 'circle_person.revokes', on: ['circle-person:mandate:revoke'], columns: { unanswered } },
  { fn: 'circle_person.enrols', on: ['circle-person:device:enrol'], columns: { unanswered, device } },
  { fn: 'circle_person.unenrols', on: ['circle-person:device:unenrol'], columns: { unanswered, device } },
  {
    fn: 'circle_person.supports',
    on: ['circle-person:support:grant'],
    columns: { flaw: { sql: 'circle_person.support_flaw(payload ->> \'circle\', payload ->> \'person\', payload ->> \'role\', payload ->> \'until\', cella.verdict_date())' } },
  },
  { fn: 'circle_person.unsupports', on: ['circle-person:support:end'], columns: { role: { sql: 'payload ->> \'role\'' }, circle: { sql: 'payload ->> \'circle\'' }, day: { sql: 'cella.verdict_date()' } } },
]
