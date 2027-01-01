+++
title = "How a record changes"
updated = 2026-12-28
+++

# How a record changes

Every change starts as a command. **Decide** checks it against the
current state and returns domain events, or a refusal that says what
would fix it. **Evolve** applies the domain events to make the next
state, and the notary signs them into the log. The words are [the
glossary's](../glossary.md#state); the checks that hold them are in
[Sealing](axioms.md#i-sealing), [Layering](axioms.md#iii-layering) and
[Evolution](axioms.md#v-evolution), each labelled. Today's code runs each
command's evolve in SQL, as its fold: [commands](commands.md) and
[folds](commands.md#folds) say how the notary holds it now.
Expense's, task's, project's, timesheet's, bill's, invoice's, payslip's,
account's, file's and import's live writes run their evolve in
TypeScript: their handlers load, decide, evolve and append
([handlers](code.md#handlers)), and their folds stay the replay's engine, held
equal to each evolve ([replay equality](getting-there.md#replay-equality)).

## The pattern

Decide and evolve are two functions in the feat's model,
`shared/models/<record>.ts`. Neither reads a database, a clock or
randomness: the day a command is decided on is in the command.

```ts
// expense/server/handlers/expense.ts
const state = await expenses.load(input.expense)
const out = decide({ type: 'submit', expense: input.expense, day }, state)
if (!Array.isArray(out)) {
  return out // a refusal
}
const next = out.reduce(evolve, state)
return (await expenses.append(out, next, state.version)) ?? out
```

A command has one handler, in `server/handlers/`, which loads, decides,
evolves and appends. Append is atomic and may refuse, as decide does:
the notary checks that the actor holds the power and that the state has
not moved on since it was loaded.

## One command

A command may span slices. Admitting a member spans two: membership, in
core, and capital.

| Step | What happens |
|---|---|
| Load | The two share typed data, never each other's tables. |
| Decide | Membership decides. Capital adds its own decide step, plugged into admission, which opens the member's capital account. |
| Evolve | Each applies only its own domain events. |
| Append | The notary signs both slices' domain events into the log in one append. |

A slice may have no command of its own. Core's policy register writes
nothing of its own: its state is a passed motion's to carry out, a
motion's action adopting or ending a policy inside the motion's write,
and its evolve applies only the domain events that write carries for
it, `registered` and `ended`, read by policy's own keys
([replay equality](getting-there.md#replay-equality)).

A graft evolves as a feat does, from its own domain events alone. Its
evolve, `shared/models/evolve.ts`, reads its own ops' entries and the
part of a joined feat's entry its fold reads, by the graft's own
payload keys, and makes only its own state: a receipt's link, never the
expense or the file, which the expense's and the file's evolves make
from the same entry. Expense-file's, expense-project's and
expense-transaction's are the first; bill-transaction's,
invoice-transaction's, payslip-transaction's and returns-transaction's
follow them, each making only the link from an entry it posted to the
bill, invoice, run or distribution, never the entry, which is the
journal's. Account-membership-transaction's makes a member's capital,
their subscription, payments in from the bank, draws, repayments and
withdrawal, never the capital account or the entry, which the
account's and the journal's evolves make from the same entry, read by
the graft's own keys (`holding` and `posting`). Account-transaction's
holds no table of its own: it makes the carries, each entry carried
over with the accounts it opened, and hands the account's and the
journal's evolves the part of a carry they make (`opening` and
`posting`). Account-membership-payslip-transaction's makes an
associate's plan of instalments, what each run's payment withheld and
the payment in through pay it recorded, never the payment's entry,
which the journal's evolve makes. Account-membership-returns-transaction's
makes the credit of a part of the work share employed in shares, never
the entry nor what the member holds, which the journal's and
membership's evolves make from the same entry, membership's read by the
graft's own key (`crediting`). The work grafts' follow them too:
project-task's, project-timesheet's, payslip-timesheet's and
membership-task's, each reading the part of a joined feat's entry its
fold reads, as a task made in a project, an entry logged to one and a
run's preparation; and the grafts linking contacts, invoices, projects
and members, contact-invoice's, contact-project's, invoice-project's and
membership-project's, each from its own ops alone. Core's circle-policy, the first
core graft to, has no op of its own: it reads the part of a motion's
adoption and end its folds read, the writes the motion feat extends
with it, and makes what a policy grants and revokes, never the policy,
which is the register's, nor the motion. Membership-motion, the first
of the governance grafts, reads the part of the changes of core's
circles a motion carries out its fold reads, the circle or role, the
group, item or feature and what was replaced, and makes its own row of
what each replaced, never the change, which is core's circles', nor the
motion, whose evolve proposes an application's motion from the
proposal its entry carries. Document-membership's and
employment-membership's evolve their own readings and candidacies
from their own ops' entries alone; document-motion's and
motion-returns', which hold no table, read the part of a motion's
proposal their folds read, its actions to adopt a version and to
approve a distribution, and make what their views read of it, never
the action, which is the motion's. Meeting's grafts read the part of
the meeting feat's entries their folds read: document-meeting the
document a minute's creation starts, and meeting-motion the motion an
add names, each making its own row, never the meeting or its item,
which are meeting's; meeting-membership evolves its marks from its own
ops' entries alone.

## One evolve, four places

The same evolve serves every place that needs the next state:

| Where | When |
|---|---|
| the browser | optimistically, before the append |
| the live write | with the append |
| the log's replay | rebuilding the state from the first entry |
| an offline client | later |

The live write runs every slice's evolve; the browser runs those
of the forms that predict their write ([immediate
intent](code.md#immediate-intent)). The log's replay still runs their SQL
folds, which replay equality holds equal to them, until `cella fold`
calls a slice's evolve, which [evolve as the replay's
engine](getting-there.md#evolve-as-the-replays-engine) proposes how; no offline client
is built.

## Rules, enforced twice

A feat declares its rules once, as data, in `shared/models/rules.ts`.
Decide interprets them wherever it runs: on the server, in the browser,
in a dry run and in a test. The feat's driver compiles them to SQL the
notary runs, which is the authority; its refusal says the same words as
the preview, the rule's reason and its fix, `<reason>. <fix>`, each
with the values it read.

```ts
// expense/shared/models/rules.ts
export const needsReceipt = rule({
  on: submit,
  when: s => s.status.eq('draft').and(s.receipt.exists()),
  refuse: { reason: 'no receipt attached to {id}', fix: 'Attach a receipt first.' },
})
```

`s` is a proxy: the arrow runs once, at build, to capture an expression
tree, and never during decide.

| A rule about | decide, in TypeScript | SQL and the notary |
|---|---|---|
| one record, or its lifecycle | enforces | enforces |
| several records, as a budget or a quorum | previews, from a read set the rule declares | enforces natively |
| concurrency | previews | enforces, alone |
| authority | previews | the notary enforces, alone |

- **Builder only.** A rule's body uses only the builder: no calls, free
  variables or imports.
- **Conformance.** Property tests generate states and commands and check
  that TypeScript and SQL agree on each.
- **Visible gaps.** A rule marked `sqlOnly` or `tsOnly` is listed by the
  checker, so every gap stays in sight.
- **CEL.** The builder's tree follows CEL, the Common Expression
  Language, so a rule an org adopts by motion can later be written in
  CEL and share the same evaluator, SQL compiler and conformance suite.

### The builder, built

Core's models library, `@cella/org-models`, holds the builder:
`rule({ on, when, refuse })` over a state, its terms' `eq`, `ne`,
`lt`, `le`, `gt`, `ge`, `in`, `exists` (CEL's `has()`) and `size`,
the conditions' `and`, `or` and `not`, and `count` and `sum` over a
list the state declares. A rule's `when` is what must hold: it refuses
when that is false. Its logic is SQL's, three-valued: an order or a list
test over a missing value is unknown, and an unknown condition refuses
nothing; `eq` and `ne` are CEL's, missing equal to missing. `decide`
interprets a list of rules over a state and names the first that
refuses, and `said` writes what it refuses in: its reason and its fix,
`<reason>. <fix>`, each `{field}` in them the value the state holds
there, as text, a day as `YYYY-MM-DD`, and `none` where it is missing.
A reason names no person, so no placeholder names a field holding one
([early and actionable](guards.md#early-and-actionable)).

A rule refuses, as it is built, what TypeScript and SQL would judge
apart. Its numbers are whole, as cents are, in `eq` and `in` alike. It
orders numbers and days alone: a day is a `Day`, made by `day` of a
`YYYY-MM-DD` the calendar holds, and compares only with a day, so no
string is ordered by SQL's collation. `size` measures a string, never a
number or a day, and `sum` folds a field of numbers, refusing a state
that holds another.

Core's db library compiles a rule to SQL (`refusing`): the negation of
what must hold, pushed down to its comparisons, so it reads as a
guard's `WHEN` is written. A driver maps each field to a column; one
never null compares with `=`, one that may be null with `IS NOT
DISTINCT FROM`. A column a rule orders names its type, a number or a
date; an order over any other column, or between a number and a date, is
refused as the rule compiles, as is a size of a number or a date. It
compiles a rule's words too (`saying`): its reason and its fix as one
string of SQL, each placeholder its column as text, coalesced to
`none`, so a missing value never makes the `THEN` null, which would let
the write stand; a placeholder naming a field no column maps, or a list,
is refused as it compiles.

### Guards from rules

Every guard comes from a rule, but those listed `sqlOnly`. A slice's
guards stay its SQL, the authority, written where it makes them; its pg
driver lists each guard it registers in `cella.guard` (`guards`): the
function, the commands it judges and the columns its rules read there.
A guard's `WHEN`s are its rules on those commands, compiled, token for
token and in order. A rule marked `sqlOnly`, with why, has no condition
in TypeScript: its `WHEN` is written by hand at its place in the order,
as one over several records or over what the notary alone reads is,
and `decide` passes over it, its refusal declared all the same. A rule
marked `tsOnly`, with why, has no `WHEN`. A guard SQL alone writes, not
as a `SELECT CASE` of `WHEN`s, is listed `sqlOnly` whole, with why, as
the three every body's save runs are: whether each contributor holds
`discuss` and whether the saver reads the record are authority, and
whether the save merged the body the record held is concurrency.

A guard judges the record as the write leaves it, so a slice's rules
read that, with the payload and the actor. A slice whose handlers evolve
before the append, expense's, task's, project's, timesheet's, bill's,
invoice's, payslip's, account's, file's and import's, decides its rules
over the state evolve leaves, before it writes, and the guard judges the
same again as the notary settles the write.

### Conformance

Core's db library holds the conformance suite, which each ruled slice's
`_tests/conformance.test.ts` runs, by `cella test conformance [NAME]`
and with its slice's tests: every guard the slice registers is one its
driver lists, and every one listed is registered, a guard from rules on
exactly the commands it lists; each guard from rules
holds its rules compiled; and over states generated near one each
command lets stand, Postgres runs the compiled `WHEN`s over each state
read as a row and `decide` interprets the rules over it, and both name
the same first refusal, or none, each rule the first to refuse some
state and some state passing. Where several guards of one slice judge
one command, each names its own rules, and is held to those alone. A
new driver passes the same suite. The preview's first refusal is so the
notary's: the guard the notary runs is the compiled `WHEN`s, token for
token (`unheld`), and over every generated state those `WHEN`s, run by
Postgres, refuse first by the rule `decide` names first, in the words
`said` writes (`disagreeing`).

The suite holds the preview's readers too, so whom the shell offers as
a reader of a record is whom row-level security lets read it. A slice
whose collection names its records' readers, whom a mention of one may
name, as task and project do, holds them by `unread`: over
generated seats, two circles beside the assembly and, for every power
the database grants or reads by, `read` and `discuss` among them, a
person holding it by a role seated in each circle and another holding
it over each circle from the assembly, with a person seated holding
nothing and one with no seat, and over a record in each circle, the
readers the preview names are exactly the people who, reading as
themselves, row-level security shows the record, some reading it and
some not. The test writes those seats and records, since a core library
writes no feat's table, in a transaction rolled back. A slice whose
server api names `readers` and whose conformance test does not call
`unread` is refused by `cella check feats` (`tools/guards.mjs`).

The suite holds the words too, so a refusal reads the same in the
preview and from the notary: each guard's `THEN`s, on each command it
judges, are its rules' words compiled (`unsaid`), token for token and in
order, a `sqlOnly` rule's among them; and over the states generated,
the words Postgres says for the first rule to refuse are those `said`
writes in TypeScript. A slice's conformance test that does not call
`unsaid` is refused by `cella check feats`, every slice's held, expense's
first ([layers and state](getting-there.md#layers-and-state)).

The same test replays the slice's fixture log through every upcaster
chain into its evolve, by core models' `replays`, where its models
declare versions ([domain events over time](#domain-events-over-time)).

`cella check feats` refuses a slice whose SQL registers a guard and
that holds no conformance test; it counts the gaps, and `node
tools/guards.mjs` lists them, each `sqlOnly` and `tsOnly` rule and guard
with why. Every slice's guards are rules, expense's first (L3, [layers
and state](getting-there.md#layers-and-state)), every slice held.

## Plural calls

Every command and query takes and returns arrays. Decide and evolve stay
singular, one record at a time, and the handler maps them over the
batch, so a bulk import, a multi-select action and a single edit share
one path and none makes a query per item.

```ts
// expense/shared/models/expense.ts
export const approve = command('approve', Approve, { public: true }) // all or nothing
export const importRow = command('import', Row, { atomic: false }) // each item alone
export const tag = command('tag', Tag, { atomic: 'caller' }) // tag(items, { atomic: false })
```

| | |
|---|---|
| Result | One shape in every mode: `{ applied, refused: [{ item, reason, fix }] }`. Atomic, any refusal means nothing applied, and `refused` names every item by its place: each one that caused it with its own reason and fix, each other, rolled back with the call, with the call's reason, naming the places whose refusal rolled it back. |
| Transaction | One in every mode. Item by item, each runs under its own Postgres savepoint. |
| Log | One entry per call, signed once: it holds the call's items and each item's outcome, applied, or refused with its reason. A single-record call is a call of one, so the log has one shape. |
| Effects | They fire once for the applied set, with one caused-by link. |
| Transports | Rest answers 200 where anything applied and 422 where nothing did; the cli prints both lists; the screen says "28 approved, 2 refused", each with its reason and fix. |

The member signs a call once, its items together, and the notary
appends one entry for it, with one receipt and one verdict
([trust](../trust.md#one-server)). Item by item, the handler opens the
item in a savepoint of its own with `cella.item`, writes the item's
state and calls `cella.judge` last in that savepoint, which runs its
guards under the head's lock; a refused item's savepoint is rolled
back and the entry keeps the item in its place with its reason and fix,
never its payload, which applied nothing, beside the items that
applied, each as it is logged. The notary checks the rollback rather
than trusting it, and binds each write to one item: its trigger on
every state table counts each row the write changes against the item
open in it and refuses a write with none open, one savepoint opens one
item, in the call's order, `judge` claims only its own item's rows, so
no item's judgment claims another's, and a rollback to an item's savepoint takes its rows and
their count with it, so `submit` refuses the call whole, naming the
table and the item's place, where a row stands that no accepted item
claims, and a refused item's state never commits unlogged, nor a row written after the verdict that no effect's `follow` claims, which the notary refuses at commit, each effect followed in a savepoint of its own opened after the verdict, so it claims only the rows written there
([notary](../../../apps/org/core/notary/index.md#calls)). An atomic call with any refusal applies
nothing, and a call where nothing applied is refused whole, as a call
of one is, so it uses no number and leaves no entry. An atomic call
refused so refuses every item by its place: each one its judgment
refused with its own reason and fix, and each other, which passed its
judgment and was rolled back with the call, with the call's reason,
naming the places whose refusal rolled it back. So is a call whose
items passed their judgments that the notary refuses at its `submit`,
or whose required reaction is refused: nothing applies, and each item
is refused by its place, one its judgment refused with its own reason
and each other with the call's. A call of one
keeps its item as the entry's logged payload, as every entry did before
calls; a call of several keeps its items under `$call`
([notary](../../../apps/org/core/notary/index.md#calls)). Folds stay per
item: a plural entry folds item by item, in the call's order, each
applied item by its op's fold and a refused one by none
([folds](commands.md#folds)).

Expense's calls are the first built so, and every slice's follow them,
core's feats and grafts, feats and grafts
([layers and state](getting-there.md#layers-and-state)). Each command's label in its
`models/commands.ts` declares `atomic`: `true`, all or nothing; `false`,
each item alone; or `'caller'`, which its caller chooses per call, all
or nothing where it does not. Its handlers map each item to the write
its command made of one, and core's db runs them as one call (`call`,
[db](../../../apps/org/core/libs/db/index.md)): a call of one as the write it
always was, its entry's payload its item; a call of several signed
once, its requests together, then item by item in a savepoint that
`cella.item` opens, its state written and judged last by
`cella.judge`, a refused item rolled back to its savepoint, and the
call submitted once. Every command answers `Called`, `{ applied,
refused, entry }`: the values of the items that applied, in the call's
order, each refused item by its place with its reason and fix, and the
entry that logged the call, none where nothing applied. A refusal a
rule makes keeps its reason and its fix apart; a guard's or a
trigger's is its reason alone. A query by id takes the ids it reads and
returns their rows, one it cannot read left out; a graft's read of the
records it extends answers one value for each id, in their order, what
it adds to that record's page, and reads once for the call what every
record shares, as the projects one may be filed under. `cella check feats`
holds it for every slice of the tree, core's feats and grafts, feats
and grafts, a new slice from its first commit. Of each slice
held, every command its
labels declare names `atomic`, and its api's function of that verb,
`<verb>` for its own entity and `<verb><Entity>` for another, a
hyphenated verb's later words after the entity (`save-period` on
`body`, `saveBodyPeriod`),
takes a list first and answers `Called`, as the compiler sees it; a
command its labels declare that its own handlers never name and a
graft's handler writes is that graft's call, held as the graft's, its
api held for it by the function its op names, a reaction's
write among them, as account-membership-transaction's
`subscribeCapital` follows an admission; and a graft's api is held for every command of a feat it
joins that its slice serves in the feat's place, its handlers writing
it, by the function that command's op names, atomic as that feat's
label declares, as bill-transaction's `approve` and `pay` replace
bill's own.
A slice declaring no command, which holds no `models/commands.ts`, as
the governance grafts declare none, has no label to hold, and its reads
by id take the ids they read as every slice's do; a slice exporting no
`./api`, as account-returns, employment-timesheet and core's
circle-person, whose rules and guards are their SQL alone, has no call
to hold; nor has a slice holding no package, as
expense-invoice-project-timesheet, retired, keeps its migrations alone.

The web shell's transports answer a plural call for every command
whose collection's action is `plural` (`@cella/org-db`), expense's,
bill's, invoice's, payslip's, account's, file's, import's, task's, project's, timesheet's, contact's, employment's, report's, document's, membership's, transaction's, motion's and returns', circle's feature and layout commands', person's, blob's and field's, and the work grafts', the finance and membership grafts', transaction's posting grafts', the capital grafts' and payslip-timesheet's and project-timesheet's, today: its REST, `POST /api/<feat>/<verb>` with `items`, and its
remote function, `send` with `items` ([remote
functions](package.md#remote-functions)). Each item's fields are read into its
input by the action's reader, as a form's are, the command is called
once with them all, and the member signs the call once. The answer is
200 where any item applied and 422 where none did, a call the notary
or a required reaction refused whole among them: its `done` is the
call's outcome, Settled with the call's entry or Refused with each
item's reason, and its `called`, `{ applied, refused, entry }`, names
each applied item by its place in the call and each refused one by its
place with its reason and fix, never an item's value. A call names
`atomic` only of a command whose label leaves it to its caller; asked
of any other, it is refused 400 before anything is signed. A call of
one, by `fields` as a form posts it, is the write it always was
(`single`). The cli shell's user commands print a plural call's answer
item by item ([user commands](shells.md#user-commands)).

## Domain events over time

Every domain event carries a version, and every version ever written is
frozen, since the replay needs it.

- **A version** is declared beside the slice's `Event`, in the same
  module of its `shared/models`: `versions`, one number for each `type`
  its events take, `as const satisfies Versions<Event>` from
  `@cella/org-models`, so the compiler refuses an event left out. Every
  domain event is at v1 today.
- **A new shape** is a new version, never an edit. `feat-check` reads
  each slice's `Event` and `versions` by the compiler, each event's
  shape written out as `cella check public` writes a request's, and
  holds it to `apps/org/events.json`, which records every version's
  fingerprint, member by member, keyed by `<slice>:<type>` and then by
  version. A version whose shape is not the one recorded, an event with
  no version, an event or a version recorded and no longer declared,
  and one not yet recorded are each refused; `cella public` records a
  new event or version, and refuses what changed or went as the check
  does.
- **Upcasters**, one pure function per step, v1 to v2, sit in the
  slice's `shared/models` beside its versions, as `upcasters`, typed
  `Upcasters<Event>`, `Object.freeze({})` while every event is at v1;
  `feat-check` refuses versions with no upcasters beside them.
  `upcast` runs an event written at one version through each step to
  the latest, refusing a chain with a step missing, so evolve only ever
  sees the latest shape, and the replay runs old entries through the
  chain.
- **The log keeps each entry's versions.** A slice registers the version
  of each domain event an op makes in `cella.event_version`, by
  `cella.lets_version(op, event, version)` from its pg driver's SQL: a
  feat for its own ops, a graft for an op of a feat it joins whose fold
  makes another's event, as a posting makes the journal's, a graft for
  its own events, on its own ops and on a joined feat's whose entry its
  fold reads, as expense-transaction's `charged` on an approval, and a feat or
  a graft for an op of its own whose fold makes a core feat's event by
  calling that feat's published fold, as an upload's makes blob's
  `hosted`. An entry's versions name each event once, so a core feat's
  event made on a host's entry is named apart from the host's own, and
  the check reads an event the host's own slices declare as theirs
  first. When an entry
  is appended, the notary stamps its logged payload with `$v`, the
  version of each event its op makes, `{event: version}`; the payload's
  digest is under the entry's hash, so a version once written never
  changes and `verify_log` holds it. `cella.items` leaves `$v` out of
  what the folds and a replay read as the payload. A slice's `Entry`
  reads it as `v`, and its `replay` runs every event through `upcast`
  from the version its entry was written at before evolve, refusing an
  entry that holds none, so production replays an old entry as
  conformance would; an `erased` event, which the replay makes from an
  erasure's `$erasure` marker and no command writes, is made at its
  latest. `feat-check` refuses a slice declaring versions whose
  `replay` calls no `upcast`; a registration of an op not the slice's
  own or a joined feat's, of an event no slice it may name versions, at
  a version `apps/org/events.json` does not record as that event's
  latest, or twice; and a versioned event, but `erased`, no op
  registers.
- **Conformance** replays each slice's chain: its conformance test
  holds a fixture log, each event the version it was written at
  (`Written<Event>`), holding each of its domain events at every
  version from 1 to its latest, and `replays` runs each through
  `upcast` and folds them all by its evolve. It fails where the log
  leaves an event at some version out or holds one its slice declares
  no version of, where a chain is broken, and where the events, upcast,
  no longer fold, naming the event; a new version adds its old shape to
  the log, so the old one keeps folding. `feat-check` refuses a slice
  declaring versions whose conformance test calls no `replays`.
- **Public** adds only that other slices may depend on the latest shape,
  which is fingerprinted. An internal domain event may gain versions
  freely, and never changes an old one.
- **A feat's states**: available, in the catalogue and not built;
  installed; retired, built read-only, its evolve and upcasters kept,
  its commands refused and its queries still answering. A retired
  feat stays in its org's `app.toml`, so its versions, upcasters and
  evolve are built and its chain replayed, and `cella migrate` refuses
  a build lacking a feat its log holds an entry of. A motion may
  reinstate a retired feat.

## Lifecycles

A lifecycle is the commonest rule. A record's statuses are declared
once, and Cella writes the decide and evolve that move between them and
the SQL that holds them, so a lifecycle is enforced twice as any rule
is.

A slice declares it in its models' `status.ts`, with `lifecycle` from
core's models library: the column it is, `<table>.<column>`, its
statuses in order, each in one of the kit's five categories, and its
moves, each command that moves the record by its id, with the statuses
it moves from, the one it moves to and, where it keeps one, the field
it sets to the write's day; and, where it has any, `editable`, the
statuses whose record is edited in place, an update that leaves it in
such a status, as a draft's, being declared and no move.

```ts
// bill/shared/models/status.ts
export const status = lifecycle({
  column: 'bill.status',
  states: [
    { value: 'recorded', category: 'unstarted' },
    { value: 'approved', category: 'started' },
    { value: 'paid', category: 'completed' },
  ],
  moves: {
    'bill:bill:approve': { from: ['recorded'], to: 'approved', stamp: 'approved' },
    'bill:bill:pay': { from: ['approved'], to: 'paid', stamp: 'paid' },
  },
}) satisfies Lifecycle
```

The command that makes the record is no move: the record begins in its
first status, which its column's `DEFAULT` names. A lifecycle declares
one status and one move at least; a status no command moves is a
`CHECK`, no lifecycle. From the declaration, the lifecycle gives:

| | |
|---|---|
| `before` | a rule per move over the record before the write: it is in a status the command moves from. Decide previews by it. |
| `after<S>(op)` | the rule a move implies over the record as the write leaves it: it is in the status the command moves to, and its stamp is the write's day (`today`). Its types hold the state `S` to the lifecycle: it holds the status as one it declares, and, for a move that stamps one, that field and `today` of one type. The slice places it among its rules, and its guard's `WHEN` is it compiled. |
| `step(record, op, day)` | the evolve step: the record in the status it moves to, its stamp the day, refused where it is in none the command moves from. Its type is what it returns: the record with its status the one `op` moves to and its stamp the day's type, the rest as it was, by each move apart where `op` is one of several. A slice's evolve calls it, and keeps the rest of what an event changes. |
| `allows(from, to)` | whether a move leads from one status to the other. |
| the kit | its column and states, a `Lifecycle` the board and the pills draw. |

Its SQL is core db's to write (`lifecycleSql`): the column's `CHECK`,
its statuses listed in order, and the transition its trigger refuses
outside, `(OLD.status, NEW.status) NOT IN ((from, to), …)`, one pair per
status a move leads from, then one, `(draft, draft)`, per status edited
in place. Conformance holds them: `lifecycleUnheld`
finds both, token for token, in the slice's migrations; and
`lifecycleDisagreeing` holds the table as installed to the lifecycle,
in Postgres, each probe rolled back: its one `CHECK` over the status
alone lists the declared statuses; a row in each is inserted, and one
in a status none declares, chosen outside them, is refused by that
`CHECK`; and from a row in each declared status, an update to each
status stands, moving that one row, where a move's `before` rule lets
it and leads there, or it stays in a status edited in place, and is
refused, by a trigger, otherwise. A slice's
conformance runs it on its own table, and with its trigger dropped, a
refusal added or its `CHECK` dropped, to see each named.
`cella check feats` holds its states equal to the column's `CHECK`, as
for any status. Bill's lifecycle is the first so declared, and its
evolve the first to call its step; expense's is the first with a status
edited in place, its draft. Every status a command moves is declared as
one: bill's, expense's, membership's and meeting's, whose
hold and cancel each move a scheduled meeting and stamp its `settled`.
Task's status is a register any move sets, never a move from a status,
and stays a `CHECK`.

## The notary and the log

The notary is the only path that appends to the log: one append is one
Postgres transaction, holding the state and the signed entry, one per
call, its items each with its outcome and its domain events each with
its version ([plural calls](#plural-calls), [trust](../trust.md#one-server)). It refuses an append whose actor holds
no power for the command, whose state has moved on, or that a rule's
SQL refuses, each with the rule's reason and fix. Every append's actor
is a person, a member or an agent, who signs it with their device, but
one kind no person signs: the close of a motion at its deadline, which
the scope signs itself with its server key, by the motion's own terms
([trust](../trust.md#three-kinds-of-action)). A write commits only
rows of the slices its entries span: each op's own slice and the
slices extending it, which register its folds, and those whose
published writes their folds call. At commit the notary refuses a row
any other state table gained, lost or changed in the write's
transaction, naming the table and the slices it spans
([span](../../../apps/org/core/notary/index.md#span)). Whether a command is
confluent, bounded or ordered follows from which commands conflict
([conflicts](../conflicts.md)). The replay folds the log, entry by entry,
into an empty database and rebuilds every slice's state, and it reaches
the same state the live writes did, which `cella test e2e` checks for
every scenario ([folds](commands.md#folds)).
