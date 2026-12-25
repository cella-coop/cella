import { attachments, ref } from '@cella/org-blob/models'
import type { Tone } from '@cella/org-ui'
import type { Left } from '@cella/org-policy'
import type { Message } from './thread.ts'
import type { Started } from './templates/index.ts'

export type Stance = 'for' | 'against' | 'abstain' | 'consent' | 'object'

export type Method = 'consent' | 'majority'

// Whether every member reads each stance, or each its own alone.
export type Ballot = 'open' | 'secret'

// How a motion of two or more options is counted: Ranked Pairs, a
// Condorcet method, unless its procedure names instant runoff.
export type Ranked = 'ranked-pairs' | 'instant-runoff'

// The stances each method counts, in the order they are offered: the
// negative first, the positive last, as a run of actions stands.
export const stances: Record<Method, Stance[]> = {
  consent: ['object', 'abstain', 'consent'],
  majority: ['against', 'abstain', 'for'],
}

// A stance's tone: an affirmative positive, an objection negative, an
// abstention neutral.
export const stanceTone: Record<Stance, Tone> = {
  consent: 'positive',
  for: 'positive',
  object: 'negative',
  against: 'negative',
  abstain: 'neutral',
}

// The vote's own state, passed or rejected once closed, open while not:
// positive, negative, else accent while it stands undecided.
export function stateTone(state: 'passed' | 'rejected' | 'open'): Tone {
  return state === 'passed' ? 'positive' : state === 'rejected' ? 'negative' : 'accent'
}

// An effect of the close: settled positive, forgone negative.
export function effectTone(settled: boolean): Tone {
  return settled ? 'positive' : 'negative'
}

// A motion where another slice shows it: neutral once closed, accent
// while it is open.
export function closedTone(closed: string | null): Tone {
  return closed ? 'neutral' : 'accent'
}

// How a motion is taken: its method; for a majority, the share of the
// votes cast it needs, at least `[num, den]` of those for and against, or
// none for more for than against; and its quorum, at least `[num, den]`
// of those counted giving a stance; the ballot a motion under it takes
// unless its proposal names the other; the circle it consults, if any;
// and how it counts a motion of two or more options.
export interface Procedure {
  id: string
  label: string
  method: Method
  share: [number, number] | null
  quorum: [number, number]
  ballot: Ballot
  consult: string | null
  ranked: Ranked
}

const fraction = ([n, d]: [number, number]) => (n === d ? 'all' : `${n} in ${d}`)

// A procedure's terms in words: "consent", "majority, quorum 1 in 4",
// "2 in 3 of votes cast, quorum 1 in 2", "majority, secret ballot",
// "consent, consulting coordination", "majority, options by instant
// runoff"; Ranked Pairs, every procedure's that names none, unsaid.
export function terms(p: Procedure): string {
  const method = p.share ? `${fraction(p.share)} of votes cast` : p.method
  const quorum = p.quorum[0] ? `${method}, quorum ${fraction(p.quorum)}` : method
  const ballot = p.ballot === 'secret' ? `${quorum}, secret ballot` : quorum
  const consult = p.consult ? `${ballot}, consulting ${p.consult}` : ballot
  return p.ranked === 'instant-runoff' ? `${consult}, options by instant runoff` : consult
}

// A motion as the feat reads it. Its outcome is never stored: the
// membership-motion graft computes it from the stances on its roll.
export interface Motion {
  id: string
  circle: string
  circleName: string
  // The grantee it was proposed as, its circle or a role, by id and by
  // name; the id where its reader reads no name.
  author: string
  authorName: string
  // The circle whose page names its author: the circle itself, or the one
  // its role is of.
  authorCircle: string
  title: string
  method: Method
  // The procedure it was proposed under, whose method is its own.
  procedure: string
  ballot: Ballot
  proposed: string
  deadline: string
  closed: string | null
  // The template it was proposed from, by its name
  // (`scop-sarl-fr/worker/medium/now@1`); none where it was from none.
  template: string | null
}

// A stance given, by its receipt; the member's latest counts.
export interface Given {
  id: string
  receipt: number
  member: string
  stance: Stance
  at: string
}

// An effect its close carried, as its log entry says: its op, by its
// kind's label where `motion.carries` registers the op, whether it
// settled or was forgone, the entry it follows, the close's or an
// earlier effect's, and a forgone one's reason, which every reader of
// the motion reads (`motion.forgone`), null for a settled one.
export interface Effect {
  id: string
  entry: number
  op: string
  label: string | null
  follows: number
  settled: boolean
  reason: string | null
}

