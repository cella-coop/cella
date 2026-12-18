import type { Guard } from '@cella/org-db'

// Every guard circle-person registers, each SQL's alone.
export const guards: Guard[] = [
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
