// Every command a feat declares carries one of three labels, and the label
// decides its path. Until rung 2 every command still goes through the server;
// the label is in the type now so later rungs move paths without a rewrite.

export type Label = 'confluent' | 'bounded' | 'ordered'

// The motion an ordered command waits on, whose outcome the notary folds
// from signed votes. Without one, the notary checks the command's guards alone.
export type Decide = 'consent' | 'majority'

// The power a command needs and the payload field holding its amount in
// cents when the mandate's limit caps it. An individual mandate grants
// it, or a right: the actor holds it through a seat on the verdict date,
// or as one of the people a right names, every person, member or
// employee, and the owning feat registers the same in `cella.power`, the
// source of truth.
// Or a collective mandate grants it, for a command a passed motion
// carries: the motion's circle holds it, and the graft that cites the
// motion registers the same in `motion.cites` instead. Or, for a stance,
// a motion's procedure gives it to the seats on its roll, and the motion
// feat registers it in `motion.stance_power`. `cella check
// feats` keeps the label and the SQL equal. A command with no power
// declares the check that allows it instead, and nothing is allowed by
// omission.
export interface Grant {
  power?: string
  amount?: string
  check?: Check
  // Whether a call of several items stands or falls together: `true`,
  // all or nothing; `false`, each item alone; `'caller'`, as the caller
  // asks, all or nothing where it does not (architecture/record-changes.md, "Plural
  // calls"). A slice `tools/calls.mjs` lists declares it on every label.
  atomic?: Atomic
  // A verdict: its guard judges what the browser cannot see, a limit, a
  // budget or a tally, so no page predicts it and its form, marked
  // `verdict` too, is pending until the notary answers (architecture/code.md,
  // "Immediate intent").
  verdict?: boolean
}

export type Atomic = boolean | 'caller'

// Who may take a command that needs no power, a guard registered on the
// command in `cella.guard`: `first`, the log's first entry, as the state a
// scope held before its log is carried in once; `host`, a core feat's
// command through a socket, as blob's attaches to a record of any feat,
// which needs the power the record's own feat names for it over the
// record's circle, as `cella.plug` holds it and circle-person's guard
// judges it (architecture/plugins.md, "Attachments"); `link`, the
// membership feat's acceptance of an invitation alone, whose authority is
// the link the invitation made, judged whole by its own guard, the
// invitee holding no mandate before any circle counts them.
// A stance is no check: it needs the power its procedure gives the seats
// on the roll. What is the actor's own is no check: it needs the power
// a mandate scoped to its holder grants. A seat is
// no check: what it allows is its roles' mandates and those granted to
// its circle's members. Nor is a passed motion: what it carries
// needs the power its circle's collective mandate grants.
export type Check = 'first' | 'host' | 'link'

export interface Confluent extends Grant {
  label: 'confluent'
}

// Spends a right granted in advance: a budget share, an invoice series,
// a draw limit. Works offline until the right runs out (rung 2).
export interface Bounded extends Grant {
  label: 'bounded'
  right: string
}

export interface Ordered extends Grant {
  label: 'ordered'
  decide?: Decide
  // Names the state the command must find unchanged, as adoption names its base.
  base?: string
}

export type Command = Confluent | Bounded | Ordered

export const confluent = (g: Grant = {}): Confluent => ({ label: 'confluent', ...g })
export const bounded = (right: string, g: Grant = {}): Bounded => ({ label: 'bounded', right, ...g })
export const ordered = (o: Omit<Ordered, 'label'> = {}): Ordered => ({ label: 'ordered', ...o })

// One permission per command, its id `<feat>:<entity>:<verb>`, served as
// POST /api/<feat>/<verb>.
export type Permission = `${string}:${string}:${string}`

export type Commands = Record<Permission, Command>

// The ops a slice's labels mark `verdict`, which its slice names to the
// shell (`verdicts`), so a record's page judges each by its own guards
// before it draws it (architecture/code.md, "Immediate intent").
export const verdicts = (labels: Partial<Commands>): Permission[] =>
  (Object.keys(labels) as Permission[]).filter((op) => labels[op]?.verdict)

// An ordered command is Pending until its verdict; the others never wait. Until
// rung 2 every command still meets the server's guards and triggers, so any of
// them may be Refused: an unbalanced entry, a comment quoting text its
// version lacks, a stance on a closed motion.
export type Outcome<O extends Command, T> = O extends Ordered
  ? Pending | Settled<T> | Refused
  : Settled<T> | Refused

export interface Pending {
  state: 'pending'
  receipt: number
}

export interface Settled<T> {
  state: 'settled'
  entry: number
  value: T
}

export interface Refused {
  state: 'refused'
  verdict: number
  reason: string
}
