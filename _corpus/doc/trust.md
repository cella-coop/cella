+++
title = "Trust"
updated = 2027-01-01
+++

# Trust

Each scope — an org, a joint circle of orgs, or a federation — runs its
own server, with its own Postgres database, log and notary. Every piece of
data has exactly one owning scope; anything shared gets a scope of its own.
There is no consensus between servers and nothing to resolve: other scopes
keep signed copies of what concerns them.

Cella is single-tenant and federated, and both protect privacy. No server
holds two scopes, so an org's records sit beside no other org's: no
query, bug or operator of another scope reaches them through a shared
database. Federation (rung 5 of [the ratchet](ratchet.md)) joins scopes by
signed events between their servers, never by pooling their data: a
record leaves its scope only as the signed copy another scope keeps of
what concerns it, and never with the personal data behind its
commitments.

## Three kinds of action

Every change to the records is an action: an actor signs an attempt,
and the notary runs the guards on it before it takes effect. The actor
is a person, a member or an agent signing with their device, in every
entry but one kind no person signs: the close of a motion at its
deadline, which the scope signs itself with its server key in office,
as it signs its chain's head, its actor the scope itself. Its authority
is the motion's own adopted terms, which fixed its deadline, its roll
and its procedure as it was proposed, so the close decides only what
the motion's signed votes say ([keys](#keys-and-addresses)).
Each action declares one of three labels, which says how it contends:

| Label | Path | Examples |
|---|---|---|
| confluent | merges in any order; never waits | edits, comments, votes cast, deposits, time entries |
| bounded | spends a right granted in advance; waits only when the right runs out | budget shares, invoice series, draws |
| ordered | waits for the notary's verdict, and shows Pending until it comes | admissions, adoptions, voids, closing a period |

Until rung 2 every action goes through the server, and nothing reads the
label yet to run an action differently: `write`, `cella.begin` and
`cella.submit` take the same synchronous path whatever an action's label.
The label is in the type from the start, in the feat's
`models/commands.ts`, so that later rungs move confluent and bounded
actions to the clients without a rewrite. On the server a confluent or
bounded action still meets its feat's triggers and guards, so its outcome
may be `Refused` as well as `Settled`; only an ordered action may also be
`Pending`.

