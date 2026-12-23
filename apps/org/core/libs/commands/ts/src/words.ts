// How a command reads to a person, from its id alone, `feat:thing:verb`:
// what it does, as a button would say it (`Approve expense`), and what
// it did, in the past (`approved`) and as a state (`Approved`). Activity
// says an entry by them, a write's outcome names its command by them, and
// a motion's effects list theirs.

// The verbs whose past is not their stem with -ed, and those said with
// more words; a verb that is a noun says what was done with it.
const pasts: Record<string, string> = {
  pay: 'paid',
  repay: 'repaid',
  send: 'sent',
  hold: 'held',
  read: 'read',
  spread: 'spread',
  draw: 'drew on',
  freeze: 'froze',
  forget: 'forgot',
  withdraw: 'withdrew',
  admit: 'admitted',
  submit: 'submitted',
  enrol: 'enrolled',
  cancel: 'cancelled',
  log: 'logged',
  comment: 'commented on',
  vote: 'voted on',
  payment: 'recorded a payment on',
  profile: 'updated the profile of',
  icon: 'set the icon of',
  budget: 'set the budget of',
  place: 'set the members of',
  minute: 'minuted',
}

// The same verbs as one would ask for them, where that is not the verb
// itself.
const asks: Record<string, string> = {
  draw: 'draw on',
  comment: 'comment on',
  vote: 'vote on',
  payment: 'record a payment on',
  profile: 'update the profile of',
  icon: 'set the icon of',
  budget: 'set the budget of',
}

// The states whose word is not the past's first.
const states: Record<string, string> = {
  draw: 'drawn',
  freeze: 'frozen',
  forget: 'forgotten',
  withdraw: 'withdrawn',
  payment: 'recorded',
  profile: 'updated',
  icon: 'set',
  budget: 'set',
}

// A verb with its object, `save-terms`: the verb, and what it is done to.
const split = (verb: string) => {
  const [head = '', ...rest] = verb.split('-')
  return { head, object: rest.join(' ') }
}

export const past = (verb: string): string => {
  const { head } = split(verb)
  return pasts[head] ?? (head.endsWith('e') ? `${head}d` : /[^aeiou]y$/.test(head) ? `${head.slice(0, -1)}ied` : `${head}ed`)
}

// The things too general to say alone, named with their feat: a payslip
// run, an account period.
const general = new Set(['run', 'entry', 'period', 'item', 'terms', 'part', 'own'])

// The thing an op is about, as Activity names it: `expense`, `payslip
// run`.
export const noun = (op: string): string => {
  const [slice = '', thing = ''] = op.split(':')
  return general.has(thing) && !slice.includes('-') ? `${slice} ${thing}` : thing
}

// The general things a button says otherwise.
const plain: Record<string, string> = { 'account own': 'own capital' }

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export interface Words {
  // What it does, as a button says it: `Approve expense`.
  label: string
  // What it did, as a state: `Approved`.
  state: string
}

export function words(op: string): Words {
  const [, thing = '', verb = ''] = op.split(':')
  const { head, object } = split(verb)
  const what = object || (plain[noun(op)] ?? noun(op))
  const ask = asks[head] ?? head
  return {
    label: capital(`${ask} ${what || thing}`.trim()),
    state: capital(states[head] ?? past(head).split(' ')[0]),
  }
}