export interface Detail extends Motion {
  body: string
  cutoff: number | null
  // The terms of its procedure.
  terms: Procedure
  given: Given[]
  // Its options, in the order proposed, each action naming the one it
  // belongs to.
  options: Option[]
  actions: Labelled[]
  // Its deliberation, in the order received.
  messages: Message[]
  // The default policies of a legal form its actions left.
  leaves: Left[]
  // Whether the acting member is on the motion's roll, by its own
  // `motion.roll`, no graft needed.
  seated: boolean
  // The acting member's latest ranked ballot on a motion of two or more
  // options, each option by its number and `none` beside its rank; null
  // where they have cast none.
  ranks: Record<string, number> | null
  // What it counts, by `motion.tally`: null, all of it, while a secret
  // ballot stays sealed.
  tally: { passes: boolean | null; counted: number | null; given: number | null; quorate: boolean | null }
  // What its ranked ballots count, by `motion.option_tally`, on a motion
  // of two or more options; null on any other, and while a secret ballot
  // stays sealed.
  count: Count | null
  // The log entry of its close, and the effects its close carried, in
  // the order logged; none while it is open.
  close: number | null
  effects: Effect[]
}

// An argument an action of a kind takes, as the New form asks for it.
export interface Arg {
  name: string
  label: string
  type: 'text' | 'number' | 'money'
  optional?: boolean
  // The key of a list of choices in the New form's `about`, which the
  // kind's graft adds, such as the versions a motion may adopt; the
  // form offers them instead of a text box.
  options?: string
  // Shown, never asked: the form names the first of its choices, read
  // only, and posts nothing for it, as a choice's voting method its
  // circle sets.
  readonly?: boolean
  // What the field means, in its helper's tooltip.
  help?: string
}

// A motion as a card draws it, inside a document or a meeting's
// minutes: its title, circle and method, and where it stands.
export interface Summary {
  id: string
  title: string
  circle: string
  circleName: string
  author: string
  authorName: string
  authorCircle: string
  method: string
  deadline: string
  closed: string | null
}

// One of an argument's choices.
export interface Choice {
  value: string
  label: string
}

// A kind of thing a motion decides, registered by the graft that
// carries it out.
export interface Kind {
  kind: string
  label: string
  fields: Arg[]
}

// What a motion decides: an action of a registered kind, its arguments
// as the kind names them, a number given as none null.
export interface Carried {
  kind: string
  args: Record<string, string | number | null>
}

// An option a proposal offers (index.md, "Options"): its one line, and at
// most one link to what describes it in depth: a document at a pinned
// version, by the document's Ref, the version and its canonical hash in
// hex, or a file attached with it, its bytes in base64 as the member
// signs them; and the proposal's actions it carries, by their numbers,
// none of them another option's. An action no option names is the
// motion's own, which a motion of two or more options refuses.
export interface Offer {
  text: string
  actions?: number[]
  link?: { ref: string; version: string; hash: string } | null
  file?: { name: string; type: string; bytes: string } | null
}

// An option as a motion's page reads it: its number, its line, the Ref
// it links, the version it pins and its hash, or the attachment it names
// with the file's name.
export interface Option {
  n: number
  text: string
  link: string | null
  version: string | null
  hash: string | null
  attachment: string | null
  file: string | null
}

// A candidate of a ranked count: an option by its number, or none of
// these, `none`.
export type Candidate = string

// One ordered pair of Ranked Pairs' head-to-head table: the ballots
// ranking `a` above `b`, whether `a` won the pair, and where it won,
// whether the pair was locked in, in every order (true), in none (false)
// or as the order of pairs of equal margin falls (null).
export interface Pair {
  a: Candidate
  b: Candidate
  n: number
  won: boolean
  locked: boolean | null
}

// One candidate's count in one round of instant runoff, and whether it
// went in that round.
export interface Round {
  round: number
  candidate: Candidate
  n: number
  gone: boolean
}

// A motion's count of its options (index.md, "The count"): its method,
// its rows, the candidate chosen or the tied, and its outcome, none while
// no ballot counts.
export type Count = { chosen: Candidate | null; tied: Candidate[] | null; outcome: Outcome | null } & (
  | { method: 'ranked-pairs'; rows: Pair[] }
  | { method: 'instant-runoff'; rows: Round[] }
)

export type Outcome = 'carried' | 'not-carried' | 'none' | 'tied'

// A candidate as a reader reads it: an option by its number and line,
// none of these as itself.
export const candidate = (options: Option[], c: Candidate): string =>
  c === 'none' ? 'None of these' : ((o) => (o ? `Option ${o.n}: ${o.text}` : `Option ${c}`))(options.find((o) => String(o.n) === c))