A member signs a decision once, and what it carries is persisted with
it. A close carries its effects in the same transaction: every action
the motion passed is written in the close's transaction, in the order
proposed, each an effect citing the close and the action's number, its
actor the member who closed the motion, and judged by its own guards,
by `membership-motion`'s that the motion it cites closed and passed,
and by the motion feat's that the motion's circle holds, on the verdict
date, a collective mandate for the action's power. The graft that
registers a cited action binds it to its subject where the motion's own
action names one: a subscription, a withdrawal or a freeze of capital
is accepted only on a motion that admitted or excluded the member it
names, as terms are copied only from the rule their motion adopted.
What follows a carried action, such as the freeze and the withdrawal of capital that
follow an exit, is an effect in the same transaction citing it, five
deep at most. Each has its own log entry. A motion's admissions are
effects of its close like its other actions, each with the seats it
gives, and each requires the subscription of the member it admits, an
effect citing it. What reacts to any other write, such as an approval's
posting, is the same: an effect committed with the write it follows. A
refused effect is rolled back to its savepoint and recorded as refused
with its reason, and an effect that requires it is forgone with it, its
own reason naming the refusal; the rest stand. So the motion stays
passed, and an admission whose subscription is refused, as under the
statutes' minimum or into a closed month, is forgone with it: no one is
admitted without the capital the statutes ask, and the outcome says
what would fix it. The transaction commits whole or not at all, so a
restart or an abandoned signature never leaves a decision committed
without its effects, and the notary refuses a commit that settles an
effect without one it requires. A scenario kills the server between a
close and what it carries, and between an admission and its
subscription, and finds nothing of either committed, the motion still
open to close ([tests](architecture/sql.md#tests)).

## One server

The notary is software with no legal force: it runs the guards on every
action and alone appends to the log, and a record holds because the org
agreed to it, never because the notary signed it. It lives inside Postgres
as the `cella` extension, built with pgrx
on the pure Rust guards crate (`apps/org/core/notary/rs` over
`apps/org/core/libs/guards/rs`). The pgrx
spike (`research/pgrx/`) showed it builds on NixOS against Postgres 18,
holds one transaction from Node, and keeps a gapless signed log the app's
role cannot write. Installing it needs a superuser, so a scope runs on a
Postgres we operate, never a managed service.

```mermaid
sequenceDiagram
  participant D as Member's device
  participant A as App handler (TypeScript)
  participant N as cella extension
  participant P as Feat schemas
  D->>A: request, signed
  A->>A: permission check
  rect rgba(128, 128, 128, 0.15)
    A->>N: begin; select cella.begin(op, actor, signed request)
    N->>N: signature, device and nonce checked; the transaction is a write's
    A->>P: state change, which only a begun transaction may write
    A->>N: select cella.submit(op, payload, actor, signed request)
    N->>N: signature, device and nonce checked; guards; receipt and verdict signed and appended
    N-->>A: verdict, or a refusal raised
    A->>P: commit if Settled, which only a settled write may; roll back if Refused
  end
  A-->>D: Settled or Refused
```

- **The member signs every decision on their device** (WebCrypto Ed25519):
  a domain-separated message naming the scope, the action, the actor, the
  device, the digest of the request and a single-use nonce
  ([signatures](signatures.md)). `begin` checks it before any state, and
  `submit` again before any guard runs: the signature, then, under the
  log's head lock, that the device is a current key of the actor (the
  keyring, the `person` feat's) and that its nonce was never counted. A forged signature, a revoked or another
  member's device, a reused nonce, a request swapped under a valid
  signature or a payload restating the request otherwise is refused, and
  no verdict number is used. Each receipt keeps the request's salt for
  the owner, so what a member signed can be checked against the payload
  later.
- **An effect's authority is the entry it cites, never a signature of
  its own.** What a decision carries and what reacts to it are effects,
  written in the decision's transaction after its `submit`, each its own
  entry, which names the entry it follows by number and hash in place of
  a receipt. The notary appends one only when the entry it cites was
  appended by the same transaction and `cella.follows` lets its op
  follow that entry's, and runs its guards as for any write
  ([the notary](../../apps/org/core/notary/index.md#effects)). An effect
  its cause requires, refused, forgoes the cause with it, each recorded
  with its reason, and the notary refuses a commit in which a settled
  entry lacks a settled effect it requires
  ([required effects](../../apps/org/core/notary/index.md#required-effects)).
  An auditor checks it from the log alone: the cited entry exists, is of
  the same write and settled, and names the action, a passed motion's
  close and the action's number, or the write a reaction follows; and no
  settled entry lacks an effect it requires.
- **What the close carries out, it carries out alone.** An op the
  close carries out, of a kind in `motion.carries` that `cella.follows`
  lets follow `motion:motion:close`, admitting, seating, granting
  support, installing, settles only as an effect of the cited motion's
  own close, and each of the motion's actions once (`motion.carried`,
  [guards](../../apps/org/feats/motion/index.md#guards)). A crafted
  payload sent through the REST or the cli shell, naming a passed
  motion, carries none of those on its own, and a motion's grant is
  never carried again after a later motion ends it, since a motion
  closes once. Two kinds the close does not carry out are still written
  by a member citing their passed motion, `motion.carried` judging only
  that it closed and passes, and not each of its actions once: approving
  a year's returns
  (`distribution`, `returns:distribution:approve`) and adopting a
  document (`adopt`, `document:document:adopt`).
- **A call is one entry.** Every call is plural, and the notary logs
  it as one entry, signed once: one receipt, one verdict and one
  signature of the member over the call's items together. The entry
  holds each item and its outcome, applied as it is logged, or refused
  by its place with its reason and fix and never its payload,
  its savepoint rolled back where the call is not atomic, which the
  notary checks, refusing a call where a row a refused item wrote
  stands, or a row written after its verdict that no effect claims in
  a savepoint of its own; a
  single-record call is a call of one, so the log has one shape. A call
  where nothing applied, an atomic one with any refusal among them, is
  refused whole and leaves no entry. The fold applies an entry item by
  item ([plural calls](architecture/record-changes.md#plural-calls)).
- **Only the extension's functions may write the log.** No client, script or
  psql session can append to it any other way. Each settled write has one
  receipt, numbered as it arrives, which the notary signs with the member's
  signature and the payload's digest in it; the numbered verdict names
  that receipt by number and hash. Verdicts follow commit order and
  receipts arrival order, so two concurrent writes may settle in the other
  order; what is ordered by receipt (stances, cutoffs) reads the receipt.
  The notary never decides an outcome: an outcome is computed from the
  signed votes, and anyone holding the log can compute it again.
- **The verdict and its state change commit in one transaction.** The
  handler opens it and begins its write, writes the state, calls
  `cella.submit` last and commits once. It opens it only once the
  member's device has signed, on a connection borrowed for the
  transaction alone, so a write waiting on a person holds none. Two of
  the server's eight connections are kept for reading sessions, the
  session read every request makes first, a proof's post among them,
  and the sign-in's; every other borrow shares the other six, so however
  many pages and writes hold those, a person still signs in and a
  device's proof still reaches the run it answers in time. What the
  handler read before the signature binds nothing: the guards read again
  inside the transaction, and `submit` checks the signature, the keyring
  and the nonce under the head lock, so a state changed in between is
  refused, never committed stale. A refusal raises inside `submit`
  (SQLSTATE `09000`), so the transaction cannot commit it: both roll back
  and no number is used. `submit` holds the log's head lock until
  commit, so calling it last keeps ordered writes from queueing behind slow
  transactions. Entries are numbered from that locked head, so an aborted
  write leaves no gap. The log is hash-chained (BLAKE3) and signed
  (Ed25519), so anyone holding it checks that no entry was changed,
  dropped or reordered, and computes an outcome again from its signed
  votes. It folds, too: each action says how its entry applies to the
  state before it, so the log folded entry by entry into an empty
  database rebuilds the scope's non-personal state exactly, every row of
  every feat and graft, the founding's carried rows among them. The fold
  rebuilds structure, never personal values: a personal value is a
  commitment in the log and its value stays in the vault, so a folded
  scope holds each commitment and opens none. A person's own words, a
  motion's title and text, a message or a comment, are such values; a
  document's text is the org's, and its edits' entries carry it. Every
  action folds, which `cella check feats` holds, and every e2e scenario's
  log is folded and compared after it, but those that stage around the
  notary what their logged writes build on. The vault's sweep redacts on
  no write, so a swept scope folds to the commitments it has since
  redacted ([folds](architecture/commands.md#folds)). The fold streams the log,
  its memory bounded whatever the log's length. Each action's fold is
  versioned as a guard is: an entry folds by the version in force when it
  was written, so two engines at different versions fold one log to the
  same state. Every so many entries the fold records a checkpoint, the
  hash of the non-personal state at that entry, a multiset hash of each
  table's rows the fold keeps as it writes, so a checkpoint costs what
  changed since the last one, never the state's size, and a verification, a move
  to another host or a witness starts from a trusted checkpoint, never
  from the first entry. A checkpoint holds the entries and receipts up to
  it, which a verification starting there trusts and never reads: each
  receipt keeps the entry that names it, so it reads only the receipts
  keeping an entry after the checkpoint's, and still finds a receipt no
  entry names, wherever its number falls, by the index of those keeping
  none. `cella test e2e fold` runs Lanterne's year, folds
  its log into a fresh database and compares the two, which must match
  exactly, so a write that changes state its entry does not carry fails
  the day it is written; its scale tier folds a generated scope of ten
  million entries and fails on memory that grows with the log or a
  re-fold from the latest checkpoint over its bound, and passed at full
  size on the box on 14 Nov 2026 ([tests](architecture/sql.md#tests)). A scope still comes
  back from its backup and its keys ([operations](operations.md)), never
  by folding its log, and the log proves the history of what came back.
  A Merkle tree over the log (RFC 9162), giving inclusion and consistency
  proofs, is not built: it arrives with federation, when a scope must let
  another check its copy without replaying the whole log, its signed tree
  heads naming the checkpoints' state hashes at the entries they cover.
- **State changes only inside a write.** The handler opens its
  transaction with `cella.begin(op, actor, signed)` before any state, the
  signed request `submit` takes: `begin` checks its signature over the
  action, the actor and the device, that its nonce was never counted and
  that the device is a current key of the actor, and refuses it
  otherwise, so no transaction opens a write without a member's
  signature for it. Two writes sign with a device the keyring does not
  hold as they begin: the founding, on an empty log, and an invitation's
  take-up, whose op its slice lists as enrolling its signer
  (`cella.lets_enrol`); each enrols that device in its own state, and
  `submit` asks the keyring after it (how each reads is below). `submit`
  settles only the write begun, by the same action, actor, device, nonce
  and signature. Every table a feat or a graft makes is registered in
  `cella.state` as it is made, and the notary's constraint trigger on it
  refuses (SQLSTATE `09000`) a row inserted, updated or deleted, or a
  truncate, in a transaction no `begin` opened. A begun transaction
  commits only with its verdict, so a handler that skips `submit`, or
  rolls its verdict back to a savepoint, commits nothing, and a `psql`
  session, as the app's role or as a superuser, writes no state. A
  write commits only rows of the slices its entries span, each
  op's own slice and those extending it, which register its folds, and
  those whose published writes their folds call: at commit the notary
  refuses a row any other state table gained, lost or changed, naming
  the table, so the app's role cannot plant a device, a tenure or a
  mandate beside a signed write of another feat
  ([span](../../apps/org/core/notary/index.md#span)). Within those
  slices the keyring and authority change only through their owners:
  the app's role holds no insert, update or delete on `person.device`,
  `circle.tenure` or `circle.mandate`, each changed only
  by its owner's functions, which run as their owner and declare their
  audience, so a handler enrols, revokes, seats, ends, issues and
  withdraws only as those functions do
  ([person](../../apps/org/core/feats/person/index.md#schema),
  [circle](../../apps/org/core/feats/circle/index.md#schema)). The
  migrations, which change the schema and its registries, and the slice
  tests, which test a slice's SQL below the notary, write with
  `cella.unbound`, which only a superuser may set; erasure's redactions
  are the notary's own. What an org is when its log begins comes in as
  a write too: the founding, below.
- **The first entry founds the org.** One write, the founding
  (`membership-motion:scope:found`), settles on an empty log alone, so a scope is
  founded once and a second founding is refused. It names the legal
  form the org chose, one cella offers, and the template its founding
  motion started from, if any, by the generator's version, its
  parameters and its hash, the parameters naming that same form
  ([templates](architecture/policies.md#templates)), and brings in its founders, as
  persons with their devices and their memberships; the assembly,
  with each founder seated in it; and the root's founding motion, which
  its founders decided and which adopts the first policies, each taking
  a default of that form and none of another's, among them the
  procedure the root decides by. Its guards hold it, once its state is
  written, to one assembly that decides by a procedure a policy in
  force there makes; to every founder, each member whose membership
  began by the day the founding motion closed, seated in the root with
  a vote that day; to a founding motion, which the founding names,
  closed in the root, carried by its procedure with a stance from every
  founder, and adopting the policies that take the form's defaults; and
  to a signer who is a founder, enrolled by a device the founding
  brings. A founding with no procedure for its root, no founding
  motion, a motion its founders did not decide, a founder with no seat,
  or a signer with no vote there, is refused, saying which, and leaves
  the log empty. A mock org's founding
  also carries the state it held before its log, as Lanterne's seed
  does, and its entry carries every row of it, each personal value as
  its commitment, so the fold rebuilds what it founded
  ([folds](architecture/commands.md#folds)); a real org's records come in after it, by imports,
  below. Every later entry but an imported one passes the
  guards the founding's policies set: none is allowed because the
  founding allowed it. What a founding must carry is not yet ruled:
  the operator's ruling of 1 November 2026 makes it the one first
  entry, on an empty log, that brings in the founders, the root circle,
  its procedure and the first policies from the chosen form, and leaves
  what it must carry to be worked out, so the rest of what it carries
  and every guard that holds it is the building lane's reading, as the
  legal sources of [legal forms](forms.md) are.
- **An import is an act, and its provenance is claimed, not
  witnessed.** An org's records from before cella come in by a motion
  that grants an import key a one-off mandate scoped to its batch, its
  source and the slices it writes; the notary opens the batch only under
  a batch mandate standing that day, and retires the key as it does, so
  a second batch under it is refused
  ([imports](../../apps/org/core/notary/index.md#imports)). An imported
  entry is signed by its import key, never by a member's device, and
  its actor is the circle or the role that ran the import, the key
  acting for them: the log proves who brought each record in, under
  which motion and when, and that nothing was added to the batch after.
  What the entry says of the record's past, its author and its original
  date, each known, inferred or unknown, is the importer's claim, which
  the log keeps and never witnesses; unknown stays unknown, never the
  importer's name. An imported entry is checked for its shape, never
  judged by today's guards, so what an org decided under its own rules
  before cella is not refused by its rules now; it answers to the motion
  that granted its batch instead. The state a founding carries is such an
  import, its author and date unknown.
- **Order comes from receipts, never from clocks.** A member's latest stance
  is the one with the highest receipt number, not the latest date.
- **The scope's key** is read from a file only the database's superuser can
  read; the scope's address, which every write signature names, is the
  `cella.scope` setting.
- **A fault in the extension stays bounded.** A Rust panic becomes an
  ordinary error that aborts the transaction. A hard crash makes Postgres
  restart every connection in the scope, in about 0.2 s, and lose nothing
  committed.
- **A scope's database is the unit** that moves, backs up and restores: state,
  log, guards and the notary's key together. The notary is a layer under
  every feat, not a feat, and has no writes of its own; moving it is moving
  the database to another host, which arrives at rung 6
  ([ratchet](ratchet.md#moving-a-notary)).
- **Circles, roles, tenures and mandates are core**, as groups are in
  standard RBAC: every feat builds on them, and the notary knows none of
  them. Whether a seat counts on a day, and who may use a power, are core's,
  read by its graft joining the circles to the people, as each kind of person says what bars a seat
  ([architecture](architecture/feats.md#circles-are-core)).
- **Who may write is checked by a guard like any other.** Each op that needs a power
  names it in `cella.power`, registered by its feat or by core's circles;
  core's circle-person graft, which reads the seats, attaches a guard
  to every such op that the actor holds, on the verdict date, a seat
  (core's, read from the circles' members and the roles' tenures) whose role has a mandate granting the power,
  whose scope covers the owning circle of the record the write's
  payload names, read from the record itself by the owning resolver its
  slice registers for every op on a record that exists, so neither a
  handler's payload nor a crafted one chooses it: a payload naming
  another circle than the record's, signed by the member as it is, is
  judged over the record's own circle and refused where the actor holds
  no power there, naming that circle. A write making a record is judged
  over the circle the payload names, where the record will sit, as is
  one whose record is a circle or keyed by the circle it names, the
  root's where it names none, and an op registered the root's by design
  over the root's, whatever circle its payload names; within its limit for
  the write's amount, or a legal mandate of the org's legal form granting
  it, held by every person the org knows, or by the members of the root
  circle or of every circle, as `circle_person.lawful` reads that day,
  and judged by its scope alone. A graft's command that binds records of other circles needs,
  as well, the power each bound record's feat names over that record's
  circle, judged the same way. It is the one guard that reads a permission's scope; a
  record's owning circle grants nothing by itself, and a seat in it
  nothing without a mandate. What is the actor's own (a profile, a device, their time, a
  claim) needs a mandate or a legal mandate granting its power, over its
  holder's own alone (`{scope: holder}`) where the op registers whose
  record it is, and the feat's guard that the record is theirs where it
  does not yet; a legal mandate opens no one else's rows to read. A write a passed motion carries (an
  admission, an adoption, a seat) names its power in `motion.cites`
  instead, registered by the graft that cites the motion, and needs a
  collective mandate: the motion feat attaches a guard to every such op
  that the cited motion's circle holds, on the verdict date, a mandate
  on the circle itself granting the power, as it checked when the
  motion was proposed. A stance needs `vote`, the power a motion's
  procedure gives the seats on its roll, in `motion.stance_power`:
  the motion feat's guard `motion.on_roll` holds it to someone on the roll
  whose seat counts on the verdict date. The one write with no power is
  the log's first entry, the founding, since no policy is adopted
  before it: its label declares the check `first` and a guard
  enforces it, and `cella check feats` refuses an action that names
  neither, so nothing is allowed by omission. Money leaves a cash account only through writes with their
  own power and a guard that checks the entry is exactly what they say:
  `transaction.pay` and `expense.reimburse` within their power's limit,
  `payslip:run.pay` and `account:capital.repay` under their power, and
  `account.draw` within the member's own draw limit. A mandate's budget, a total over a month or a
  year, is checked by the graft that sees what spends it:
  `expense-membership` sums an approver's approvals.
- **Who may read is a row-level policy in the database.** Every
  connection the server lends reads as the session's person: each borrow
  is a transaction that sets `cella.actor` from the session for itself
  alone before any query, so it clears itself at commit or rollback and
  no connection goes back to the pool reading as anyone; a write's
  transaction is its borrow's, and `write` sets the actor again in it
  (`cella.reader()`). Reading follows the mandates: every
  record table keeps row-level security for the app role, core's
  row-level policy by its owning circle, and a person reads a record
  only by a mandate whose scope covers that circle, for `read`, the
  read group's power, or for a power the record's feat names as reading
  its rows in `cella.reading`, as its actions name theirs in
  `cella.power`; the membership feat, as `cella.authority`, says which
  circles a power's mandates cover for a person on the verdict date,
  on seats that count (`circle_person.covered`). Ownership grants nothing,
  and a seat in a circle nothing without a mandate: Lanterne grants the
  members of every circle `read` on their own circle and on the
  assembly, so Inès, in Web and no member, reads Web's expenses and the
  assembly's, and not Marketing's, while every member reads every
  circle's by open books, `read` on the members of the assembly. Each
  table holding a person's pay, time, capital, personal files or a
  capital account's lines has a row-level policy of its own in place
  of core's, which `read` opens nothing of. The person reads their own
  rows. The powers its feat names read those of the circles their
  mandates cover: the payroll powers read pay, `approve-time` time, so
  Web's lead reads Web's time alone, the books' and capital's powers
  capital. What the law gives every member to read, the year's accounts
  and the activity report, needs no mandate: the statements sum the
  whole for every reader, below. A graft that knows whose a row is opens it further
  (`cella.reach`): `account-transaction` opens the lines on the org's
  own accounts to every member and a capital account's to its holder, and
  `expense-file` receipts to the powers over
  what they record. No one signed in reads none of it. A view the app reads
  reads as its reader, so these policies hold through it, or is
  declared shared and shows only what every member reads
  ([SQL](architecture/sql.md)). A stance on a
  secret ballot is read by its member alone, under no power; a
  motion's tally, read by everyone, stays sealed until its close
  ([ballots](../../apps/org/feats/motion/index.md#ballots)). A write's
  transaction reads the whole state, whoever asked for it (`cella.writing()`):
  the notary judges whether they may, and a write's state must not depend
  on who wrote it. A transaction is a write's only where `cella.begin`
  opened it after checking the write's signature, its device a current
  key of the actor, as the notary's own state says, never a setting a
  role sets: the app's role setting `cella.writing` by hand is refused,
  since only a superuser may set it, and reads no payslip or secret
  ballot it could not before. A dry run, which no one signs, opens with
  `cella.rehearse` and reads as its reader, and so does an invitation's
  take-up, whose device the keyring does not hold as it begins; the
  founding, on an empty log, reads as a write's, nothing being written
  yet. What a command decides on it loads before that transaction, as
  its reader, under these policies: a record they cannot
  read is refused as a missing one is, in the same words, so a refusal
  never tells that a record exists. Every slice's handlers load so,
  feats', core feats' and grafts' alike
  ([handlers](architecture/code.md#handlers)). The guards role reads
  everything, in a dry run as in a write: a guard judging the whole, as
  transaction's balance sums every line of an entry, reads all of it as
  the guards role does whatever transaction it runs in, running as its
  owner and never owned by that role, which owns nothing, and says a dry run only
  its verdict, never a figure its reader cannot read
  ([schema](../../apps/org/feats/transaction/index.md#schema)). The statements,
  rubric by rubric, an entry's amount, a project's burn, a
  distribution's divisions, a motion's tally and the year's return to the federation sum
  the whole for every reader, as functions running as their owner; the
  figures behind them read as their rows do. The server acts as
  `cella_app` whatever role it logs in as, so an owner's or a
  superuser's login reads no further. A record's custom fields and
  their values, which the app reads only through field's functions that
  run as their owner, are served only where those functions find the
  reader reads the record: each finds the record's circle by its feat's
  holder and judges the reader's read there itself, never by a circle
  or a row its caller names, so a connection asking for a record it does
  not read is served nothing of it
  ([field](../../apps/org/core/feats/field/index.md#reads)). What a
  collection's rows add from
  the log, each row's Created, Updated, Created by and Updated by, the
  dates and actors of its first and latest entries
  ([db](../../apps/org/core/libs/db/index.md)), is read for the rows the
  reader's row-level policies already let them read, by `cella.made`,
  which the app alone calls, so it opens nothing a policy hides. The
  log's dates, actors and ops are every reader's; the ids of the records
  an entry is about are a reader's only where they read the record:
  `cella.records(n)` looks each up in its record's table as the reader,
  and leaves out one they cannot read, so Activity draws that entry's
  record as Restricted, never its id, and nothing tells a reader that a
  record they cannot read exists. The log's `form` is the owner's alone, and an
  entry's payload, its commitments opened from the vault, opens only
  through `cella.disclosed(n)`: to the entry's writer, to the person
  every commitment in it is about where it makes one, or to a holder of
  the power its action needs over the owning circle of the record its
  write concerns, and of each record it binds, by each one's power, a
  mandate scoped to one circle opening that circle's
  entries and no other's. That circle is resolved before the power is
  asked, as the power's guard resolved it when the write was made: read
  from the record where the write's slice registered how, as a comment's
  from its task, otherwise the circle the write names, and the root's
  where it names none. An entry whose record's circle cannot be resolved
  opens to no holder, only to its writer and the people its commitments
  are about. An entry that commits to no one opens to
  its writer and its power's holders alone, never to every reader: what
  a slice shows its record's readers of a write, it keeps in its own
  rows, read under their row-level policies.
- **Confluent writes are logged in signed batches** once devices queue
  them offline (rung 2); until then each goes through the server's guards
  on its own.

## Guards

The extension is cella core's semantics exposed as SQL, wrapping the Rust
guards crate, which also compiles to WASM for browsers, devices and auditors:

- types: `cella.amount`, positive cents; balances are signed and derived;
- aggregates: `cella.consent`, `cella.majority`, …; an outcome is folded from
  the votes, never stored;
- the action being judged: `cella.action()`, its id, `cella.actor()` and
  `cella.device()`;
  whether the actor may use a power is not a primitive but the
  composed guard of core's `circle-person`, `circle_person.may(actor, power,
  cents, about, day)`, since only that graft sees both mandates and
  whether a seat counts, over a record of the circle `about`;
- trigger functions that feats and grafts attach: entries balance, periods
  are open;
- time: `cella.verdict_date()`, never `now()`;
- the notary: `cella.submit`, log verification, proofs.

Guards come in four layers:

| Layer | Who changes it | Written as |
|---|---|---|
| Primitives | us, by release | Rust: the `cella.*` types, aggregates and functions |
| Composed guards | power users and module developers, adopted by motion | `LANGUAGE sql` functions over the primitives, in the declared subset |
| Parameters | circles and the assembly, by motion | policies, whose values guards read from the rows they are copied into: mandates, limits, the procedure each circle uses |
| Members' view | members | forms that read back as sentences |

The law for each legal form is ours to write, as primitives and composed
guards. An org's own guards live in custom feats, each with its own schema,
enabled by motion.

Composed guards are written in a declared subset of SQL: `SELECT`, joins
over the scope's tables, `FILTER`, a closed list of aggregates and the
`cella.*` primitives; no `now()` or `random()`, no recursion, no DDL, no
writes. Each guard is written as a `BEGIN ATOMIC` body. At rung 1 no one
place holds the whole subset. `cella check feats` parses each guard's SQL
with libpg_query at commit time and refuses a reference outside the
schemas its feat or graft may read, a write to a table outside its own
schema or to `cella.*` but to register, a call to the clock or to
randomness, and a `DO` block; it holds no list of statements, aggregates
or functions, so a guard that writes its own schema, or is outside the
subset in any other way, passes it. At run time a guard runs as
`cella_guards`, which can write nothing (below), so any write fails when
it runs. Recursion, the closed list of aggregates and the
`BEGIN ATOMIC` form are held by review alone, and nothing checks a guard
again once a motion adopts it. Resolving a guard's dependencies against
Postgres's catalogue, which would see the casts and operators the parser
cannot, is research only (`research/pgrx/`), not yet part of the check. No
timeout bounds a guard's evaluation yet. The log records the text and
version of every guard that decided a verdict.

A guard runs as `cella_guards`, never with the extension owner's rights:
`submit` switches to that role in a security-restricted operation around
each guard, as Postgres does for a security-definer function. The role
reads only what each feat and graft grants it, its own schema, and can
write nothing, take no receipt, call no `submit`, and read neither the key
file nor its setting. A guard declared `SECURITY DEFINER` is refused.

SQL is the source of truth for guards. The browser may preview a guard
through the WASM primitives but never re-implements one in TypeScript.

PGlite, Postgres compiled to WASM, cannot load a pgrx extension. On a device
the primitives first run beside it, as WASM in JavaScript, and composed guards
wait. To bring them onto devices, the same pure crate is compiled for
PGlite's toolchain and wrapped in a thin C binding that registers the same
`cella.*` surface; that binding is research for rung 7.

Five catches keep local-first (rung 7) open, so that composed guards can run
without the server's Postgres on a later runtime:

- the declared subset;
- the primitives in a pure Rust crate with no pgrx in it, so devices get
  them as WASM;
- the extension's SQL surface declared in one place: a fixed list of types,
  functions, aggregates and operators, each a thin wrapper over the crate
  with no logic of its own, so a second binding only wraps the list;
- each guard's text and version in the log;
- a conformance suite, Lanterne's cases and their expected verdicts,
  runnable against any engine: Postgres, PGlite, or a future runtime.

Until the native client (rung 4) the host serves the signing code. The pilot
guards against outsiders and later tampering, not against the host, and
makes no claim that the host cannot forge a vote.

## Keys and addresses

- Members have device keys from day one. A key is enrolled by the member's
  current key; rotating keys keeps the address. A member's first device
  is made when they take up their invitation by its one-time link: their
  browser makes the key, in Ed25519, and the acceptance it signs enrols
  it, naming it Ed25519, its log entry committing to the key and the
  link.
  Enrolment and revocation are ordered, and the keyring is read under the
  log's head lock, so a revocation that settled first is always seen.
- Each scope has a server key and stable addresses (`ana@coop-a`), so
  federation adds to the design rather than changing it.
- **The scope signs one kind of action of its own**, the close of a
  motion at its deadline. The notary signs it with the key in office,
  under a tag of its own, its actor the scope's address and its device
  the key's public half, and accepts the scope's key only on an action
  a slice lists in `cella.scope_acts`, the motion feat's
  `motion:motion:close` alone, refusing it on any other and naming the
  action. The motion feat's guards hold such a close only on a motion
  whose deadline has passed, and the guards that judge an actor's power
  hold it by the motion's own terms, never by a mandate, and hold
  nothing else the scope signs. The log shows the entry as the scope's,
  never as a person's, and `cella.verify_log` checks its signature by
  the key `cella.signer` holds in office at its entry
  ([signatures](signatures.md#an-action-the-scope-signs)).
- Every key carries a named algorithm, stored with it when it is
  enrolled, and the notary verifies a signature by that name, never by
  the key's length ([signatures](signatures.md#a-devices-algorithm)). A
  device signs in Ed25519 or in ECDSA over P-256, the algorithm hardware
  holds, its line in the keyring naming which, and the notary verifies
  both alike. The root signs in Ed25519 for now, where the notary signs
  receipts and log entries with the scope's key. Each names its
  signer, the key in office at its entry, by its id in `cella.signer`,
  which keeps every key the notary has signed with, each naming its
  algorithm: the log verifies from
  what it stores after its key file is rotated or lost, and a retired
  key never signs again ([operations](operations.md#keys)).
- **A scope names the algorithms it accepts**, each with an optional
  last day, for enrolling a key and for signing a new write alike: a key
  enrolled, or a write signed, in an algorithm the list does not accept
  on its verdict date is refused, saying to enrol a key in one it
  accepts, and an entry already in the log stays valid whatever the list
  later says. *Proposed*: the operator sets it for one scope, never a
  member or a motion ([signatures](signatures.md#the-algorithms-a-scope-accepts)).
- **Every thousand entries the scope signs its chain's head in Ed25519
  and ML-DSA-65.** At each entry whose number is a multiple of
  `cella.head_every`, 1,000 unset, the notary signs the hash of the entry
  it has reached with the key in office, in each algorithm it holds, a
  set of signatures each named by its algorithm, kept beside the log and
  outside every entry's hash, so heads add to the log and rewrite
  nothing. A head covers every entry beneath it through the chain: one
  signed in ML-DSA-65 before a curve breaks keeps each entry under it, and
  each Ed25519 signature in it, good evidence, at about 3.4 KB a thousand
  entries. Anyone checking the log checks each head by the signatures
  whose algorithms they know. The scope's ML-DSA-65 key derives from
  nothing: its seed is drawn on its own beside the Ed25519 seed, so a
  break that recovers the Ed25519 key learns nothing of it and the heads
  stand. Both seeds are held in one key file under one protection, and
  rotate together by a new file ([signatures](signatures.md#a-signed-head)). The key in
  office still signs each receipt and entry in Ed25519, and members' keys
  are Ed25519 or P-256; org's `core/libs/crypto` holds ML-DSA-44 behind its
  signing seam, and hybrid X25519 + ML-KEM-768 encryption.
- Every signed artifact names its binding (parent, sequence, audience or
  freshness), and each signed type is domain-separated; the register of
  signed types, their tags and bindings is [signatures](signatures.md).
- *accepted*: thresholds are policies a motion adopted, signed in the
  log, never flags or unsigned config, and no one holds a group's key
  alone. No threshold write is built yet: org's `core/libs/crypto` holds
  the Shamir primitive alone ([signatures](signatures.md#not-yet-signed)).
- *accepted*: lost keys are recovered from guardian shares. No guardian
  or recovery write is built yet.
- **A person signs in with a device, and the browser signs every write.**
  The browser keeps each device's key in IndexedDB, made by WebCrypto and
  not exportable. To sign in, the device signs the server's single-use
  challenge ([signatures](signatures.md#a-sessions-opening)); the server
  keeps the session in a cookie it MACs, and every route but the sign-in
  and an invitation's link needs one whose device is still current. A
  write from a page runs on the server while the browser signs: each
  time a handler signs, the post is answered with what to sign, the action,
  the request made plain and the scope, actor and device, and the browser
  signs it with that device and posts the proof back to the run it
  answers, which only the session that started it may. A client with no
  page signs the same way: it signs in with its device as the sign-in
  page does, posts a command as JSON to `POST /api/<feat>/<verb>`, and
  is answered with what to sign until it is answered with the outcome
  ([remote functions](architecture/package.md#remote-functions)); the endpoint
  takes JSON alone, so no other site's page posts to it with a member's
  cookie. The server holds no member's key, and no agent's.
- **An agent signs as a person does**, with its own device key, held
  where the agent runs, never by the server: the operating system's
  keystore keeps it, the Secret Service on Linux, on disk in the
  person's keyring and never in a plain file, and `cella mcp` reads it
  there as it starts, making it there once where the keystore keeps
  none, holding it unextractable in its own process, and refusing to
  start where no keystore answers
  ([the MCP shell](../../apps/org/core/shells/mcp/index.md#the-keystore)).
  Any program running as the person can read the key out of the
  keystore, so it is not non-exportable: only hardware makes a key no
  program reads out, and hardware holds P-256, which the notary verifies
  ([signatures](signatures.md#a-devices-algorithm)); no shell keeps a key
  there yet.
  A restart signs by the same enrolled key. Only a signed write of whoever
  answers for its operator enrols it, `circle-person:device:enrol`, and
  revokes it, `circle-person:device:unenrol`, the next write it signs
  refused; an agent enrols and revokes none, so a taken key enrols no
  other ([the agent's device](../../apps/org/core/grafts/circle-person/index.md#the-agents-device)).
  The key has no end date: what ends is the agent's mandate. Whoever
  answers for its operator grants it for one to seven whole days; the
  agent renews it before it ends, signed by its own key, which proves
  it holds the key, with no person signing in; and whoever answers for
  its operator revokes it, the agent's next write refused. A mandate
  past its end or revoked is renewed by no one, and only a new grant
  restores it, so a taken key keeps nothing its operator let run out
  ([agents](architecture/agents.md#every-agent-has-an-operator)).
- **Support signs as a person does too.** Someone at a support
  organisation acts in an org only under a support mandate, a motion's
  grant of one role in one circle to them by name, until a day at most
  30 days on, which a later motion ends sooner; they sign every write
  with their own device key, in the browser as anyone does, so no
  credential is shared and every write is an entry naming them. Their
  key has no end date: what ends is the mandate, and a motion granting
  it again renews it ([support
  mandates](../../apps/org/core/grafts/circle-person/index.md#support-mandates)).
  No write enrols an outside person's first device yet.

## What a motion adopts

A motion that adopts a document names its content, not a row: the
BLAKE3 of the version's canonical form, which anyone holding the version
can compute again without cella. A document is a Loro tree of blocks; its
canonical form is that tree as JSON per RFC 8785 (JCS): the blocks in
reading order, each with its type, the props its type keeps, its text as
runs with their marks, and its children, block ids left out, so documents
that read the same hash the same however they were made. Numbers are
safe integers; a document holding anything else has no canonical form
and cannot be saved as a version.

The database computes it, from the Loro snapshot a version keeps, in the
`cella` extension (`cella.document_canonical`, `cella.document_hash`, on
the `loro` crate pinned to the browser's `loro-crdt`); the server never
takes a hash from a client. The browser computes the same bytes to
preview the hash while members edit, and the document feat's tests hold
the two to the same bytes. An adoption's log entry commits to the hash,
and `document-motion`'s guard refuses to adopt a version that hashes
otherwise than the motion names.

A motion that adopts a policy names its sentence: the legal wording,
which binds, each value marked once in it, and perhaps a friendly one
beside it, which never binds ([policies](architecture/policies.md)). The
register keeps both, and the BLAKE3 of the two as a JSON array
(`policy.hash`); the adoption's log entry names the policy, and the
motion feat's guard refuses a policy whose wordings hash otherwise than
the motion carries them. The guards role reads a policy's values and
never its wording: a guard reads the values the feat that reads a kind of
policy copied into its own rows, so what binds is the sentence the
members adopted, and what a guard checks is a column.

The statutes are no text a motion names: they are the assembly's
policies in order, generated from the register
([policies](architecture/policies.md)). Each adoption or ending of one
of them is followed by a write citing the motion that generates them
anew, saves them as a version and adopts it; its log entry commits to
the version's hash, as any adoption's does, and the document feat's
guard holds the version to the register: every policy of the circle in
force that day reads in it, as it reads, and no other of its policies.
Anyone holding the version computes the hash again, and no hand edits a
generated version or saves one.

## Personal data

Personal data stays out of the log. Each entry holds commitments, each with
a fresh salt; the data and its salt sit in a vault, encrypted per member,
retention class and year. Erasure deletes the row and its salt, destroys the
keys that expired, and writes an erasure entry; the log still verifies and
folds the gap to `redacted`. Books and payroll are restricted rather than
erased until their legal clock runs out.

- **What is personal is declared, column by column.** Each feat registers
  its personal columns in `cella.personal` with a retention class and the
  column naming whose it is, and declares every other column the feat
  check suspects (a name, an email, a phone, an address, a salary, a
  receipt) not personal, with a column comment. `cella check feats`
  refuses a suspect column declared neither way.
- **What the log keeps.** A handler marks each personal value in its
  payload; `cella.submit` replaces it with a commitment, the BLAKE3 under
  its own domain of a fresh 256-bit salt and the value, and seals the
  value and the salt in the vault under the subject's key for the class
  and the year. The entry's digest and its stored payload hold the
  commitment, never the value ([signatures](signatures.md#digests)). The
  request the member signs is hashed with a fresh salt of its own, so its
  digest in the receipt confirms no guess either.
- **Free text is its author's.** A body, a comment or a note is free
  text, and no tool can tell sanely, without a model reading it, what
  personal data a sentence holds: what someone writes there is theirs to
  keep fit to be logged, and a body's snapshot and a comment's text
  enter the log as written. A body on a record about a person or party
  is the exception, since what is written there is about them: its
  slice declares it personal, and its save seals the snapshot in the
  vault under whom the record is about and logs its commitment alone
  ([personal bodies](../../apps/org/core/libs/body/index.md#personal-bodies)).
  What cella controls is the structured
  reference: a mention names a core person by their address, the
  pseudonym every entry names them by, never by their name, which the
  thread reads as it stands, so erasing the person's name erases what
  every mention of them reads.
- **Who reads a row is its table's policy.** Every table a slice makes
  is under row-level security, enabled and forced, and every policy that
  reads it is of a pattern the check knows: the owning circle's, the
  reader's own row, a graft's reach, or a row of a table of its own; one
  that opens rows to every reader is declared, with its why. A table of
  pay, time, capital, files or a capital account's lines replaces core's
  policy with the personal row's, which `read` opens nothing of
  ([reading](architecture/graft-placement.md#reading)). A test generated for every feat
  and graft reads each of its tables, views and definer functions as a
  person signed in with no mandate, on a seeded Lanterne, and sees
  nothing but what is declared shared ([tests](architecture/sql.md#tests)).
- **A secret ballot's stances.** A stance on a secret ballot is logged
  as a commitment, its member the subject, so the log says who gave a
  stance and when, as every entry names its actor, and never which; an
  open ballot's are logged as given. A motion's procedure says which
  ballot it takes, and a proposal may name the other
  ([ballots](../../apps/org/feats/motion/index.md#ballots)).
- **Pay, time and capital.** A time entry's minutes, as it is logged and
  as it is corrected; each payslip's figures and minutes, in the payload
  of the run that prepares them; each worker's part of a year's work
  share, in the payload that approves it, and the shares it buys them
  and their amount, in the payload that employs it; and the amount of a
  capital payment in, a capital withdrawal and a draw, and a spread's
  instalment, in its spread and in the pay that withholds it, are logged
  as commitments, their member the subject, and nowhere else in the
  entry: a write that posts one keeps each of its lines in its payload,
  a personal line's amount as its commitment, so its fold posts the
  commitment and the vault holds the figure. So an entry's digest
  confirms no guess at a colleague's pay, time or capital, and the vault
  opens the figure to whoever `cella.disclosed` lets read it. A guard
  reads such a figure from the row its write made, since the commitment
  is all the payload gives it; that the two hold the same figure is the
  handler's to keep, and the vault shows it to an audit. A time entry's
  note says what the time was spent on, a work record, and is logged as
  written. The register of members who holds how many shares stays
  every member's, so the write that employs a part keeps what its member
  holds after it, and a repayment's amount is logged as given, so the
  withdrawal that draws repayments up keeps them as given too
  ([current limits](#current-limits)).
- **A figure that is both a person's and the org's is personal, an
  open question.** A draw, a pay, a capital payment in or withdrawn and
  a part of the returns is a member's and also a line of the org's books,
  which every member reads. They are kept personal, in the vault behind
  their commitments, and the log carries no plain figure of them; whether
  some of them are the org's to log plain is open, and keeping them
  personal is the choice that is easier to undo.
- **The keys.** A vault key is 32 random bytes per subject, class and
  year, sealed (XChaCha20-Poly1305) under a wrap key derived from the
  vault's own key file, kept apart from the notary's seed, so the
  database alone, without that file, opens nothing, and either key
  rotates without the other ([operations](operations.md#keys)).
  Each vault key names the wrap key that sealed it, and a rotated wrap
  key is kept, and carried by every backup, until no restore point older
  than its rotation is kept, so a restore opens what it restores.
  Destroying a key makes every value it sealed unreadable.
- **The classes and their clocks**, `cella.retention`: `profile`
  and `contact`, erased when asked; `payroll`, kept five years (Code du
  travail, art. L3243-4, the employer's copy of each payslip);
  `expense-receipt` and `books`, kept ten years (Code de commerce, art.
  L123-22, accounting documents and supporting vouchers). A clock runs
  in whole years past the end of the year it starts in, as the books'
  runs from the close of the financial year.
- **A file is personal data whole.** A receipt, an employment record or
  a member's record is kept in the file feat's part for its class, its
  name and bytes registered there; the log holds commitments to its name
  and its BLAKE3, never the bytes, and erasure empties them. Who may open
  one is a guard, the file feat's and the grafts' that see a power over
  what it records.
- **Erasure** is a write: `membership:member:erase`, a former member's
  own, by the legal mandate `erase-own-data`, every person's where the
  org's legal form enacts it, for all their personal
  data, the person's profile with it; `person:person:forget`, the
  person's own, for their optional contact fields; `contact:contact:erase`, under the
  `erase-personal-data` power, for a person among the contacts. No one
  erases another member, and no motion decides it: erasure is the
  person's own, by the legal mandate the GDPR gives (art. 17), within the holds the law keeps, art.
  17(3)(b), a legal obligation, and (e), legal claims. So a member who
  has not left is not erased, since the org keeps its register of
  members, and their payroll, receipts and books are restricted, not
  erased. That reading of the law waits on a lawyer, as every default's
  does ([legal forms](forms.md)). Each
  erases the subject's erasable classes at once, keys, salts and values,
  and redacts their columns in the read models; the restricted classes
  stay until `cella vault sweep` finds their clock out. A personal body
  goes with its class: the key that sealed its snapshots is destroyed,
  the record's body is redacted to none and reads as erased, and the
  entry of each save stays, its commitment opening to nothing, so the log
  still verifies and folds to the same erased body
  ([personal bodies](../../apps/org/core/libs/body/index.md#personal-bodies)). A tombstone
  refuses any later value of an erased class (EDPB guidelines 02/2025 on
  processing personal data through blockchain technologies: erasure
  must remain possible, so the ledger holds no personal data, only what
  cannot be linked once its key is gone). A restore keeps it: every backup
  carries the scope's tombstones, and a restore re-applies the newest list
  it is given before the database opens, so a backup taken before an
  erasure brings no one erased back
  ([operations](operations.md#backups)).
- **Who is on a page is never kept.** A record page's presence, who else
  has it open, where they point on it and where their editor has its
  caret in its body, lives in the server process's memory alone: it is
  no command, writes no entry and no row, and is gone when the person
  leaves or the process ends. Only a reader of the record sees who is on
  it, where they point or where their caret is, judged as the page's own
  read is, and only a reader can be on it
  ([presence](architecture/the-shell.md#presence)).

## The analytics role

Analytics read the scope through `cella_analytics`, a role apart from the
app's and the guards': it logs in, every transaction it opens is
read-only (`default_transaction_read_only`), it owns nothing and runs
past no row-level security. `cella migrate` grants it SELECT on each
view a slice publishes in its analytical contract, USAGE on that
slice's schema and EXECUTE on each function of that schema its views
call, which Postgres runs as whoever reads the view, as field's view
calls `field.circled`, and nothing else
([analytical contracts](architecture/sql.md#analytical-contracts)); no
migration may grant it more, and the SQL check refuses one that tries.
It may not use `cella` or a slice's schema beyond those views and the
functions they call, so it
calls no write, opens no vault entry and reads no log but its head,
which the analytics port publishes as a view of its own. What every
role reads, the notary's `vault.erased`, it reads too.

A contract's view reads as its owner, so what the role sees is what the
slice agreed to share, not what the row-level policies would show a member:
a personal column only where the view declares it, which erasure redacts
in its table and so in the view, and from a table under row-level
security only sums over everyone or the rows its row-level policy opens to all.
The role reads a declared personal column as it is, so whatever reads
through the role decides whom it shows it to. No view a report reads
shows a figure that is one member's pay, time or capital: a counted
view's contributions do, each person's part of each cell, and the port
alone reads them, inside the run, to withhold a cell, and no report
reads them.

The analytics shell is the role's one client
([architecture](architecture/analytics-shell.md)). It attaches the
scope's database read-only as the role, so whatever reaches the shell
reads what the role reads and writes nothing: a statement that would
write is refused by the attach, then by the role's read-only
transactions, then by its grants. It serves on localhost alone, to
whoever holds its token, a secret file owner-only beside the cluster's
data, and before it serves it shuts every door but the attach: it reads
and writes no file, attaches no other database, loads no extension and
locks its settings. So a token's holder runs SQL over the published
views, and nothing else on the host.

A page reads it only through the port, which takes a report, never SQL,
checks every view, field, join and value against the catalog of what the
role reads, and refuses a personal field the report does not declare
([the port](../../apps/org/core/feats/analytics/index.md#the-check)). A report on a scoped view
reads for its reader alone: the server asks Postgres which circles the
reader's mandates cover, by the row-level policies' own test, and the
port filters the view to those circles' rows and the reader's own, and
refuses a report on a scoped view that names no reader
([the reader](../../apps/org/core/feats/analytics/index.md#the-reader)). A
custom report a member saves names no reader: it is a definition, and
each run of it on its page asks Postgres again as whoever opens it, so a member whose mandate to read a circle ends reads no more
of that circle's rows through a report they saved under it, and their
own still (the e2e scenario `report-reader`). A
shared total of members' own figures is read only as the cells open
books' disclosure values share with every member and those the reader's
own permission opens, each other cell left out before the report sums
it, so no total a run shows is had less a withheld cell
([what is withheld](../../apps/org/core/feats/analytics/index.md#what-is-withheld));
suppression stops that arithmetic, not a difference across two views
over the same people or across time, nor inference from what a reader
knows outside the books. Each run
reads on one snapshot, its Postgres transaction repeatable read, and is
stamped with the log's head it read: the port's `analytics.head`, the
entry's number and hash, is the role's only reach into the notary.

## Current limits

What the build does not yet do, and what lifts each:

- **A superuser can still write state outside a verdict, and a write can
  do more than it says within its slices.** The notary binds every state
  change to a verdict against the app's role, a handler, an import and
  any session that does not unbind, but a superuser can set
  `cella.unbound`, drop the trigger or replicate around it, as a host can
  do anything to a database it runs. The notary refuses at commit a row
  of a slice the write's entries do not span, but within those slices a
  guard checks that it did what its payload names, never that it did
  nothing else, so a handler's bug can change more of its own slices
  under its verdict than its payload says. The log keeps no record of
  which slices a write changed, so `verify_log` cannot tell a log whose
  notary let such a row through from one whose notary refused it. The feats' triggers hold
  the invariants whoever writes. The fold catches a write that does more
  than its entry says in every test run: Lanterne's year writes through
  every action and folds to match row for row, so such a handler fails
  the day it is written ([folds](architecture/commands.md#folds)). In production
  nothing at rung 1 lifts either: the pilot trusts its host's code for
  both, as the ratchet's first rung does.

- **The host serves the signing code and says what to sign.** The browser
  signs the request the server asks it to, one per decision, the close
  of a motion that carries a suspension among them, and shows none of it
  to the member; until the
  native client (rung 4) nothing stops a host serving code that signs
  something else with the keys it serves code to.
- **The host sets the reader.** The app role may set `cella.actor`
  itself, so the row-level policies hold the server's own code to what
  each person may read, not a hostile host; the native client (rung 4)
  and the host's trust (A2) lift this. It reads the whole state only
  inside a write a member signed: `cella.writing()` is the notary's begun
  state, and `begin` checks the write's signature, its nonce and its
  device before it opens one.
- **Some of what concerns a person is every member's.** The register of
  members, who holds how many shares, and the journal's entries with
  their lines on the org's own accounts are read by every member, so
  a colleague's capital paid in shows on the bank's line as an amount;
  an expense, an invoice and a draw's amount the same. A page that sums
  rows shows the sum of those its reader reads, but for the statements,
  an entry's amount, a project's burn, spend and invoicing, the
  divisions and the return to the federation, which sum the whole.
- **The tables' owner reads past their policies.** Forced row-level
  security binds a table's owner, but Postgres exempts a superuser from
  every policy, and the cluster's superuser runs the migrations and owns
  what they make, so a view that reads as its owner and a `SECURITY
  DEFINER` function read every row. A tool checks the tables' policies,
  and refuses a definer function that returns rows, and a view, unless
  it reads as its reader or is declared shared, summing the whole or
  filtering its rows by its reader's test, or a function keyed by a
  secret its caller holds. The app role reads views of those two kinds
  and no other, as the e2e scenario `reading` proves on the migrated
  database. That scenario also reads the two views that join another
  circle's record, an expense's claim and a document's adoption,
  through the shell's composed reads as a reader who may not read what
  they join ([SQL](architecture/sql.md)). That a declared share's why is true, that the powers a feat names in
  `cella.reading` are the right ones and that a graft's reach opens no
  more than it says are left to review
  ([reading](architecture/graft-placement.md#reading)). The denial test proves on rows
  only what Lanterne seeds: a table it leaves empty, such as a payroll
  plan's or a capital call's, is named unproven, not passed.
- **A published part is published whole.** What the org publishes by
  motion ([what the org publishes](../../apps/org/core/feats/circle/index.md#what-the-org-publishes))
  every person signed in reads, every row of the part, never a chosen
  circle's: an org that publishes its seats shows who sits where by
  the address each seat keeps, and no name or other value the person
  feat holds. The rule says which parts; whether to publish the seats
  at all is the assembly's motion, which no tool judges.
- **The log says who wrote what.** Every member reads each entry's op,
  actor, date and receipt, and its payload's digest. Pay, time and
  capital are committed to with a salt the vault keeps, so their digests
  confirm no guess; a payload with no value marked personal, such as an
  invoice's or a period's close, is confirmed by guessing it against its
  digest, and the journal's receipt still names who drew an amount,
  though never how much. The log read by role lifts this.
- **A member's capital shows through what every member reads.** The
  shares a part of the work share buys are logged as their commitment,
  but the write that employs it keeps what the member holds after it, as
  the register every member reads shows it, so the shares follow from
  what they held before; and the repayments a withdrawal draws up are
  logged as given, as each repayment is, so what it owes them is their
  sum. The open question on a figure that is both a person's and the
  org's ([personal data](#personal-data)) decides these with the rest.
- **A write's run lives in one server process.** It waits for each
  signature up to a minute (`CELLA_PATIENCE`), holding no database
  connection while it waits, and goes with the process; sessions outlive
  a restart only when `CELLA_SESSION_KEY_FILE` names the key, as `cella
  serve` does. A person has at most three runs pending, across their
  devices and sessions, and the server at most `CELLA_PENDING`, 64
  unset, so neither one person's abandoned writes nor a crowd's grow the
  process without bound; a write past either is failed, never queued,
  and a run frees its place as it ends.
- **The analytics shell knows no reader.** Its token opens every
  published view, declared personal columns among them, to whoever holds
  it; the org app's server holds it, and the port, in the server, is
  what filters a scoped view to its reader and withholds a counted
  view's cells. A host or a bug in the server that skips the port reads
  every circle's rows and every person's part of a shared total; the
  analytics role reading as the reader lifts this.
- **Suppression stops arithmetic within a report, not inference.** Open
  books' disclosure values withhold a small or dominated cell, and the
  cells that would give it back, inside each report a run reads; no run
  checks its totals against another view's or another period's, so a
  member who reads two reports over the same people, or the same report
  before and after someone joins, may subtract one from the other. Nor
  does any value stop inference from what a reader knows outside the
  books, a colleague's pay or who left a team: an org that shares such
  totals consents to that residual risk, which the assembly's Open books
  page says beside every value it proposes
  ([the circles in the shell](../../apps/org/feats/motion/index.md#the-circles-in-the-shell)).
  A release checked as one set across related views and periods, as the
  [disclosure study](disclosure.md) recommends,
  lifts the first; nothing lifts the second.
- **A backup carries its keys.** `cella backup` writes the notary's and
  the vault's key files beside the dump, owner-only but not encrypted, so
  whoever holds a backup can open the vault and sign as the notary; a
  host keeps backups as it keeps the keys
  ([operations](operations.md#backups)). Sealing a backup to the scope's
  guardians lifts this.
- **A restore loses up to a day, and the erasures of that day.** A scope
  is restored from its last nightly backup, so the writes since it are
  lost, and an erasure among them is in no list of erasures the restore
  is given: the person's data that backup holds comes back, until they
  ask again. Restoring to a point in time from the archived write-ahead
  log, which replays every erasure up to that point, lifts both.
- **`cella import` signs with the fixture devices too.** It imports as a
  member through their TEST-ONLY fixture key, as the dev server signs, so
  it imports into the mock orgs alone; a member's own device signing the
  import's writes, as for any write, lifts this.
- **A mandate's budget is enforced only on expenses.** A power's limit per
  write is checked everywhere; a budget only where a graft tracks the
  spend it caps, so far `approve-expense`'s. A budget over another power
  needs that power's spend summed by the graft that sees it.
- **Confluent calls are single log entries, not batches.** Each
  confluent call is submitted on its own and takes its own signed entry,
  its items in it. Signed batches of a device's calls come with the
  offline queue at rung 2, which syncs a device's confluent writes
  together.
- **Entries balance and periods are open by triggers in their owners'
  schemas**, PL/pgSQL in `transaction` and `account_transaction`, not yet
  `cella.*` trigger functions.

## Open

- Whether personal data enters the log only for ordered writes.
- The late-write guards for offline writes (rung 2).
