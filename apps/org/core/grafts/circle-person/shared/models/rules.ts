import { rule, type Day, type Declared } from '@cella/org-models'

// circle-person's rules, declared once as data (architecture/record-changes.md, "Rules,
// enforced twice"): those that bring an agent in, compiled into
// `circle_person.adds`, and the rest. Its other guards are who may act,
// the authority the notary reads, over the seats, their mandates, the
// rights and what bars a seat on the day, so each of their rules is SQL's
// alone: `circle_person.empowered`, `hosted` and `human` attach to
// commands as they are registered and its pg driver lists them sqlOnly,
// and the seven guarding its other commands say these rules' words, in
// the order they try them, each written by hand at its place. A guard
// judges a write as it leaves the record, so a rule reads that, the
// payload and who wrote it when.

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

const grant = 'circle-person:mandate:grant'
const renew = 'circle-person:mandate:renew'
const revoke = 'circle-person:mandate:revoke'
const enrol = 'circle-person:device:enrol'
const unenrol = 'circle-person:device:unenrol'
const support = 'circle-person:support:grant'
const unsupport = 'circle-person:support:end'

// Who brings an agent in, in the order `circle_person.adds` tries them.
const adds = [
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
]

// The agent a write keeping it names, and the actor answering for its
// operator.
export const named = rule({
  on: [grant, revoke, enrol, unenrol],
  sqlOnly: 'the agent the payload names, by circle_person.agent over core\'s people',
  refuse: { reason: 'the write names no agent', fix: 'Name an agent: whoever answers for its operator keeps its mandate and its devices, and a person keeps their own devices.' },
})

const answered = rule({
  on: [grant, revoke, enrol, unenrol],
  sqlOnly: 'several records: the agent\'s operator and the seats answering for it on the day, by circle_person.unanswered',
  refuse: { reason: 'the actor may not keep the agent ({unanswered})', fix: 'Have whoever answers for its operator make it.' },
})

export const term = rule({
  on: grant,
  sqlOnly: 'the payload\'s term, whole days read as its text, by a pattern',
  refuse: { reason: 'an agent\'s mandate holds 1 to 7 whole days, not {term}', fix: 'Grant it for 1 to 7 days.' },
})

const granted = rule({
  on: grant,
  sqlOnly: 'the agent\'s mandate as the write left it, against the verdict date and the payload\'s term and scope',
  refuse: { reason: 'the agent\'s mandate was not granted by this write', fix: 'Grant it with this write, for the term and the scope it names.' },
})

export const own = rule({
  on: renew,
  sqlOnly: 'the notary\'s actor against the agent the payload names, by circle_person.agent',
  refuse: { reason: 'an agent renews its own mandate alone, by its own key', fix: 'Renew it as the agent, or have its operator grant it again.' },
})

const renewed = rule({
  on: renew,
  sqlOnly: 'the agent\'s mandate as the write left it, against the verdict date',
  refuse: { reason: 'the agent\'s mandate was not renewed by this write', fix: 'Renew it with this write.' },
})

export const mandated = rule({
  on: revoke,
  sqlOnly: 'the agent\'s mandate, a row of circle-person\'s',
  refuse: { reason: 'the agent holds no mandate to revoke', fix: 'Revoke the mandate of an agent that holds one.' },
})

const revoked = rule({
  on: revoke,
  sqlOnly: 'the agent\'s mandate as the write left it, against the verdict date',
  refuse: { reason: 'the agent\'s mandate was not revoked by this write', fix: 'Revoke it with this write, on the day it is made.' },
})

const enrolled = rule({
  on: enrol,
  sqlOnly: 'several records: core person\'s device, its key, its holder, its day and who enrolled it',
  refuse: { reason: 'the agent\'s device, {device}, was not enrolled by this write', fix: 'Enrol it with this write, under the agent\'s address, by no device of the agent\'s.' },
})

const unenrolled = rule({
  on: unenrol,
  sqlOnly: 'several records: core person\'s device, its key, its holder and the day it was revoked',
  refuse: { reason: 'the agent\'s device, {device}, was not revoked by this write', fix: 'Revoke it with this write, on the day it is made.' },
})

export const sound = rule({
  on: support,
  sqlOnly: 'several records: the circle, the person, the role and the support the person holds on the day, by circle_person.support_flaw, which a motion\'s proposal judges too',
  refuse: { reason: 'the support mandate\'s terms are not sound ({flaw})', fix: 'Grant support in a circle, to a person the coop knows, as a role of it, until a day at most 30 days on.' },
})

const supported = rule({
  on: support,
  sqlOnly: 'the support mandate as the write left it, against the verdict date and the payload\'s end and organisation',
  refuse: { reason: 'the support mandate was not granted by this write', fix: 'Grant it with this write, until the day and for the organisation it names.' },
})

export const held = rule({
  on: unsupport,
  sqlOnly: 'the support mandate of the person in the circle and the role, a row of circle-person\'s',
  refuse: { reason: 'the person named holds no support mandate as {role} in {circle} on {day}', fix: 'End a support mandate the person holds.' },
})

const ended = rule({
  on: unsupport,
  sqlOnly: 'the support mandate as the write left it, against the verdict date',
  refuse: { reason: 'the support mandate was not ended by this write', fix: 'End it with this write, on the day it is made.' },
})

// In the order the guards try them: the first that refuses says why.
export const rules: readonly Declared[] = Object.freeze([...adds, named, answered, term, granted, own, renewed, mandated, revoked, enrolled, unenrolled, sound, supported, held, ended])
