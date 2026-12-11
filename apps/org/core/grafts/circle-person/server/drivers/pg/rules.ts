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
    sqlOnly: 'core\'s agent check: whether an agent\'s entry names its operator, and whether a rule of the assembly\'s in force on the day makes the command human-only, read by the notary; on every command, as each is folded',
  },
]