// A count's outcome in plain speech.
export function outcomeOf(options: Option[], count: Count): string | null {
  const name = (c: Candidate) => candidate(options, c)
  switch (count.outcome) {
    case 'carried':
      return `${name(count.chosen ?? '')} is carried`
    case 'not-carried':
      return `${name(count.chosen ?? '')} is chosen, short of its share against none of these, so nothing is carried`
    case 'none':
      return 'None of these is chosen, so nothing is carried'
    case 'tied':
      return `Tied between ${(count.tied ?? []).map(name).join(' and ')}, so nothing is carried; a later motion decides`
    default:
      return null
  }
}

export interface Labelled extends Carried {
  id: string
  n: number
  // The option it belongs to, by its number; none where it is the
  // motion's own.
  option: number | null
  label: string
  // Its kind's arguments, which name what its args hold.
  fields: Arg[]
}

// A proposal: a motion of a circle, open until its deadline, the options
// it offers and the actions it decides. Its id, the day it is proposed, its procedure and
// its method, its procedure's, are the server's.
export interface Propose {
  circle: string
  title: string
  // The procedure it is decided by, which the graft that knows its
  // requirements gives it, whatever a proposal names; consent where none
  // does, as for the motion feat alone.
  procedure?: string
  // Its ballot, where it is not its procedure's.
  ballot?: Ballot
  // The role it is proposed as, one its proposer holds on the day; its
  // circle where it names none.
  author?: string
  deadline: string
  body: string
  // Its options, none, one or several, in the order offered.
  options?: Offer[]
  actions: Carried[]
  // The template it is proposed from, if any: the generator's version,
  // its parameters and the hash of the expansion it was offered
  // (index.md, "Templates").
  template?: Started
}

export interface Proposed {
  motion: string
  proposed: string
  ballot: Ballot
  author: string
}

// What the New form offers: the kinds of action, the procedures, and the
// circles a motion may be put in, each with the procedure it decides by,
// which a graft joining circles adds.
export interface Offered {
  kinds: Kind[]
  procedures: Procedure[]
  circles?: { id: string; name: string; procedure: string }[]
  authors?: Choice[]
  // The lists of choices the kinds' arguments name, by key.
  [options: string]: unknown
}

export interface Vote {
  motion: string
  member: string
  stance: Stance
}

export interface Cast {
  receipt: number
}

// A member's ranked ballot on a motion of two or more options: each
// option by its number, and none of these, `none`, beside its rank from 1.
export interface Ranking {
  motion: string
  member: string
  ranks: Record<string, number>
}

export interface Close {
  motion: string
}

export interface Closed {
  motion: string
  closed: string
  cutoff: number
}

// An org's founding motion, which motion's part of its founding writes:
// the root's, proposed by the founder named, by the procedure the root
// decides by, in the founders' words, with its actions as the founders
// struck or edited them, and each founder's stance on it.
export interface Found {
  circle: string
  proposer: string
  title: string
  body: string
  procedure: string
  actions: Carried[]
  stances: { member: string; stance: Stance }[]
}

// The founding motion as the founding wrote it: its number, each stance
// by its receipt, the cutoff it closed at on the founding day, and the
// policies the register holds as adopted by it whose procedure and
// electorate it copied, each by its action's number.
export interface Founded {
  motion: string
  ballot: Ballot
  closed: string
  stances: { member: string; stance: Stance; receipt: number }[]
  cutoff: number
  policies: { policy: string; n: number }[]
}

// Adopting the policy a passed motion carries as its action `n`.
export interface Adopt {
  motion: string
  n: number
}

export interface Adopted {
  policy: string
  motion: string
  n: number
  applies: string
  // The BLAKE3 of its wordings, in hex, which the log commits to.
  hash: string
}

// Ending the policy a passed motion's action `n` names.
export interface End {
  motion: string
  n: number
}

export interface Ended {
  policy: string
  motion: string
  n: number
  // The day it ends, the verdict date.
  ends: string
}

// A motion's attachments socket: its record, `motions/<id>`, takes
// attachments of class profile about its proposer, which its proposal
// attaches to the options naming them, and whoever holds propose over its
// circle attaches later by core blob's own command (architecture/plugins.md,
// "Attachments"). `server/drivers/pg/019-options.sql` plugs it.
export const socket = attachments('motions', 'propose', 'profile')

// A motion as a Ref names it, which its attachments are tied to and its
// options' links are stored from: `motions/<id>`.
export const motionRef = (id: string) => ref(socket, id)
