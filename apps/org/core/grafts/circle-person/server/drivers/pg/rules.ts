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

// Every guard circle-person registers: who brings an agent in from its
// rules, and the rest SQL's alone.
export const guards = [
  { fn: 'circle_person.adds', on: ['circle-person:agent:add'], columns: adding } satisfies Guard<Adding>,
  {
    fn: 'circle_person.empowered',
    sqlOnly: 'authority: whether the actor holds the power by a seat\'s mandate or a right, over the record\'s circle on the day and within its limit, read by the notary; on every op with a power, as each is registered',
  },
  {
    fn: 'circle_person.hosted',
    sqlOnly: 'authority: whether the actor holds the power a record\'s own feat names for a socket\'s command, over the record\'s circle on the day, by a seat\'s mandate or a right over a record of their own, read by the notary; on every socket\'s command, as each is declared',
  },
  {
    fn: 'circle_person.human',
    sqlOnly: 'core\'s agent check: whether an agent\'s entry names its operator, whether it holds an agent\'s mandate in force on the day, and whether a rule of the assembly\'s in force on the day makes the command human-only, read by the notary; on every command, as each is folded',
  },
  {
    fn: 'circle_person.grants',
    sqlOnly: 'authority: whether the actor answers for the agent\'s operator on the day, by the person, a seat in the operating role or a seat of the operating circle, read by the notary over the seats',
  },
  {
    fn: 'circle_person.renews',
    sqlOnly: 'authority: whether the actor is the agent itself, signing by its own key, read by the notary; that a lapsed mandate renews not is the table\'s trigger',
  },
  {
    fn: 'circle_person.enrols',
    sqlOnly: 'authority: whether the actor answers for the agent\'s operator on the day, as a grant\'s, read by the notary over the seats; that the device was enrolled by the write is core person\'s record',
  },
  {
    fn: 'circle_person.unenrols',
    sqlOnly: 'authority: whether the actor answers for the agent\'s operator on the day, as a grant\'s, read by the notary over the seats; that the device was revoked by the write is core person\'s record',
  },
  {
    fn: 'circle_person.revokes',
    sqlOnly: 'authority: whether the actor answers for the agent\'s operator on the day, as a grant\'s, read by the notary over the seats',
  },
  {
    fn: 'circle_person.supports',
    sqlOnly: 'authority: whether a support mandate\'s terms are sound on the day, a circle, a person the coop knows, a role and an end at most 30 days on, read by the notary over the circles and the people; that a motion carries it is membership-motion\'s',
  },
  {
    fn: 'circle_person.unsupports',
    sqlOnly: 'authority: whether the write ended the support mandate on the day, read by the notary; that a motion carries it is membership-motion\'s',
  },
]
