import type { Guard } from '@cella/org-db'

// Every guard circle-person registers: its one, SQL's alone.
export const guards: Guard[] = [
  {
    fn: 'circle_person.empowered',
    sqlOnly: 'authority: whether the actor holds the power by a seat\'s mandate or a right, over the record\'s circle on the day and within its limit, read by the notary; on every op with a power, as each is registered',
  },
]
