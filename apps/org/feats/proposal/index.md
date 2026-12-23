+++
title = "Proposal"
updated = 2026-12-24
+++

An idea put to the coop, apart from any motion that decides it: drafted
by its authors, written together, revised, opened for discussion, and in
the end adopted by a motion or withdrawn. A motion decides; a proposal
is what it decides on, and outlives it. Several groups may each put a
proposal for one question, a motion may weigh them against one another,
and one not adopted stays open, to be revised and weighed again by a
later motion, months later. Which motions weighed a proposal, and what
came of each, is `motion-proposal`'s.

## Why a feat, and a graft to motions

A proposal is a feat of the app, beside `motion`, and the relationship
between them is the graft `motion-proposal`, which this feat declares.

- **Not core.** Core holds what every feat builds on, and a coop may run
  without proposals, putting its ideas straight into motions' texts as
  before; so proposals are optional and prunable, and removing them
  removes only this feat and its graft ([removal](../../../../_corpus/doc/architecture.md#v-evolution)).
  Core depends on no feat, so a core proposal could not know the motion
  feat either: the join would still be a graft, and no feat's graft may
  join a core feat today ([grafting](../../../../_corpus/doc/architecture.md#ii-grafting)).
- **Not inside the motion feat.** A motion's own text, its proposal in
  the motion feat's words, is its proposer's, fixed as it is proposed
  and decided once. A proposal here is a living text with several
  authors and many revisions, weighed by any number of motions over
  time; folding it into the motion would tie its life to one motion's.
- **A graft owns the meeting.** The junction, which motion weighed which
  proposal at which revision, and the adoption a passing motion carries
  out, is `motion-proposal`'s; this feat knows no motion but by its id,
  as the document feat knows the motion that adopts a version, and no
  foreign key leaves its schema but its owning circle's, the circle that
  authors it jointly (a grantee) and its authors (core's people).

## Lifecycle

| State | Meaning | Tone |
|---|---|---|
| draft | its authors are writing it; no motion may weigh it | neutral |
| open | published for discussion; a motion may weigh it, and while one does `motion-proposal` calls it under consideration | accent |
| adopted | a passing motion adopted it at one of its revisions; final | positive |
| withdrawn | its authors withdrew it; final | negative |

Its states are its lifecycle in its models (`shared/models/status.ts`),
a `lifecycle` ([lifecycles](../../../../_corpus/doc/architecture.md#lifecycles)):
draft unstarted, open started, adopted completed, withdrawn cancelled;
drafting makes a draft, and its moves are publish, from a draft to
open, stamping `opened`; withdraw, from a draft or an open one to
withdrawn, stamping `ended`; and adopt, from open to adopted, stamping
`ended`. `proposal.moves`, its trigger, refuses outside the lifecycle's
pairs, as `lifecycleSql` writes them, whatever writes it, but the
notary's redaction of its title; it fires on an update that sets any
column but the body. Those are the moves its handlers make, each from
the state its update names, so every write it let stand before the
trigger it lets stand, and every one refused is refused alike.
Its evolve (`shared/models/evolve.ts`) moves a proposal by the
lifecycle's step, keeping the motion that adopted it and the revision
it adopted, and its title as the commitment the log keeps; its authors
and revisions, rows of their own, and its body, which a body's save
folds apart, it leaves out. It replays
a log from the proposals its founding carried, each event upcast from
the version its entry was written at, as the notary stamped it (`$v`),
to the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `proposal.proposal`, row
for row
([replay equality](../../../../_corpus/doc/architecture.md#replay-equality)).
`cella check feats` holds its states equal to `proposal.proposal`'s
CHECK.

Under consideration and not adopted are not states of this feat but what
`motion-proposal` reads from the motions that weighed it: a proposal
weighed by an open motion is under consideration, and one weighed by a
closed motion that did not adopt it is open again, revisable, its
history keeping the motion and the outcome. So no write follows a close
that did not adopt it, and nothing is copied from the motion feat.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| proposal | `id`, `title`, `circle`, `joint?`, `state`, `created`, `opened?`, `ended?`, `motion?`, `adopted?`, `body?` | `id` is `p-<n>`, numbered by the server; `circle` the circle it belongs to, the assembly where a draft names none; `joint` the circle that authors it jointly, every seat of which co-edits it; `motion` and `adopted` the motion that adopted it and the revision's number; `body` its working text, a Loro snapshot ([body](../../core/libs/body/index.md)) |
| author | `proposal`, `person`, `joined` | a person the coop knows, its drafter first |
| revision | `proposal`, `n`, `id`, `revised`, `note`, `snapshot`, `canonical`, `hash` | the body frozen, `p-3@2`; its canonical form and BLAKE3 hash the database's, as a document version's; never changed |
| comment, mention, reaction | as a task's | written by `cella scaffold comments proposal` |

**Authors.** A proposal's authors are people, and a circle may author one
jointly besides (`joint`), so every person seated there on the day is
one of its authors too: Web may put a proposal as Web, as a motion is put
by its circle. Who authors it changes its text, revises, publishes and
withdraws it, and adds another author (`proposal.authored`); anyone else
who may discuss it in its circle reads it as it changes and comments on
it. The body's live session asks the same of each editor
(`edits` in the body's mount, `bodyEdits`), and the body's save refuses
a contributor who is no author (`proposal.edits`).

**Revisions.** The body is the working text; a revision freezes it as
last saved, numbered in its proposal, with what changed in its authors'
words. A motion weighs a revision, never the working text, so its members
vote on a text that does not move under them, while its authors may go
on writing. Every revision stays readable on the proposal's Revisions
tab.

## Commands

| Action | Label | Power | Why |
|---|---|---|---|
| `proposal:proposal:draft` | confluent | `discuss` | a fact; numbered by the server until rung 2 gives devices ids of their own |
| `proposal:body:save` | confluent | `discuss` | each save carries the whole merged snapshot, as a task's |
| `proposal:proposal:revise` | confluent | `discuss` | the saved text frozen as the next number, under a lock on the proposal |
| `proposal:proposal:publish` | confluent | `discuss` | a draft opens once; a second publish finds it open and is refused |
| `proposal:proposal:withdraw` | confluent | `discuss` | ends it once |
| `proposal:author:add` | confluent | `discuss` | authors are a set |
| `proposal:proposal:adopt` | ordered | `adopt-proposal` | binds from its verdict, citing the motion that passed |
| `proposal:comment:post`, `:resolve`, `:react` | confluent | `discuss` | as a task's comments |

Every write but the adoption needs `discuss`, the participant's power,
in the proposal's circle, which every seat there holds: whoever sits in
a circle drafts its proposals and discusses them, as they discuss its
motions. That the actor is an author is this feat's guard, never a
power, since authorship is a fact of the proposal and no mandate a
circle grants. The adoption needs `adopt-proposal`, a collective mandate
of the adopting motion's circle, which `motion-proposal` registers in
`motion.cites`, so no seat's mandate allows it: only a passing motion
adopts a proposal.

The handlers reach the database only through two ports (`server/ports/`,
[ports and
drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)),
each opened on the reader's connection for a load and on the write's
transaction for the rest: `Proposals`, to draft a proposal with its
drafter as its first author, read or lock its circle,
freeze its next revision, publish, withdraw or adopt it, add an author,
and lock and save its body; and `Threads`, to post a comment with its
mentions, resolve or reopen a root, read a comment's proposal and
circle or a proposal's circle, and turn a reaction on or off. Their pg driver,
`server/drivers/pg/proposals.ts` and `server/drivers/pg/threads.ts`,
holds their SQL; the api binds each handler to it
(`server/api/writes.ts`), so
`adopt`, as `motion-proposal` calls it, takes no port.

Its forms declare their fields beside their readers, in
`server/api/forms.ts`, `comments.ts` and `body.ts`, and a command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture.md#rest)): a draft's `title`, required, `circle` and `joint`; a
revision's `note`; an author's `person`, required; a comment's
`text`, required, and `parent` (a number); a resolve's `comment` (a
number), required, and `resolved`, `true` to resolve it; a reaction's
`comment` and `emoji`, required, and `on`, `true` to turn it on; a
body's save, core body's `saved`: its `snapshot`, required, `base`
and `contributor`, a list; and a publish and a withdrawal none, their
record the proposal. So `cella proposal draft --help` lists them, and a
flag or a field none declares is refused before anything is signed.

## Guards

Each refuses as early as it can and says what would fix it, naming no
one ([early and actionable](../../../../_corpus/doc/architecture.md#early-and-actionable)).

- `proposal.drafts`, on draft: drafted on the verdict date as its
  payload names it, its drafter its first author; a joint circle is a
  circle, and the drafter is seated there that day.
- `proposal.edits`, on the body's save: the proposal is in the making,
  the saver and every contributor it names are authors. That the save
  merged the body it replaces and that each contributor may discuss it
  are the body's own guards, `proposal.based` and `proposal.contributed`.
- `proposal.legible`, on the body's save: the saver reads the proposal,
  by the terms of its row-level policy rather than the whole state a
  write's transaction sees, so `discuss` in its circle alone saves no
  body its holder cannot read; refused, it names the circle and that a
  mandate there that reads it would allow it.
- `proposal.owning` and `proposal.owning_comment`, registered with
  circle-person: a body's save and a comment's post, resolve and react
  read the proposal's circle from the proposal itself, by its id or its
  comment's, never from the payload, so circle-person's guard judges the
  actor's `discuss` and the contributors' over the proposal's own circle.
- `proposal.revises`, on revise: an author; a proposal with no text yet
  has none to revise (`p-3 has no text yet: write it in its body before
  saving a revision`), and a revision holding the last one's text is
  refused (`p-3@3 holds the text p-3@2 holds: change its text before
  saving a revision`).
- `proposal.publishes`, on publish: an author; a draft with at least one
  revision, so a motion has something to weigh.
- `proposal.withdraws`, on withdraw: an author; not adopted. That no
  open motion weighs it is `motion-proposal`'s guard.
- `proposal.adds`, on adding an author: an author adds a person the coop
  knows who is not one already.
- `proposal.adopts`, on adoption: an open proposal, at a revision it
  holds. That the cited motion weighs that revision is
  `motion-proposal`'s; that it closed and passed and that its circle
  holds `adopt-proposal`, the motion feat's (`motion.carried`,
  `motion.mandated`).

An adopted or withdrawn proposal takes no change (`proposal.final_flaw`):
a new proposal takes it further.

A change, revision, author, adoption, body's save or comment of a
proposal not there, and a resolve or reaction on a comment not there,
or on one its actor cannot read, are refused by their handlers before
the payload is built, in the same words, the guards': `no proposal
<id>`, `no comment <id>`. Each handler loads the proposal or the
comment it names as its reader, before the write's transaction, under
every row-level policy they read by, so a refusal never tells that a
proposal exists; what it writes it reads again inside the transaction,
where its guard judges the whole. An adoption, an effect of a passing
motion's close that no reader asks for, loads in the close's
transaction.

Each guard's conditions are proposal's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), its
thread's three among them, the list above in that order. Who authors a
proposal reads its authors and the seats of the circle that authors it
jointly, so that the actor is an author, that a joint draft's drafter is
seated there and that a save's contributors are authors are `sqlOnly`,
as is that a comment's mentions are those its payload names, in order;
the drafter, the joint circle, the person an author adds and the
revisions it holds are read by a join on their keys or a count, each a
column a rule reads. The driver,
`server/drivers/pg/rules.ts`, lists each guard proposal registers,
its ten with the columns their rules read and its body's three
`sqlOnly`, and `_tests/conformance.test.ts` (`cella test
conformance proposal`) holds each guard's `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states; and the readers it names, whom a mention of a proposal may
name, `readers`, equal to those row-level security lets read it
(`unread`).

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `proposal:proposal:adopt` and `proposal:proposal:withdraw`.

## Schema

`proposal` (`server/drivers/pg/`). The app role may select, insert and update a
proposal, select and insert its authors and revisions; the guards role,
`cella_guards`, may select them all. Every table is in its proposal's
circle, copied as each row is made, and under core's row-level policy
by its owning circle. A proposal's title may name a person, so it is
personal data of class `profile`, its subject the proposal, as a task's
is (`002-powers.sql`); its body and revisions are the coop's text, as a
document's content is, and its revisions' notes are commented not
personal. `proposal.latest` reads each proposal's latest revision.

`proposal:proposal:publish`, `revise`, `withdraw` and `proposal:author:add`
judge their power over the proposal's own circle, read by
`proposal.owning(jsonb)`, the one the body's save registers, never over
a circle their payload names (`circle_person.register_owning`,
[permission
propagation](../../../../_corpus/doc/architecture.md#permission-propagation)).

## Folds

Each action folds by `server/drivers/pg/004-folds.sql`, `005-body.sql` and
`006-comments.sql` ([folds](../../../../_corpus/doc/architecture.md#folds)):
a draft inserts the proposal under the id its entry names, its title as
its commitment, and its actor as its first author; a revision freezes
the body the folded proposal holds under the number its entry names,
and refuses one hashing otherwise than the entry says; a publish, a
withdrawal and an adoption set the state and the day from the entry; an
author added inserts them; a body's save sets the body to the snapshot
its entry carries.

## Shell

The `proposals` collection, in Governance, opens as a board by stage,
`motion-proposal`'s: draft, open, considering, adopted, withdrawn, each
card naming its circle and the motion weighing it; this feat's own look
groups by state. Its New form drafts one: its title, its circle and the
circle that authors it jointly, if any. A proposal's page is laid out as
`body` ([record page layout](../../../../_corpus/doc/architecture.md#record-page-layout)):
its working text in core body's editor, live for its authors and read
for everyone else, then the Revisions panel, its revisions as a table
with what changed, the one adopted marked, and while it is in the making
a field saying what changed and Save revision in its footer; the motions
that weighed it are `motion-proposal`'s panel after it. Its header holds
its own writes, Withdraw first, in a refusal's tone, then Publish, the
positive one, while it is a draft, each showing its result at once,
predicted by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's
answer reads the proposal again; refused, it returns as read. Its
properties: its state, its circle,
the circle that authors it jointly, its authors, whose row adds another
from those who may discuss it, its latest revision, the motion that
adopted it, and its days. Its Revisions tab reads every revision in
full, newest first. Under its Activity, its threads, as a task's.

## Code

Proposal is laid out ([where code lives](../../../../_corpus/doc/architecture.md#where-code-lives)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the proposal, its revisions, its body, its comments, its actions, its lifecycle, its evolve and its rules; `./models` |
| `server/ports/` | interfaces | `Proposals` and `Threads`, what its handlers need of storage |
| `server/handlers/` | handlers | `draft`, `revise`, `publish`, `withdraw`, `add`, `adopt`, the body's save, and a comment's post, resolve and react, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Proposals` and `Threads` ports over `proposal.*`, its reads of `proposal.*`, its body's, its comments' and its Inbox's mentions, its rules compiled to its guards' SQL, and its folded proposals compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its body's and its threads' mounts, and its analytical contract; `./api` |
| `client/components/` | components | `Actions`, `Comments`, `Create`, `History` and `Revisions` |
| `client/api/` | bindings | the handle of its `proposals` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `proposalsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `proposals` collection, its card and its page, which the shell mounts by spec; `./app` |

Its migrations kept their names and order as they moved from `core/sql/`,
and so their ids, `org:proposal/001-proposal.sql` and on.

## Lanterne

Nine proposals (`fixtures/lanterne/proposal.toml`): two competing on the
pay scale, Hugo's one rate for everyone, `p-1`, adopted by `m-2026-001`,
and Julien and Sofia's rates by seniority, `p-2`, which stays open; the
four-day week, `p-3`, by Léa and Thomas, refused at `p-3@1` by
`m-2026-002` with Yusuf and Malik objecting, revised into a six-month
trial and adopted at `p-3@2` by `m-2026-003`; Web's stand-up on
Tuesdays, `p-4`, which Web authors jointly; Chloé's draft of a shared
tool library, `p-5`; Malik's second studio, `p-6`, withdrawn; and three
for the year's surplus, `p-7`, `p-8` and `p-9`, among which the
assembly's choice `m-2026-030` adopted `p-7`. The founding motion grants
the assembly and coordination `adopt-proposal` (`m-2021-001/83` and
`/84`).

## Tests

- In Chromium, Firefox and WebKit (`ts/_e2e/proposals.test.ts`): Léa
  drafts a proposal and writes it; Thomas's save is refused until she
  adds him, and he revises it; it is refused publishing before its first
  revision. Amina drafts a competing one. The assembly's motion adopting
  two proposals, or a draft, is refused at its proposal; one adopting
  Léa's is refused weighing Amina's beside it, a simple motion weighing
  one proposal, and nothing is added once a stance is given. The motion
  passes, its close adopts Léa's at the revision weighed as an effect,
  and Amina's stays open, not adopted; she revises it, a motion naming
  its old revision is refused for its latest, and one naming its latest
  adopts it. An adopted proposal takes no revision. A choice weighing two
  proposals is left open, and Julien may not withdraw his while it is
  weighed. Then the board, a proposal's page and its revisions, and a
  motion's considered proposals and its Proposals tab, light and dark.
  Its log folds row for row.
- `_tests/moves.test.ts` (`cella test slice proposal`):
  publishing, withdrawing and adopting, through their handlers, from
  each state, settle and are refused alike with `proposal.moves`
  disabled and enabled, each settling only on a move the lifecycle
  declares; and an update outside it is refused by the trigger.
  `_tests/conformance.test.ts` (`cella test conformance
  proposal`) holds its CHECK and its trigger to the lifecycle's SQL, and
  `proposal.proposal` as installed to the lifecycle, named apart with
  its trigger dropped, a refusal added or its CHECK dropped.
- `_tests/evolve.test.ts` (`cella test slice proposal`): a log
  folded by proposal's folds and replayed by its evolve gives the same
  proposals, row for row, each title's commitment as the fold applies
  it; evolve refuses a move from a state not its, as the trigger does, a
  draft of a proposal there and an event on one not; replay starts from
  the proposals the founding carried, and an erasure of a proposal's
  profile data takes its title's commitment.
- `_tests/intended.test.ts` (`cella test slice proposal`):
  publishing and withdrawing move the proposal a page shows as their
  events evolve it, its title, authors and revisions untouched; a
  draft, a revision, an author, a body's save, an adoption and a move
  its lifecycle does not make from the state shown are predicted by
  none.
- The year (`ts/_e2e/fold.test.ts`) drafts, co-authors, writes, revises,
  publishes, discusses and withdraws proposals, its assembly's motion
  adopts one, and a choice weighs three, so every proposal action folds.

## Queries

The grafts joining proposal read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: `proposal.filed`, each proposal, its state and the motion that took it up; `proposal.revisions`, each revision, its number and the hash of its content; and `proposal.latest`, each proposal's latest revision, views in `server/drivers/pg/` reading as their reader under the tables' row-level policies ([permission propagation](../../../../_corpus/doc/architecture.md#permission-propagation)). motion-proposal reads them, its guards as `cella_guards`, who reads the whole.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture.md#analytical-contracts),
`server/drivers/pg/analytics.sql`, publishes `proposal.proposals`: each
proposal, its state and its days, scoped by `circle`, its title
commented personal, declared a published query in `server/api/contract.ts`.

## Open

- A motion weighing competing proposals still decides by its own
  method, for or against adopting one; choosing among several by one
  ballot, ranked or by approval, would be a counting method of the
  motion feat's, not built.
- A proposal's working text and its revisions are not diffed; the
  Revisions tab reads each in full.
- An author is never removed, and a proposal never moves to another
  circle.
