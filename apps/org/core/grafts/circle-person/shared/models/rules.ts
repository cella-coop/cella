import { rule, type Day, type Declared } from '@cella/org-models'

// circle-person's rules, declared once as data (architecture.md, "Rules,
// enforced twice"): those that bring an agent in. Its other guards,
// `circle_person.empowered`, `circle_person.hosted` and the rest, are who
// may act, the authority the notary reads, over the seats, their
// mandates, the rights and what bars a seat on the day: SQL's alone, and
// its pg driver lists them so. A guard judges a write as it leaves the
// record, so a rule reads that, the payload and who wrote it when.

// What `circle_person.adds` judges: the agent the payload names and its
// operator, as the write leaves them, every field of them null where
// there is none.
export interface Adding {
  // Whether the actor is an agent.
  agentActor: boolean
  // The operator the payload names, `person:<address>`, `role:<id>` or
  // `circle:<id>`.
  operated: string | null
  // The kind of the person at the agent's address, its operator as
  // `operator_of` names it, and the day its operator's row was added.
  kind: string | null
  held: string | null
  added: Day | null
  // Whether the actor answers for the agent's operator on the day, and
  // who does, as a reason names them: never a person.
  answers: boolean
  answerer: string | null
  today: Day
}

const add = 'circle-person:agent:add'

// In the order its guard tries them: the first that refuses says why.
export const rules: readonly Declared[] = Object.freeze([
  rule<Adding>({
    on: add,
    when: (s) => s.agentActor.eq(false),
    refuse: { reason: 'an agent brings no agent in', fix: 'Have a person who answers for its operator bring it in.' },
  }),
  rule<Adding>({
    on: add,
    when: (s) => s.operated.exists(),
    refuse: { reason: 'the write names no operator for the agent', fix: 'Name a person, a role or a circle as its operator.' },
  }),
  rule<Adding>({
    on: add,
    when: (s) => s.kind.eq('agent').and(s.held.eq(s.operated)).and(s.added.eq(s.today)),
    refuse: { reason: 'the write did not bring in an agent at an address no one held, operated as it names', fix: 'Bring the agent in at an address no one holds.' },
  }),
  rule<Adding>({
    on: add,
    when: (s) => s.answers.eq(true),
    refuse: { reason: 'the actor does not answer for the operator it names, as {answerer} does', fix: 'Have one who answers for it bring the agent in, or name an operator you answer for.' },
  }),
])
