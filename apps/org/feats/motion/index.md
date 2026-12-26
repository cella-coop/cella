+++
title = "Motion"
updated = 2027-01-01
+++

How a circle acts as a whole: motions, proposed, voted on and closed, each carrying the actions it decides beyond its text, or none. A passed motion is a decision in plain speech, a passed motion of two or more options the option it carried ([the count](#the-count)); the code keeps no row and no name called decision. An outcome is computed from the signed votes, never claimed; each member's latest vote counts once. Each action a passed motion carries is an effect in the close's transaction, citing it, its actor whoever closed it, judged by its own guards, and what follows it, such as the capital a departure moves, is the reaction of the graft that knows it ([trust](../../../../_corpus/doc/trust.md#three-kinds-of-action)). A motion may adopt a policy, a sentence its circle binds itself by, which the register in org's core keeps ([policies](../../../../_corpus/doc/architecture/policies.md)). A motion of a circle holding `install-feats` may install feats, or a whole category, in the org, an `install-feat` action carried out by core's `circle:circle:install`, and retire one, a `retire-feat` action carried out by core's `circle:circle:retire`; an org installs or retires a feat no other way ([installing](../../core/feats/circle/index.md#installing)).

Which actions a form offers together as one motion, a role with its mandates, a circle with its enables, an install with its place in the layout, and what a refusal at the close does to the rest, is a design, proposed: [motions offered together](../../../../_corpus/doc/26-12-23-motions-offered-together.md).

That this feat becomes `decision`, a record decided by a circle's procedure or by one holder under a mandate, is a design, proposed: [becoming decision](#becoming-decision).

A motion's page is laid out as `body` ([record page layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), its body its own text: it reads as its body, in its proposer's words, drawn as prose by its `Text` block, since it is fixed as it is proposed and has no live document for core's `Body` to edit, then one Vote panel (`Panel`, [the UI core](../../core/libs/ui/index.md#panels)): its state's pill and deadline at its head, the tally of the roll, where it stands by its procedure, and what it decides: its options, each its number and its one line, its file a chip opening its bytes, and its actions under it, its document among the page's properties, which `document-motion` draws as the reader reads it: by its title and the version pinned, opening the document's versions, never its latest, or Restricted where the reader reads no document of its circle; then each action of the motion's own with its arguments as chips, by their labels as they read, a day as a date, a policy linking to the motion that made it, and a policy's legal wording as a sentence of its own below them, each value marked in it a chip (`Wording`, [the UI core](../../core/libs/ui/index.md#components)); a motion of two or more options shows its ballot under them, the options and None of these in the reader's order, their latest ballot's or else as offered with None of these last, each dragged into place by its grip (`Ordered`, [the UI core](../../core/libs/ui/index.md#dragging)), and its footer Cast ballot, or Cast again once they have cast one, which gives their stance ([ranked ballots](#ranked-ballots)), and once its close stands, the count under its options ([the count](#the-count)): Ranked Pairs' head-to-head table, each option and None of these a row, its column for each other the ballots ranking it above that one, and its Locked over column each it beat in a pair locked in, marked by order where that turns on the order of equal margins, or instant runoff's rounds, each candidate's count in each round and the round it went in, and under it the outcome, the option carried, the option chosen and not carried, None of these, or the tied (`Table`, [the UI core](../../core/libs/ui/index.md#components)); any other's footer holds the stances its method takes as one run at its right end, the negative first and the positive last (the operator, 19 Nov): Object or Against `danger` with a raised hand, Abstain `quiet`, then Consent or For `positive` with a check, those but the reader's own stepping back to quiet once they have given one, and on its left the reader's stance or why they may not vote. The title is not repeated. Its turnout is the Vote's, never a property of the drawer.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/motion/propose` | confluent | all or nothing | a proposal is a fact |
| `POST /api/motion/vote` | confluent | each alone | signed by the member; their latest vote counts |
| `POST /api/motion/cast` | confluent | each alone | signed by the member; their latest ballot counts, as a stance does |
| `POST /api/motion/close` | ordered | each alone | the notary fixes which votes made the deadline |
| `POST /api/motion/post` | confluent | all or nothing | a message on its deliberation; messages add up in any order |
| `POST /api/motion/adopt` | ordered | all or nothing | a policy its motion carries binds from its verdict |
| `POST /api/motion/end` | ordered | all or nothing | a policy its motion ends binds no longer from its verdict |
| `motion:motion:found`, from the founding | ordered, `first` | all or nothing | the founding motion, once, in the log's first entry |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry
that logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: motions proposed together stand or fall
together, as a set of motions on one matter is put; a member's stances
on several motions each stand alone, so a stance on a motion closed
since leaves the others given, and so do their ballots; motions closed together each close
alone, so one closed since, or not yet due, leaves the rest to close;
messages posted together stand or fall together; policies adopted
or ended together bind together or not at all; and the founding motion
stands or falls as the founding does. A call of several is
one entry, signed once; a call of one is the entry it always was. No
label leaves `atomic` to its caller, so a call asking otherwise than
its label, by REST or a remote function too, is refused before it
signs, saying what its command declares.

**adopt** and **end** need the motion they cite to have passed and to carry the policy or its end, a protected policy they replace or end to be changed by a motion decided by the procedure it names or a stricter one ([protected policies](#protected-policies)), and the motion's circle to hold a collective mandate for `adopt-policy` or `end-policy`, the powers this feat registers with them by `motion.register_cite`, to which this feat attaches its guards `carried` and `mandated` ([circles](#circles)). **propose** and **close** need the power `propose`, and **post** `discuss`, each held in the motion's circle, as an org grants them to the members of every circle, which every seat in a circle holds there ([circle](../../core/feats/circle/index.md#the-members-of-a-circle)); this feat registers the two in `cella.power`. **vote** needs `vote`, the power a motion's procedure gives the seats on its roll and no mandate grants, which this feat registers in `motion.stance_power`, and the stance being the actor's own. **cast**, a ranked ballot on a motion of two or more options, needs `vote` too, the ballot being the actor's own ([ranked ballots](#ranked-ballots)). An action whose ballot gives a member's stance is listed there by `motion.register_stance(action, owner)`, this feat's `motion:ballot:cast`, its power `vote` too, which attaches `motion.operated` to it ([guards](#guards)). Seats are core's and the roll this feat's, whose guards hold them: `motion.sits` on propose, close and post, holding the power to the motion's circle, `motion.on_roll` on vote ([the roll](#the-roll)). A close the scope signs itself, `cella.by_scope()`, holds no seat and needs none: `motion.sits` holds it on a motion whose deadline has passed, by the motion's own terms, which fixed its deadline, its roll and its procedure as it was proposed, and core's guard on the power holds it too ([the scope's own action](../../core/notary/index.md#the-scopes-own-action)). Lanterne's assembly motions are put and closed by any of its ten members, by the mandates the founding motion grants the members of every circle; coordination's by its five.

Its forms declare their fields beside their readers, in
`server/api/forms.ts`, and a command's flags, and its body in the
description, are those fields ([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a proposal's `circle`,
`title` and `deadline` (a date), each required, `author`, `body`
and `kind`, what it decides, and that kind's arguments, a family,
`arg.*`, each `arg.<name>` its kind declares, `--arg.<name>` on the
terminal; a stance's `stance`, required, one of the stances a method
counts; a ballot's `rank`, required, the options' numbers and `none`,
each once, in the order ranked; a message's `body`, required, and `reply` (a number); and a
close none, its record the motion. A motion about a circle or a
mandate, which membership-motion mounts, reads `circles.concerning`:
its `kind`, one of grant, change, revoke, disclose and withhold, and
its `deadline`, each required, its `body` and the kind's arguments,
`arg.*`. So `cella motion propose --help` lists them, and a flag or a
field none declares is refused before anything is signed.

## Founding

An org decides its first policies by its founding motion, which comes in
with its founding, the log's first entry
([founding](../../grafts/membership-motion/index.md#founding)), and
motion publishes its part of it: `found` (`motion:motion:found`)
writes the root circle's founding motion, numbered the year's first
(`m-2041-001`), proposed as the root by the founder the founding names
as its proposer, by the procedure the root decides by, with that
procedure's ballot, its title and text in the founders' words and its
actions as the founders struck or edited them, in their order; fixes its
roll, those its procedure calls in the root on the founding day
(`motion.fix`); gives each founder's stance on it, each by a receipt
before the founding's own, in the founders' order; and closes it on the
founding day, its deadline that day too, at the founding's own receipt,
its cutoff, so every stance counts, and counts its roll (`motion.count`).
The founding's first policies are policy's part, adopted by this motion
by their actions' numbers ([policy](../../core/feats/policy/index.md#founding));
what each makes in this feat is copied as any adopted policy's is: a
procedure policy's values into the procedure they make
(`motion.procedure_from`), and who counted on the motion kept with core's
circles as the policy's electorate (`motion.elect`), for each policy the
register holds as adopted by it when its part runs.

It is motion's own code and SQL, folded by its own fold,
`motion.fold_founding`; the founding's write runs its state and logs its
payload inside its own, as an application runs this feat's proposal,
and the founding's fold calls motion's, so the notary spans motion's
schema as it settles. `found` is a part of the founding's write
(`membership-motion:scope:found`) and never a write of its own: settled
alone, its guard, `motion.founds`, refuses it, whatever the log holds,
saying it is a part of the founding and to found the org through
`membership-motion:scope:found`, so no founding motion closes but with
the founding's other parts. Inside the founding's write, a founding
being the log's first entry, its state reads the log empty before it
writes, and refuses a log that holds one. Whether the motion carried, and
whether every founder sat in the root with a vote and gave a stance, is
the founding's guard's (`membership_motion.founds`), which reads what
every part wrote.

Its request, `{ circle, proposer, title, body, procedure, actions: [{
kind, args }], stances: [{ member, stance }] }`, is public
([V. Evolution](../../../../_corpus/doc/architecture/axioms.md#v-evolution)):
the founding composes it, so it only expands, fingerprinted member by
member in `apps/org/public.json`. It refuses, each naming what it read
and what would fix it: a log that holds an entry; a procedure the org
has none of; a founding motion with no stance; a member giving two; a
stance by someone off its roll; and a stance its procedure's method does
not count, consent's being `object`, `abstain` and `consent`, a
majority's `against`, `abstain` and `for`.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `motion:ballot:cast`, `motion:message:post`, `motion:motion:close`, `motion:motion:found`, `motion:motion:propose`, `motion:motion:vote`, `motion:policy:adopt` and `motion:policy:end`.

## Schema

`motion` (`server/drivers/pg/`):

- `motion.motion`: circle, its author, title, method (`consent` or `majority`), the procedure it is decided by, which its requirements fix as it is proposed and never its proposal ([requirements](#requirements)), whose method it keeps by a foreign key, its ballot (`open` or `secret`, [below](#ballots)), proposed, deadline and body; the template it was proposed from, if any (`template`: the generator's version, its parameters and the hash of what it was offered, [templates](#templates)); on close, the date it closed and its cutoff, the receipt the close took. Its author is the grantee it is proposed as, by one key into core's `circle.grantee`, the key a procedure's party is too: its circle, acting jointly, or a role its proposer holds by a tenure on the day it is proposed, acting alone. A motion proposed as no one named is its circle's (`motion.authored_by`), and its author is fixed. The person who proposed it, its `proposer`, is the actor of its log entry, as for every write. Its title and its body are its proposer's words, personal data of class `profile` whose subject is the proposer: the log keeps their commitments and the vault their values, and erasing the proposer redacts them.
- `motion.procedure`: how a motion is decided: its method; for a majority, the share of the votes cast it needs, at least `share_num` in every `share_den` of those for and against, or none for more for than against; and its quorum, at least `quorum_num` in every `quorum_den` of those counted giving a stance; and its ballot, `open` or `secret`, which a motion proposed under it takes unless the proposal names the other; its ranked method, `ranked-pairs` or `instant-runoff`, by which a motion of two or more options is counted ([ranked ballots](#ranked-ballots)); and the procedure policy whose values it holds (`policy`, [below](#procedures)). Who votes on a motion decided by it, who may veto it and who is consulted are its parties, in `motion.party`. Consent, majority and two thirds are built in, by open ballot, and election, a majority by secret ballot, each naming no policy until its scope adopts it; every other procedure is a policy's, as Lanterne's ordinary and extraordinary assemblies are. A procedure a motion is decided by is fixed (`motion.procedure_kept`), but for the policy a built-in one comes to name; a circle's procedure, by which its motions are decided where nothing asks another, names one, which this feat checks.
- `motion.party`: a procedure's parties, each a grantee by one key into core's `circle.grantee`, the key a mandate's recipient is too ([circle](../../core/feats/circle/index.md#entities)), with its kind: `votes`, a role whose seats in the motion's circle vote, none for every seat; `vetoes`, a role whose seats on the roll may veto; `consulted`, the circle whose seats must have spoken on a motion before it closes. Only a procedure policy's adoption makes them, and they are fixed as its terms are (`motion.party_kept`); the built-in procedures have none.
- `motion.vote`: a stance by receipt, the motion, the member's address and the day they give. Receipts order stances; only those received before the cutoff count. A stance is personal data of its member, of class `books`, so a secret one is logged by its commitment ([below](#ballots)); ten years after a former member's erasure, `cella vault sweep` redacts their stances to `redacted`, which counts as none given.

- `motion.message`: a motion's deliberation, by receipt: its author's address, the message it answers (one of the same motion, received before it), its text, the handles it mentions (`@amina`, or a whole address) and the documents it links (`[[internal-rules]]`), and the day. The table generates the mentions and the links from the text (`motion.mentions`, `motion.links`), by the grammar `shared/models/thread.ts` draws it with: a handle after a space or at the start, its trailing `._-` dropped, a link by its id, each lowered and each once, in the order given. So no row mentions or links what its text does not give, whatever its writer names. A closed motion takes no message (`open_for_messages`). The handles and links are resolved and checked by `membership-motion` and `document-motion`; the text is its member's words, personal data of class `profile`, which the log commits to and the vault keeps.
- `motion.carries`: the actions a motion can carry, each a kind the graft that carries it out registers by `motion.register_carries(action, label, fields, op, owner)` from its migration, with the action, `op`, that carries it out (`membership:member:admit` for `admit`) (`policy`, adopting a policy, and `end`, ending one, by this feat itself; `admit`, `suspend` and `exit` by `membership-motion`; `seat` and `unseat` by `membership-motion`; `adopt` by `document-motion`), with the arguments its actions take as the New form asks for them: text, a number, or one of the choices a graft adds to the collection's `about` under the key the argument's `options` names, or, where it keys them by circle, those of the circle the form has chosen; an argument `readonly` is shown, never asked: the form names the first of its choices as text and posts nothing for it, its `help` the tooltip of an icon beside its label. An argument left empty is left out, for the kind's guard to refuse if it needs it, and a number typed as none is given as none, JSON's null, for the guard to judge, as `amend-role` lifts a cap. This feat knows no kind but its own; it keeps the register, as it keeps `motion.cites`, and its register functions alone write either.
- `motion.action`: the actions a motion carries, numbered in the order proposed, each of a kind `motion.carries` lists, with its arguments as JSON, and the option it belongs to (`option`), none where it is the motion's own. The kind's graft reads it and its guards check it.
- `motion.option`: the options a motion carries, none, one or several, numbered in the order proposed ([options](#options)).
- `motion.ballot`: a member's ranked ballot on a motion of two or more options, by its receipt, the motion, the member's address, their ranks and the day they cast it ([ranked ballots](#ranked-ballots)). Its ranks are personal data of its member, of class `books`, as a stance is: a secret motion's are logged by their commitment.

Triggers keep a closed motion closed, its proposer's erasure alone redacting its title and body (`cella.redacting()` in `motion.stays_closed`), and refuse stances on it, and refuse an action or an option once a stance is given or the motion closed, so no one consents to one thing and is counted for another, raising SQLSTATE `09000`. The app role may select, insert and update motions, select and insert votes as the policy on secret stances lets it, and select and insert actions and options; the guards role, `cella_guards`, may select them all.

### Options

A motion carries none, one or several options, each a one-line text
and the actions it carries out, put to the members together so they
weigh competing ways of doing one thing in one motion (the operator,
12 Dec). `motion.option` holds each: the motion, its number in the
order proposed, its text, and at most one link to what describes it in
depth:

- a document at a pinned version: its Ref, `documents/<id>`, in `link`,
  the version, `<document>@<n>`, in `version`, and the canonical hash
  the database gave that version, in hex, in `hash`, so the members
  weigh that content, never the document's latest. `document-motion`
  judges it as it judges an action to adopt: the version there, of the
  document the Ref names, hashing as the option names it
  ([document-motion](../../grafts/document-motion/index.md)). The
  proposal's entry stores the Ref from the motion, `motions/<id>`, in
  the role this feat declares, `options` ("offers it as an option",
  `cella.lets_ref`, `server/drivers/pg/016-refs.sql`), so the
  document's Linked from names the motion, and a reader who reads no
  document of its circle sees the link as Restricted
  ([references](../../../../_corpus/doc/architecture/feats.md#references));
- or a file: core's blob, attached to the motion as it is proposed,
  through the attachments socket this feat's models declare,
  `attachments('motions', 'propose', 'profile')`, plugged by
  `blob.lets_attach` with `motion.holding`, the motion's circle and its
  proposer, whose file it is; the option names the attachment, `at-<n>`,
  in `attachment` ([attachments
  socket](../../core/feats/blob/index.md#attachments-socket)).

Another kind of record, as slides, may be linked later by its Ref; none
is built. An option's text is its proposer's words, as the motion's
title is: personal data of class `profile`, committed in the log and
kept in the vault, and erasing the proposer redacts it.

Each action names the option it belongs to, or none, the motion's own,
where the motion carries one option or none; in a motion of two or
more options every action names one. A proposal names, for each option, the actions
it carries by their numbers, `actions`, and no action twice, and its entry
logs them so, in `offered`; the fold gives each action its option. When the motion carries, only the
chosen option's actions run, each in its order as a motion's actions
run, and those of the motion's own; no other option's ever does (the
operator, 13 Dec: options keep their own actions). Which option is
chosen is `motion.chosen(motion)`: a motion of one option chooses it,
and a motion of two or more the option its members' ranked ballots
carry ([the count](#the-count)), none where they carry none, when it
carries out none of its options' actions. A motion of none or one
option is decided by its procedure's stances, as any motion is. `motion.actions` gives each action its option and
whether it runs should its motion carry (`runs`), which is what
`membership-motion`'s close carries out.

Options are fixed as actions are: the trigger that refuses an action
once a stance is given or the motion closed refuses an option too
(`motion.moved_with_proposal`), so no one weighs one set and is counted
on another.

`_tests/options.test.ts` (`cella test slice motion`): a motion of three
options folds by its entry and replays by evolve to the same rows; an
action naming no option in a motion of two, or an option the motion
lacks, is refused by evolve and by `motion.offers`; an option added once
a stance is given is refused; and a motion of one option runs its
actions, while one of three runs none. The e2e scenario
(`_e2e/options.test.ts`, `cella test e2e options`): a motion of three
options, one linking the statutes at a version and one attaching a
file, is proposed, its page reads them, the statutes' Linked from
naming the motion, and a reader who reads no document of a circle
seeing a link to one as Restricted among its properties; a link to a version hashing otherwise is refused; the motion
of three takes a ranked ballot, which gives its member's stance, and
refuses a stance of its own; a motion of one option carries its action,
one of three only the action of the option its ballots carry; and the
log folds row for row.

Who may vote on a motion, its roll, is what its procedure says ([procedures](#procedures)), and fixing it is this feat's, from core's seats and whether each counts ([the roll](#the-roll)): by default the people seated in its circle on the day it was proposed, never an agent or a service. A seat above carries no vote below.

- `motion.stance_power`: the power a stance needs, `vote`, on `motion:motion:vote`, which a procedure gives the seats on a motion's roll rather than a mandate; the feat's own row, as `cella.power` and `motion.cites` hold theirs, and what `cella check feats` reads the label against. The app role and the guards role may select it.

### Procedures

How a circle's motions are decided is a procedure policy, a sentence its
circle adopted by motion ([policies](../../../../_corpus/doc/architecture/policies.md)),
whose values are its terms, each marked once by its name:

```text
By the {label: extraordinary assembly}'s procedure, {procedure: extraordinary}, a motion is decided by a {method: majority} of {share: 2/3} of the votes cast, with a quorum of {quorum: 1/2} of those on its roll, by {ballot: open} ballot
```

- `procedure`: its name, lower-case letters and dashes, by which a motion
  is put to it and a circle defaults to it; a name no procedure has, or,
  in a policy of the assembly alone, a built-in one whose terms the
  policy repeats.
- `method`: `consent` or `majority`.
- `quorum`: the share of those on the roll who must give a stance, as a
  fraction (`1/4`), a whole percent (`25 %`) or `none`.
- `share`, a majority's alone, where it needs more than more for than
  against: the share of the votes cast, written as the quorum is, more
  than none and at most all.
- `ballot`, where not `open`: `secret`.
- `ranked`, where not `ranked-pairs`: `instant-runoff`, how a motion of
  two or more options is counted ([ranked ballots](#ranked-ballots)).
  Ranked Pairs, a Condorcet method, is every procedure's that marks
  none, the built-in ones' too; a name the method's (`{ranked:
  instant-runoff}`).
- `voters`, where not every seat: the roles whose seats in the motion's circle vote, by id, separated by commas (`{voters: lead, secretary}`); with none named, every seat votes.
- `veto`, where any: the roles whose seats on the roll may veto, written as `voters` is (`{veto: lead}`). A stance against, or an objection, from one of them is a veto: the motion does not pass, whatever the count. A veto role's seats are on the roll though `voters` does not name it.
- `consult`, where any: the circle a motion decided by it consults, by
  id (`{consult: coordination}`). It closes only once someone seated in
  that circle has said something on its deliberation, which they may
  ([the roll](#the-roll)).
- `label`, where not its name in words: how the New form and a motion's
  page call it, its first letter capitalised.

A procedure marks no other value. Each role `voters` and `veto` name,
and the circle `consult` names, is a grantee, and is one party of the
procedure, by its id and its kind (`votes`, `vetoes`, `consulted`). A
party names a grantee there is, and of its kind: a role votes or
vetoes, and a circle is consulted. A policy naming one there is not, or
a circle to vote or a role to consult, is refused as it is proposed and
again as it is adopted, the reason naming the party and what it names,
as `no role clerk for a procedure's vetoes` or `coordination is a circle,
and a procedure's voters are roles` (`motion.party_flaw`).

`motion.terms(marked)` reads the terms from the values as written, by
name, and says what is wrong with them; `motion.fraction`, a share as
written; `motion.named`, the parties the values name, and `motion.parties`,
a procedure's own, in one order, so the two compare; `motion.calls`, the
roles whose seats its roll calls; `motion.votes`, whether a seat in a role
votes by it; and `motion.consults`, the circle it consults. The values are
copied into `motion.procedure`, and its parties into `motion.party`, as
the policy is adopted, in the same verdict (`motion.procedure_from`): a
new row by the name it marks, or the built-in row of that name, which
names no policy yet and whose terms it repeats, now naming it. A
procedure is the scope's, by its name, so only the assembly's policy
makes a built-in one name it: another circle's procedure policy marking
a built-in's name is refused as it is proposed and again as it is
adopted, saying that a built-in procedure is the assembly's to adopt
and that a name no procedure has makes the circle its own
(`motion.procedure_flaw`). So no working circle's policy, ending, ends a
procedure every circle decides by. A motion
is counted by those rows, never by the sentence. A procedure's terms are fixed once a motion is put to it,
so a policy changing them names a new procedure and replaces the old
policy, which ends; a procedure whose policy has ended, or applies only
later, puts no motion, and a circle defaulting to one whose policy was
replaced decides by its successor ([below](#guards-of-the-circles)). A motion's page reads the terms it is decided by
from its procedure's row, by its name, whether or not its policy is in
force now or its reader reads the register, which is the members'
([circle](../../core/feats/circle/index.md#who-reads-the-structure)): a seat
that is no member reads the motions of the circles it reads in, and the
terms they are decided by; the New form offers only the procedures it
reads in force.

Lanterne's six procedures are policies of the assembly, adopted by its
founding motion, `m-2021-001`, which the seed carries in, each counting
a motion of options by Ranked Pairs; a seventh, the runoff assembly's,
`runoff`, which `m-2026-029` adopted, counts them by instant runoff, so
the fixture shows both counts.

`_tests/procedure.test.ts` (`cella test slice motion`): a procedure
marking `{ranked: instant-runoff}` is copied so, one marking none counts
by Ranked Pairs, and one marking any other method is refused, saying
what would fix it; a procedure counting by instant runoff is less
strict than the same one counting by Ranked Pairs; and a motion of
options replacing a protected policy, decided by an instant-runoff
procedure, is refused, naming Ranked Pairs as the fix.

### Requirements

A motion names no procedure: what it is decided by is its requirements,
never its proposer's choice
([policies](../../../../_corpus/doc/architecture/policies.md)). A
procedure rides on a mandate and passes down its chain, and each action
a motion carries acts under the collective mandate its circle holds for
the action's power; so its requirements are what those chains ask, and
the procedure protecting each policy it replaces or ends. It is decided
by the one of them as strict as all the others (`motion.as_strict`), or
by its circle's procedure where none asks one, as its policy's
replacements leave it (`motion.defaults_to`, [below](#guards-of-the-circles)). This feat reads core's
mandates and circles' procedures: it finds the requirements (`motion.required`) and refuses a
proposal decided by another (`motion.requires`), and
`membership-motion`'s `propose`, through which every proposal
goes, puts the motion to the one they fix, whatever the proposal says.

### Protected policies

A policy may name the procedure by which alone it is replaced or ended,
its adoption's `protected` argument, which the register keeps
(`policy.policy.protected`,
[policies](../../../../_corpus/doc/architecture/policies.md)). A motion
that replaces or ends a protected policy has that procedure among its
requirements ([above](#requirements)), and is refused unless it is decided
by that procedure or a stricter one, and the refusal names the procedure
it needs (`motion.protection_flaw`): as it is proposed, by `motion.asks`,
and again as its action is carried out, by `motion.adopts` and
`motion.ends`.

`motion.as_strict(a, b)` says whether procedure `a` is at least as strict
as `b`, so that every count that passes by `a` passes by `b` too:

- both decide by the same method; consent and a majority count
  different stances, so neither is stricter than the other;
- both call the same roll: every seat, or the seats of the same
  parties, those that vote and those that may veto;
- `a`'s quorum is no lower;
- for a majority, `a` lets veto every role `b` does, and its share of
  the votes cast is no lower: more for than against is stricter than
  any share of a half or less, and looser than any of more than half;
- `a` consults the circle `b` consults, if `b` consults one;
- `a` counts options by Ranked Pairs, or `b` by instant runoff: instant
  runoff can eliminate in an early round the option a majority prefers
  to every other, so a procedure counting by it is less strict than the
  same procedure counting by Ranked Pairs.

A procedure is as strict as itself; the ballot changes no count.

A protected policy is decided among options by Ranked Pairs alone (the
operator, 13 Dec): a motion of two or more options replacing or ending
one, decided by a procedure counting by instant runoff, is refused
whatever protects it, saying that a procedure counting by Ranked Pairs
would allow it (`motion.protection_flaw`), as it is proposed and again
as its action is carried out. A
policy is protected by a procedure in force, built in or by a policy in
force, and never by one looser than the procedure its own motion is
decided by, which would protect it from nothing: a motion by the
extraordinary assembly protecting a policy by the ordinary is refused. A
procedure neither stricter nor looser, such as consent beside a
majority, may protect it.

Lanterne's founding motion adopts the mandates taking its form's open
defaults, and the assembly's and
coordination's collective mandates to adopt and end policies and to give
and end seats, protected by the extraordinary assembly's procedure: a
motion of the assembly ending the mandate of its members to draw on their
account is decided by the extraordinary assembly's procedure, whatever
its proposal names, and ends it once passed by it; a motion the motion
feat alone puts to the ordinary is refused.

### Default policies

A policy may take a default policy of a legal form, its adoption's
`takes` argument (`scop-sarl-fr:ordinary`), which the register keeps
(`policy.policy.takes`, [legal forms](../../../../_corpus/doc/forms.md)):
then its kind, wordings and protection are the default's, as it reads
now, and a motion that takes one worded or protected otherwise is
refused, saying which (`policy.takes_flaw`): as it is proposed, by
`motion.asks`, and again as its action is carried out, by
`motion.adopts`, which also holds the register's policy to the default
the action names. An open default (a name coined here), a mandate default whose wording names
no grantee ("Those the org grants it to hold {power: log-time}, …"), is
taken by a mandate worded as a grantee clause of its own followed by the
default's words from `{power:` on, and several policies of a circle may
take one, one per grantee, as Lanterne's founding grants `log-time` to
the members of each of its four working circles by a policy of its own. The law's legal mandates are no default: no motion
adopts them ([legal
mandates](../../core/feats/circle/index.md#legal-mandates)). A motion leaves a default when it replaces the policy
taking it with one that takes none, or ends it; `policy.left_by(motion)`
lists what each motion left, as its page shows it.

Lanterne's founding motion takes the SCOP SARL's defaults: its six
procedures, the mandates of every circle's members, the assembly's collective
mandates, its open defaults, the law's floors on the work share and the
reserves, the five human-only rules, open books and its disclosure
rule; its role mandates, coordination's collective mandates and its
capital and work share terms are its own.

### Templates

An org's **template** is the list of actions its founding motion, or a
later one, starts from, which this feat's generator builds
(`shared/models/templates/`, [templates](../../../../_corpus/doc/architecture/policies.md#templates)):
`generate(parameters, { defaults, catalogue })`, a pure function of
four parameters, the form's defaults as the register keeps them and the
catalogue's countries. Its tables, beside it as data, name kinds, feats
and default keys by their strings, as a fixture's actions do, never by
an import.

| Parameter | Values | What it picks |
|---|---|---|
| `form` | `scop-sarl-fr`, `cta-es` | its defaults, and its country, `FR` or `ES` |
| `kind` | `worker` | open books and its disclosure rule; `timesheet` installed |
| `size` | `small`, `medium` | `medium`: a `coordination` circle, which arranges its own features, and the assembly deciding by `majority`; `small`: the assembly alone, deciding by `consent` as every circle is made |
| `books` | `later`, `now` | `now`: account, transaction, bill, returns, invoice and contact installed, with employment, payslip and expense for `worker` |

A template's actions, in order: the `coordination` circle (`circle`),
for `medium`; a policy taking each default of the form, in the form's
order, at its wording and protection, each open default, a mandate
whose wording names no grantee, granted to the members of the root
circle until the template work says otherwise, but `open-books` and `disclosure`
for a kind that has no open books; coordination's mandate to arrange
its own features, for `medium`, the one policy taking no default, since
it names a circle only a medium org has and as a default would read as
left in every other org; the assembly's procedure (`amend-circle`),
for `medium`; and
one `install-feat` naming meeting, document, report, project and
task, and what the kind and the books add. So it grants every power
by a mandate on a circle, a role or the members of the root circle, and
names no person, seat or support; the form's legal mandates no template
carries, since no motion adopts them.

Its name is `<form>/<kind>/<size>/<books>@<version>`, its version the
generator's, 2, and its hash the BLAKE3 of its actions as canonical
JSON (RFC 8785), in hex: the same parameters, version and defaults give
the same list and hash on every run. What the founding names of it,
`Started`, is its version, its parameters and its hash. The generator
refuses, naming what is offered: a form it has no tables for, a kind the
form does not admit, a size or books value it lacks, and `books = now`
where a feat it installs holds no data for the form's country, as
`circle.install_flaw` says it. Membership-motion's slice test holds each
of its eight templates to `motion.carries`, the catalogue and the
register (`policy.takes_flaw`).

**Adopting later.** An org founded from no template, or an older
version, proposes from one later in its root circle. `templated(db,
parameters)`, in this feat's api, generates the template of the
parameters and **expands** it against the org's state (`expand`, beside
the generator): an action already in force is dropped, a policy taking
the same default at the same wording and protection, or one taking none
at the same wording, a circle of that id, an amendment of a circle to
the procedure it decides by already, and an install's feats installed
already, the install dropped where none is left; a policy taking a
default the org holds at another wording or protection names that
policy in `replaces`; and the rest is kept in order. Its form must be
the org's, the form its founding names, read from the log's first
entry, which no later entry changes; it is refused otherwise, naming the
org's, whatever defaults its root's policies take, none or another
form's among them. Its hash is the expansion's, what the org was offered, its name
and version the generator's. The expansion is proposed as one motion,
its `template` naming the version, the parameters and that hash, which
its entry and `motion.motion` keep as given; members amend it as any
motion, and its procedure is what its actions' requirements ask, as
always.

### Ballots

A motion is decided by open or secret ballot, fixed as it is proposed: its procedure's, unless the proposal names the other. The built-in procedures a motion is put by are open, and `membership-motion`'s Propose… and Appoint… name a secret ballot for electing or removing a person, as orgs commonly do; an org's own procedure says which its motions take. `motion.secret(motion)` says whether one is secret.

- **Open**: a stance is logged as given, and every member reads every stance.
- **Secret**: the vote logs the stance as a salted commitment (`cella.personal` registers `motion.vote.stance`), and the vault keeps the stance under its member's key. The entry names its actor, as every entry does, so the log says that a member gave a stance and when, never which. In the read model, a row-level policy lets the app read a secret stance only as its own member's, or in a write's transaction; the guards role reads them all. How the roll and the tally show is `membership-motion`'s: the tally sealed until the close, each member's stance never.

`motion.cites` lists the actions that cite a motion, each with the power a collective mandate of the motion's circle grants it: each settles only once the motion its payload names has closed and passed, and only where its circle holds that power. A graft that joins this feat to an action's feat registers it from its migration by `motion.register_cite(action, power, owner)`, and this feat registers its own adoption and ending of a policy, `motion:policy:adopt` with `adopt-policy` and `motion:policy:end` with `end-policy`, the same way. An action so listed is in no `cella.power`, so no seat's mandate allows it. A graft covers every action listed with its guard (`membership-motion` that the motion passed on its roll, and this feat's own `mandated` that its circle holds the power): it registers the guard by `motion.register_cite_guard(fn, owner)`, kept in `motion.cite_guard`, which attaches it in `cella.guard` to every action listed so far, and `register_cite` attaches every guard so kept to the action it lists, so a guard covers the actions registered before it and after, and no graft puts a trigger on the register. A motion may also be put by an action of another feat's that proposes it in its own write, as `membership-motion`'s application does: the graft that composes it lists that action from its migration by `motion.register_put(action, owner)`, kept in `motion.puts`. A graft judging what a motion asks, however it is put, registers its guard by `motion.register_ask_guard(fn, owner)`, kept in `motion.ask_guard`, which attaches it in `cella.guard` to `motion:motion:propose` and to every action listed in `motion.puts` so far, and `register_put` attaches every guard so kept to the action it lists; so `account-motion`'s check of an admission's capital terms judges an application as it judges a proposal, and neither graft knows the other. Such a guard reads the motion its payload's `motion` names, as both actions' payloads carry it, and judges only what the motion asks. A graft's migration calls these functions and never inserts into the registers itself; only a migration may call them. The app role and the guards role may select the registers.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`motion.motion.circle` is the circle that decides; its stances, actions,
options and messages are in its circle, which `motion.in_its_circle` copies into
each as it is made. `motion.cites`, `motion.cite_guard`,
`motion.puts`, `motion.ask_guard`, `motion.stance_power`, `motion.carries` and `motion.procedure` are
registries and name none.

`motion:message:post` and `motion:motion:close` judge their power over
the motion's own circle, read by `motion.owning(jsonb)`, never over a
circle their payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

### Ranked ballots

A motion of two or more options takes a ranked ballot,
`motion:ballot:cast`, in place of a stance: its member ranks every
option, by its number, and none of these, `none`, each once, from 1, no
rank given twice and none left out (`{"2": 1, "none": 2, "1": 3}`), the
same ballot whichever method its procedure counts it by
([procedures](#procedures)). `motion.ballot` keeps it by its receipt,
and its member's latest received before the cutoff counts, from the
electorate, as a stance does ([the roll](#the-roll)). A secret motion
logs it by its commitment, the vault keeping its ranks under the
member's key, as a secret stance's; a member reads their own ballot,
and an open motion's ballots are read by whoever reads its circle.

The cast gives its member's stance by this feat's own `vote`, an effect
citing it (`cella.lets_follow`): For where it ranks some option above
none of these, Against where it ranks none there; under consent,
Consent where it ranks some option there, and where it ranks none,
Abstain, or Object from a veto party (`motion.ballot_stance`). So a veto
party ranking none of these first vetoes the motion, and its turnout,
quorum, vetoes and tally count it as any motion's; a stance on it is
refused but its member's latest ballot's. Its procedure, its roll and
its ballot, open or secret, still rule it.

- `motion.casts`, on `motion:ballot:cast`: the motion is there and
  open, and offers two or more options (`m-2026-014 offers 1 option: a
  ranked ballot weighs two or more. Give a stance on it.`); the ballot
  is the actor's own and they are on its roll with a seat that counts
  (`motion.own_stance`, `motion.on_roll`); a secret motion's is logged
  by its commitment, an open one's as cast; the ballot kept is the one
  its payload names; and its ranks are a ranking
  (`motion.ballot_flaw`): an option it ranks that the motion does not
  offer, one it leaves out (`m-2026-014's ballot ranks every option and
  none of these: rank option 3.`), a rank not from 1 to one more than
  its options, one past any integer among them, which it compares as a
  number and never overflows on, and a rank given twice, each saying
  what would fix it.
- `motion.stands`, on `motion:motion:vote`: a stance on a motion of two
  or more options is the stance its member's latest ballot gives; a
  latest ballot an erasure redacted is none cast, which casting again
  gives.

How the ballots are counted is [the count](#the-count).

`_tests/ballot.test.ts` (`cella test slice motion`): a ballot leaving
out an option or none of these, ranking one twice, ranking one the
motion does not offer, or giving a rank past any integer, is refused,
saying what would fix it; a ballot on a motion of one option is
refused; a secret motion's ballot is logged by its commitment alone; each ballot gives its stance, a veto party ranking
none of these first giving Object under consent; and a stance other than
its member's latest ballot's is refused.

### The count

A motion of two or more options is counted by its procedure's ranked
method ([procedures](#procedures)), over the ballots that count
([ranked ballots](#ranked-ballots)), each option and none of these a
candidate. The count is SQL in this feat's schema, read by the close:
`motion.option_count(motion)` counts, and `motion.option_tally(motion)`,
running as its owner, gives a reader of the motion what it counts: its
method, its rows, the candidate chosen or the tied, and its outcome,
sealed on a secret motion until its close, as `motion.tally` is.
Neither reads randomness, so the same ballots always count the same.

- **Ranked Pairs** (`ranked-pairs`, every procedure's that marks none):
  for each pair of candidates, how many ballots rank one above the
  other. A pair whose two counts differ has a winner, by the margin
  between them; the pairs are taken by their winner's margin, largest
  first, each locked in unless it would close a cycle with those locked
  before it; and the candidate no locked pair beats is chosen. Every
  ballot ranks every candidate, so two pairs of equal margin hold equal
  counts and nothing in the ballots orders them: they are locked in
  together where every order of them locks the same, and where some
  order locks otherwise, the count follows every order. Where every
  order chooses one candidate, it is chosen; where the winner turns on
  the order, or two candidates are each beaten by no locked pair, the
  count ends tied between them. Its rows are the head-to-head table:
  each ordered pair, the ballots ranking the first above the second,
  and, for the pair's winner, whether it was locked in, in every order,
  in none, or as the order falls (null).
- **Instant runoff** (`instant-runoff`): round by round, each ballot
  counts for the candidate it ranks highest among those left; a
  candidate counted on more than half wins, its round the last, and
  otherwise every candidate with the fewest is eliminated, unless that
  would leave none, when those left are tied. Its rows are its rounds,
  each candidate's count in each and whether it went.

The candidate chosen is carried only where it is an option and its
procedure says so: under a majority, head to head against none of
these, it holds the procedure's share of the ballots, as a stance holds
of those for and against (`share_num` in every `share_den`), more than
half where the procedure names none; under consent, the option chosen
over none of these is carried, objections the stances' to judge. So the
outcome is `carried`, the option chosen and carried; `not-carried`, an
option chosen and short of its share; `none`, none of these chosen; or
`tied`, naming the tied; and none where no ballot counts. A guard reads
no randomness, so a tie for the win, none of these, or an option not
carried carries nothing, and a later motion decides. A motion of two
or more options passes where its quorum is met, its stances pass by
its procedure, no veto stands and its count carries an option
(`motion.passes`); `motion.chosen` is the option carried, whose actions
alone its close carries out.

Lanterne's surplus vote, `m-2026-030`, counted both ways: nine ballots over a tool
library (1), a training fund (2) and a solidarity fund (3), each ranking
none of these last; four rank the tool library, then the training fund,
then the solidarity fund; three the solidarity fund, then the training
fund, then the tool library; two the training fund, then the tool
library, then the solidarity fund. Head to head, the training fund
beats the tool library five to four and the solidarity fund six to
three, the tool library beats the solidarity fund six to three, and
each beats none of these nine to none. Ranked Pairs locks every pair,
none closing a cycle, and chooses the training fund, which beats each
other, carried nine to none against none of these. Instant runoff
counts the tool library 4, the solidarity fund 3, the training fund 2
and none of these 0 in its first round, eliminating none of these; the
same in its second, eliminating the training fund, whose two ballots go
to the tool library; and the tool library 6 to the solidarity fund's 3
in its third, more than half, so it chooses the tool library. Lanterne
put it to consent, which counts by Ranked Pairs, so on 19 October it
carried the training fund; its options carry no action, and what the
fund pays for is a later motion's.

`_tests/count.test.ts` (`cella test slice motion`): the surplus vote
counted both ways, the training fund by Ranked Pairs with its table and
the tool library by instant runoff with its rounds; a Condorcet cycle
Ranked Pairs resolves at its weakest pair; pairs of equal margin whose
order turns the winner, ending tied; none of these chosen, carrying
nothing; an option short of two thirds, not carried; and a secret
motion's count sealed until its close. The e2e scenario
(`_e2e/ranked.test.ts`, `cella test e2e ranked`): Lanterne's surplus
vote, seeded, counted by Ranked Pairs and carrying the training fund,
its options read by a reader of the assembly's motions and by no one who
reads none; a motion of three options closed under each method, the
fixture's runoff assembly's counting it round by round, under consent
its stances given by its ballots, its table or its rounds drawn light
and dark, only the carried option's action carried out, and its log
folding row for row.

## Guards

- `motion.proposes`, on `motion:motion:propose`: the write proposed the motion on the verdict date, open until a later deadline, with as many actions as its payload names. `motion.offers`, on the same action: it carries as many options as its payload names, each action of a motion of two or more options naming one of them, and each file an option names attached to the motion by this write, of the class its socket takes and about its proposer (`blob.stored`); it reads several records, so it is `sqlOnly`. `motion.balloted`, on the same action: its ballot is the one the payload names. That each action applies is the guard of the graft registering its kind; that the actor sits in the circle, and that the proposal fixed its roll, this feat's own (`motion.sits`, `motion.fixed`, [the roll](#the-roll)).
- `motion.closes`, on `motion:motion:close`: the write closed the motion on the verdict date, and not before its deadline. A motion closes only at or after its deadline; closing early once every member has spoken needs to know who the members are, which is a graft's, and is not built. A close the scope signs itself, `cella.by_scope()`, the one write this feat lets the scope sign by listing `motion:motion:close` in `cella.scope_acts`, is judged by the same rules: a motion not yet due is refused it as it is anyone's close, so it closes only a motion whose deadline has passed ([the scope's own action](../../core/notary/index.md#the-scopes-own-action)).
- `motion.posts`, on `motion:message:post`: the message is the actor's own and names the motion, the message it answers, the mentions and the links its payload does, which are its text's, since the table generates them. That each mention names one member is `membership-motion`'s guard, that each link names a document `document-motion`'s.
- `motion.own_stance`, on `motion:motion:vote`: the stance is the actor's own (`cella.actor()`); no member votes for another. `motion.seals`, on the same action: a stance on a secret ballot is logged by its commitment alone, one on an open ballot as given. That the actor holds `vote`, on the motion's roll with a seat that counts, is `motion.on_roll` on the same action ([the roll](#the-roll)).
- `motion.asks`, on `motion:motion:propose`: each policy the motion would end is one of its circle in force on the verdict date, and each it would replace one of its circle and kind in force on the day the new one would apply were the motion closed at its deadline, its `from` or else the deadline, and replaced by no other policy, so a policy that one still to apply replaces already is refused, the reason naming that one and the day it applies, the one to replace instead; each is not protected from the motion (`motion.protection_flaw`, [protected policies](#protected-policies)); each policy the motion would adopt is a mandate, a rule or a procedure, a `right` refused with why (what the law gives every person or member is its legal form's legal mandate, which no motion adopts, and the rest a mandate the org grants), worded soundly for its kind (`policy.flaw`: each value marked once, with a value, and no stray brace, saying which way is stricter as `more is stricter` or `less is stricter` if at all, and only if it is an amount, a share, a day or a number; each such value of a rule saying it; a friendly wording marking none), its days written YYYY-MM-DD, applying no earlier than the motion's deadline and ending after the day it would apply were the motion closed at its deadline, its `from` or else the deadline, so an `until` on that day is refused as one before it is; protected, if it names a procedure, by one in force no looser than the motion's own; taking, if it names a default, one it is worded and protected as, an open default's wording from `{power:` on after a grantee clause of its own (`policy.takes_flaw`, [default policies](#default-policies)); and a procedure policy marks sound terms and names a procedure no policy has made, and a built-in one only in a policy of the assembly, as `motion.procedure_flaw` reads them ([procedures](#procedures)), and carries no `until` where it replaces one a circle defaults to (`motion.default_flaw`, [guards of the circles](#guards-of-the-circles)).
- `motion.authored`, on `motion:motion:propose`: the motion's author is the one its payload names, and is its own circle or a role its proposer holds by a tenure on the verdict date (`circle.tenure`, read on `cella.verdict_date()`). A proposal as another circle, or as a role no tenure of its proposer's runs that day, is refused naming the role, the day and what would fix it, as `the clerk role is held by no tenure of the proposer's on 2026-11-07. Propose it as ag, or as a role you hold that day.`, and never the person. Who votes on a motion a role authors is its procedure's parties, as on any other ([procedures](#procedures)).
- `motion.decides_by`, on `motion:motion:propose`: the procedure the motion is put to is built in, or its policy is in force on the verdict date.
- `motion.adopts`, on `motion:policy:adopt`: the policy the register keeps is the one the cited motion's action carries: named by that action, of the motion's circle and the action's kind, its wordings hashing as the action holds them (`policy.hash`; a guard reads no wording back), adopted on the verdict date and applying from the day the action names or the verdict date, whichever is later, until the day it names, which is after that: a motion closed so late that its `until` falls on or before the day the policy would apply adopts nothing, and its action is refused with that reason, as a guard refuses any carried action, while the close stands; the policy it replaces is in force that day and replaced by no other, since another motion may have replaced it while this one was open, or the action is refused the same way, the reason naming the policy that replaces it and the day it applies, never broken by the register's unique `replaces` or by `policy.adopt`'s exception; it ends that day and is not protected from the motion; it is protected as the action names (`protected`) and takes the default it names (`takes`), worded as that default reads; the entry commits to its hash; and a procedure policy has made the procedure its values say, which names it in `motion.procedure`.
- `motion.ends`, on `motion:policy:end`: the policy the cited motion's action names ended on the verdict date, by that action, was the motion's circle's, and is not protected from the motion. That a mandate policy's mandate is copied or revoked with it is core's circles' guard on both actions, which this feat attaches ([circles](#circles)).
- `motion.founds`, on `motion:motion:found`: motion's part of a founding is never settled alone, whatever the log holds: `motion's part of a founding, the founding motion, is never a write of its own: it is written inside the founding's write, the log's first entry. Found the org through membership-motion:scope:found.` What the motion holds, its roll, its stances and whether it carried, the founding's own guard judges ([founding](#founding)).
- `motion.operated`, on `motion:motion:vote`, on every stance `motion.register_stance` lists and on every action in `motion.cites`, registered by `motion.register_cite_guard`: an agent's stance or cited action is bounded by its operator, as core bounds one with a power ([agents](../../../../_corpus/doc/architecture/agents.md#every-agent-has-an-operator)), since neither is in `cella.power` and no mandate grants either; `motion.unoperated(actor, op, motion, day)` says why not. Its operator gives a stance's `vote` only where it votes on the motion itself: a person operating it on the motion's roll, with a seat that counts in its circle on the verdict date; a role of the motion's circle, or of every circle, whose seats the procedure calls to its roll; the motion's own circle. It gives a cited action's power, the collective mandate of the motion's circle, only where it answers in that circle: a person seated there on the verdict date, a role of it or of every circle, the circle itself. An agent with no operator uses neither. Its reasons name the role or circle that operates the agent, a person as "its operator, a person", and what would fix it, as `the actor is an agent operated by opw, and m-2031-001 is opc's: an agent holds no more than its operator gives it, and opw gives vote only in its own motions`. That the entry names its operator at all is core's agent check on every command, `circle_person.human` ([circle-person](../../core/grafts/circle-person/index.md#agents)).

Each guard's conditions are motion's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), guard
by guard, each the rules its guard names as its own, since several judge
one command: whether the motion, its action, its policy and its message
are there and as the write leaves them, by the payload, the actor and the verdict date; a motion proposed
as its own circle is the author rule's other way to hold, so its guard
has no `WHEN` that lets the write stand. What reads several records, a
role's tenures, the roll, the tally, the actions a motion carries, the
policies in force and their procedures, and whether a seat counts or a
circle holds a mandate, which is authority, is SQL's alone: rules marked
`sqlOnly` at their places, and `asks`, `empowers`, `requires`,
`circle_asks`, `fixed`, `counted_roll`, `consulted`, `passes_down`,
`leaves_default`, `keeps_default` and `operated`
whole, and `founds`, which reads no term at all, refusing motion's
part of a founding settled alone, as are core's four guards this feat attaches to a policy's
adoption and end. Each guard says its rule's words, its reason and its
fix with the values it read, a `sqlOnly` rule's among them: the motion
and the policy by their ids, its circle, its days, its ballot and its
action's number, the role it is proposed as, and the flaw a reading
function finds, and never a person; so a refusal reads the same in the
preview and from the notary: `motion m-2026-012 is open until
2026-10-31. Close it on 2026-10-31 or after.` The driver,
`server/drivers/pg/rules.ts`, lists each guard motion registers, and
`_tests/conformance.test.ts` (`cella test conformance motion`) holds
each guard's `WHEN`s equal to its rules compiled and its `THEN`s to
their words, and refusing and allowing as `decide` does, in the same
words, over generated states
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

The outcome is folded from the votes by `cella.consent`, `cella.majority` or `cella.share` over the roll, by the motion's procedure, its quorum and its vetoes (`motion.passes`, [the roll](#the-roll)).

## The roll

Who may vote on a motion and whether it passes, from core's seats and
whether each counts ([who may
act](../../core/grafts/circle-person/index.md#who-may-act)), and this
feat's procedures; no graft computes it, so a scope without membership
still votes by its seats. Its SQL is `server/drivers/pg/013-roll.sql`.

- `motion.roll`: who may vote on a motion, fixed as it is proposed:
  `motion.called` gives those its procedure calls, the people seated in
  its circle on the day it is proposed (`circle.seat`), every seat, or
  where its parties name roles that vote the seats in them
  (`motion.calls`), and the seats in a role
  that vetoes marked so. Only the motion's own circle's seats are read,
  so a seat above carries no vote below; seats are people's, so no agent
  and no service is ever called. `motion.fix` writes it inside
  `proposing`, and `motion.fixed`, on `motion:motion:propose`, refuses a
  proposal that did not: its roll is exactly those its procedure calls.
- `motion.counted`: who was counted at the close, the people of the
  roll whose seat counts in its circle on the verdict date
  (`circle_person.counts`), fixed by `motion.count` inside `closing`, so
  a later suspension or exit cannot change the outcome;
  `motion.counted_roll`, on `motion:motion:close`, refuses a close that
  did not count it.
- `motion.electorate`: who counts, once closed those counted, while open
  the roll's people whose seat counts now; `motion.stances`, the stances
  that count, the electorate's, received before the cutoff, but a
  redacted one; `motion.turnout`, how many count, how many gave a
  stance and whether that meets the procedure's quorum;
  `motion.passes`, whether it passes, its quorum met, by its method, and
  no veto, no one on the roll who may veto it giving, as their latest
  stance that counts, one against or an objection; and `motion.tally`,
  what a reader of the motion reads of it, sealed on a secret ballot
  until its close, run as its owner.
- `motion.on_roll`, on `motion:motion:vote`: the member is on the roll,
  and their seat counts in its circle on the verdict date, so a worker
  who is no member votes in their working circle and not in the
  assembly.
- `motion.sits`, on `motion:motion:propose`, `motion:motion:close` and
  `motion:message:post`: the actor holds a seat that counts in the
  motion's circle on the verdict date (`circle_person.sits_in`), the
  `propose` and `discuss` granted to the members of every circle being
  found on any seat; or, to
  post, one in the circle its procedure consults; or, to close, the
  actor is the scope itself (`cella.by_scope()`) and the motion's
  deadline has passed on the verdict date. `motion.consulted`,
  on `motion:motion:close`: a motion whose procedure consults a circle
  closes only once someone whose seat there counted on the day they
  posted has said something on its deliberation.
- `motion.carried`, on every action in `motion.cites`, registered by
  `motion.register_cite_guard`: the cited motion closed and passes on
  its roll. An op the close carries out, one a kind in `motion.carries`
  names that `cella.follows` lets follow `motion:motion:close`, settles
  only as an effect of the cited motion's own close: the entry
  `cella.cause()` names is that close, the decision whose receipt is the
  motion's cutoff, and a write sent on its own, through the REST or the
  cli shell, or as an effect of anything else, is refused, its fix a
  motion that carries it. Each of the motion's actions is carried once:
  the close carries an op no more often than the motion holds actions
  of the kinds that op carries out, and one more is refused, naming the
  entry that carried the last. A motion closes once, so nothing it
  granted is carried again after a later motion ends it. What a carried
  op's own effects carry, the capital an admission subscribes or the
  terms an adopted policy copies, follows that op as its cause, as
  `cella.follows` lets it.
- `motion.chose`, on every action in `motion.cites`, registered the
  same way: an action carrying out what a motion of options decides is
  one of the chosen option's, or of the motion's own. Where the cited
  motion carries actions of the kind the write carries out (by
  `motion.carries`' `op`), the one its payload's `n` names or every one
  where it names none, and none of them is the motion's own or of the
  option `motion.chosen` gives, it is refused, naming the motion and the
  option chosen: `motion m-2026-031 chose none of its options, and its
  actions to adopt are its other options'. Carry out what the
  motion chose.` A cited write no kind carries out, as the statutes'
  generation, is not judged by it. It reads several records, so it is
  `sqlOnly`.

`membership-motion` reads the roll to draw it, and its application,
which puts a motion in its own write, fixes the roll as a proposal does
and is judged by `motion.fixed` among a proposal's guards.

## Folds

Every action that writes the feat's schema says how its entry applies to the state before it (`server/drivers/pg/014-folds.sql`,
[folds](../../../../_corpus/doc/architecture/commands.md#folds)), at version 1: a stance inserts the
stance by the receipt its entry carries, on the entry's day, as its
commitment where the ballot is secret; a close sets the closed day to
the entry's and the cutoff to the receipt it carries, and counts its roll (`motion.count`); an adoption runs
`policy.adopt` on the action's terms as the folded motion holds them,
from the day the entry says it applies, and the procedure it makes, and
refuses a policy or a hash other than the entry's; an end runs
`policy.end` and refuses a day other than the entry's; the notary stamps
both with the register's events too, `registered` and `ended` at v1,
which policy's evolve makes the register from
([policy](../../core/feats/policy/index.md#folds)). A proposal inserts the motion its
payload names by its procedure, on the entry's day, its proposer the
entry's actor, its title and text as their commitments, its options in the
order listed, each text as its commitment and each file it attaches by
blob's `blob.fold_attaching`, and its actions in the order listed, each
with its option, then fixes its roll (`motion.fold_proposal`, by `motion.fix`, which membership-motion's
application folds by too); a message inserts the message by the receipt
its entry carries, on its day, its text as its commitment; a ballot
inserts the ballot by the receipt its entry carries, on its day, its
ranks as its commitment where the motion is secret. A founding
motion (`motion.fold_founding`, `server/drivers/pg/020-found.sql`),
which the founding's own fold calls, folds as the motion its entry
carries is proposed by `motion.fold_proposal`, its proposer the one the
entry names, then each stance it carries by its receipt, as its
commitment where the ballot is secret, then closed on the entry's day at
the cutoff it carries, its roll counted, and each policy it names copied
into its procedure and its electorate, as an adoption's fold copies
them; its entry carries the version of `proposed`, `voted`, `closed`
and `adopted`, which evolve replays it as, in that order.

Its evolve (`shared/models/evolve.ts`) makes its motions, their
options, actions, stances, ballots and messages from its domain events as its folds do: a
motion proposed under its id, in its circle, as the author it names or
else its circle, by the entry's actor on the entry's day, by its
procedure, whose method it keeps, with its ballot and deadline, its
title and text as their commitments, its options, each text as its
commitment, and its actions in the order listed, each with its option,
refusing an action naming an option the motion lacks, or none in a
motion of two or more; a stance and a message by the receipt their entry carries, on
its day, in their motion's circle, a secret stance and a message's text
as their commitments; a close setting the closed day to the entry's and
the cutoff to the receipt it carries. It knows each procedure's method
from the built-in ones, those the founding carried and those an adopted
procedure policy makes, by the method its wording marks. A motion
declares no lifecycle to step, so evolve sets its closed day as the
folds do and refuses what the tables refuse: a motion there, a
procedure none makes, a stance or a message on a motion not there or
closed, a receipt taken, a reply to no earlier message of its motion,
and a close of a motion closed. An erasure of a person's `profile` data
takes the commitments to the titles, texts and options they proposed and
the messages they wrote, and of their `books` data those to their stances,
redacting each, as the folds do (`cella.fold_erasures`). A message's
mentions and links, which the table generates from its text, evolve
leaves out; so too the roll and those counted, which core's seats and
each kind of person's counts fix (`motion.fix`, `motion.count`), and the
procedures and their parties, the policy register's values an adoption
copies (`motion.procedure_from`), and the electorate it keeps with core's
circles (`motion.elect`), which no evolve holds. It replays a
log from the rows its founding carried, each event upcast from the
version its entry was written at, as the notary stamped it (`$v`), to
the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and a motion another slice's
entry proposes by the same fold, as membership-motion's application
does, from the proposal that entry carries; every e2e scenario folded
holds it equal to `motion.motion`, `motion.option`, `motion.action`,
`motion.vote`, `motion.ballot` and `motion.message`, row for row, each commitment as the fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice motion`) folds a
fixture log by these folds and replays it by evolve, and finds the same
rows; `_tests/against.test.ts` holds that the comparison names a
row the replay misses, one it holds alone and a changed column.

`_tests/intended.test.ts` (`cella test slice motion`): a close is a
verdict, marked so on its label, and predicted by none, open or closed
already; a stance, a message and a proposal are predicted by none.
`_tests/conformance.test.ts` holds a close's check before showing equal
to the notary over generated states, its deadline ahead, due or past,
the motion open or closed, its procedure consulting no circle or one
heard or not, as a seat holding propose, one holding it not and a
person with no seat: made as the judged dry run, then signed and
submitted, applied by both or refused by both in the same reason and
fix. Its
proposals on a
circle's or a mandate's page, which `put` makes, are creates, each
form marked `creates`, so each shows once it settles.

## Handlers

Each of motion's handlers (`server/handlers/`) is a load, a
decide, an evolve and an append, as expense's are
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): it loads
the motion the command names with its actions, the message a reply
answers, the procedures and their methods, the write's receipt, who
writes and the verdict date; evolves the command as its domain event by
motion's evolve (`shared/models/evolve.ts`) on what it loaded;
judges what that leaves by motion's rules (`shared/models/rules.ts`),
guard by guard; and appends it, a stance, a message and a close only
where the motion is still open as it was loaded, its version, so an
append over a motion another write closed since is refused, in the words
`m-2026-012 moved on since it was read`. What the load finds missing,
closed or not yet due, and a stance or a message given as another, is
refused before anything is written, in the words of the guard or the
trigger that would refuse it, and what evolve or the rules refuse in
theirs; the guards and the triggers still judge every write as the
notary settles it, the authority, and judge alone what reads several records or
authority: a seat, the roll, a tenure, a mandate and the policies in
force. A title, a text, a message and a secret stance are evolved as
commitments the notary makes as it settles, the append writing the words
themselves; the roll, those counted and each procedure's terms and
parties stay read from core's seats, each kind of person's counts and the
policy register (`motion.fix`, `motion.count`, `motion.procedure_from`),
which no evolve holds.

- `vote` (confluent): the member's own stance, with the write's receipt, `cella.receipt()`, which the notary signs, the stance marked personal on a secret ballot. A stance on no motion (`no motion m-2026-099. Name a motion the org holds.`), on a closed one (`m-2026-012 is closed`) or for another member (`no one votes for another. Give your own stance.`) is refused before it is written; one off the roll is refused by its place as the guard judges it; the handler throws for none of them.
- `propose` (confluent): takes the lock on the numbering, the feat's own, since the notary's head lock is taken in `submit`, after the state that reads the number, so a second proposal at once waits on the first and takes the number after it (`_tests/race.test.ts`); loads the year's next number (`m-2026-013`, three digits or more, so `m-2026-1000` follows `m-2026-999`, in every list too, which orders ids by their number, never as text) and the procedure the write gives it, consent where it gives none, with its method and ballot; evolves the motion from none, as its author, the role the proposal names (`author`) or else its circle, its ballot the one the proposal names or else the procedure's, proposed on the verdict date, its options and its actions, an action naming an option the motion lacks, or none in a motion of two or more, refused in evolve's words; judges it by `proposes`' and `balloted`'s rules, a deadline on or before the day it is proposed refused in its rule's words; and inserts the motion, its options and its actions, each file an option carries stored and attached to the motion by blob's published write, `attaching`, in the motion's circle, of class `profile` about its proposer, before the option naming it. Its write, `proposing`, fixes the motion's roll in the same transaction (`motion.fix`, [the roll](#the-roll)); membership-motion's `propose` replaces it in the shell and gives it the procedure its requirements fix, by `proposing`. Submits `{ motion, circle, author, procedure, ballot, deadline, title, body, offered, actions, refs }`, the title, the text and each option's text marked personal, the proposer's words, so the log keeps their commitments; `offered` the options as the log keeps them, apart from the `options` the member signed, whose files the log never holds, each `{ text, link, version, hash, attached, actions }`, `attached` what blob's `committed` logs of its file with the attachment, the record and the circle, and `actions` the numbers of the actions it carries; `actions` as signed; and `refs`, where any option links a record, the motion's Refs in the role `options`, every one its options link.
- `cast` (confluent): the member's own ranked ballot on a motion of two or more options, with the write's receipt, its ranks marked personal on a secret motion ([ranked ballots](#ranked-ballots)). A ballot on no motion, on a closed one or for another member is refused before it is written, and one on a motion of fewer than two options, or ranking otherwise than every option and none of these each once, by evolve's words; it inserts the ballot where the motion is still open, and submits `{ motion, member, ranks, receipt }`. Its reaction, `ranked`, gives the stance the ballot gives by `vote`, an effect citing it.
- `post` (confluent): the acting member's message, with the write's receipt, perhaps answering another, which the load reads and evolve holds to an earlier message of the same motion. A message on no motion or a closed one, or as another member, is refused before it is written. It inserts the text, the row answers the handles it mentions and the documents it links, and it submits `{ motion, member, message, reply, body, mentions, links }`, those the row's, the text marked personal, so the log keeps its commitment. It signs the request's fields it reads, its motion, member, reply and text, so a request naming mentions or links of its own names nothing.
- `close` (ordered), and `closing`, the same as a write a graft extends in its transaction: evolves the motion loaded closed on `cella.verdict_date()` at the close's own receipt, its cutoff; refuses a close of no motion, of a closed one, and before its deadline (`motion m-2026-012 is open until 2026-10-31. Close it on 2026-10-31 or after.`) before it is written; sets the closed date and the cutoff where the motion is still open, then submits `{ motion, closed, cutoff }`. Its write, `closing`, counts the motion's roll in the same transaction (`motion.count`, [the roll](#the-roll)); whether the closer sits in the motion's circle stays the guard's; `membership-motion` replaces it in the shell with a close that carries what the motion passed as its effects, in the same transaction. The server runs it as the scope for each motion due ([at its deadline](#at-its-deadline)).
- `adopt` (ordered): adopts the policy a passed motion carries as its action `n`, read from the motion loaded, through the register's published write, `policy.adopt` (`adopting` in `@cella/org-policy/api`), in the motion's circle, from the day the action names or the verdict date, whichever is later, protected by the procedure the action names, if any, taking the default it names, if any; evolves the adoption on the motion loaded, which makes the procedure a procedure policy marks, and copies that policy's values into the procedure they make (`motion.procedure_from`); and keeps who counted on the motion, its electorate (`motion.electorate`), with core's circles as the policy's, `circle.elect` by `motion.elect`, which its fold keeps again, so open books' disclosure rule binds those people's figures alone ([open books](../../core/feats/circle/index.md#open-books)). It first asks `motion.replacement_flaw`, the SQL `motion.adopts` judges by, whether the policy the action replaces is still its to replace; where another motion replaced it while this one was open, or the motion carries no policy as action `n`, it writes nothing to the register, and the guard refuses the action with its reason. Submits `{ policy, motion, n, applies, hash }`, the hash of its wordings in hex. `membership-motion` runs it for each policy a passing motion carries, as it carries out the motion's other actions. `adopting`, the same as a write a graft extends in its transaction, is what this feat's circles' `adopt` extends with core's copy of a mandate.
- `found` (ordered, `first`): its write, `founding` in `./api`, whose state and payload the founding's write runs inside its own, reads the log empty, a log holding an entry refused; takes the lock on the numbering and loads the year's next number and the procedure the request names, with its method and ballot, one the org has none of refused; evolves the motion from none, proposed as its circle by the proposer named on the verdict date, its deadline that day, with its actions, then each stance by its receipt, `cella.receipt()` less the stances after it, then its close at `cella.receipt()`, its cutoff, judging nothing `proposes` judges, since a founding motion is proposed and closed in one day; inserts the motion and its actions and fixes its roll; refuses a stance by someone off the roll it fixed, one given twice, one its method does not count, and a founding motion with none, before any stance is written; appends each stance and the close and counts the roll; and copies the procedure and the electorate of each policy the register holds as adopted by the motion, by `policy`'s action number. Submits `{ motion, circle, author, procedure, ballot, deadline, title, body, actions, proposer, votes: [{ member, stance, receipt }], cutoff, policies: [{ policy, n }] }`, the title and the text marked personal, the proposer's words, and a stance on a secret ballot; each stance given is its `votes`, apart from the request's `stances`, since a payload restates the request wherever it names the same field.
- `end` (ordered), and `ending`, the same as a write a graft extends: ends the policy a passed motion's action `n` names, read from the motion loaded, on the verdict date, through the register's published write, `policy.end` (`ending` in `@cella/org-policy/api`). Submits `{ policy, motion, n, ends }`. `membership-motion` runs the circles' `end`, which extends it, for each policy a passing motion ends.

`propose`, `vote`, `close`, `castBallot`, `postMessage`, `adoptPolicy`,
`endPolicy` and `found` in its api, each named by its op (`<verb>` for a
motion, `<verb><Entity>` for a ballot, a message and a policy), and the
circles' `adopt` and `end`, each take a list, and the specs
`proposing`, `voting`, `closing`, `casting`, `posting`, `adopting` and
`ending` are one item's write
each. A command maps each item to its spec and runs them as one call
(core db's `call`), the atomic its label declares: a message's motion
loaded as its reader before the call's transaction, then item by item,
each in its own savepoint, so a proposal's number reads what the items
before it wrote, and two proposals in one call take two numbers. A
stance and a close load their motion inside the transaction, item by
item, so a second close of one motion in a call is refused as the
motion closed: a founder votes on and closes the motions of an org that
has installed nothing, whose seats cover no read yet
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)). A
message, an adoption and an end load the motion they name as their
reader, under their row-level policies: one they cannot read loads as
none, refused in the words one not there is (`no motion m-2026-099`),
or, for an adoption and an end, adopting or ending nothing, which their
guard refuses as it refuses a motion not there, so a refusal never
tells that a motion exists. A proposal, which makes one, reads its
number inside its transaction. A graft
extending a write extends its spec, as membership-motion's `propose`
and `close` do. The collection's
`propose`, `vote`, `close` and `post` are `plural` (`@cella/org-db`): a
form's post calls the command with one item and answers its write's
outcome, and a post of `items` calls it once with them all.

Its query by id, `motion(db, ids)`, takes the ids it reads and returns
their motions, each with its procedure's terms, its stances, its roll's
tally, its actions, its deliberation, the defaults it leaves and what
its close carried, in the order asked, one the reader cannot read or
that is not there left out: the motions, their procedures, stances,
seats, tallies, actions and messages each in one query whatever the
number of ids, and the defaults and effects motion by motion;
`motions(db)` returns every one.

The handlers, the circles' `adopt`, `end` and `putting` among them,
reach the database only through one port, `Motions`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection to load a motion as evolve holds it,
as its reader reads it, and for `putting`, and on the write's
transaction for the rest: to take the lock on the numbering and load a
proposal's number and procedure, read the org's procedures, the
write's receipt and who writes, insert a
proposed motion and its actions and fix its roll, append a stance, a
message or a close where the motion is still open, count its roll, ask
`motion.replacement_flaw`, copy a procedure policy's values, read a
policy's hash, and judge a proposal about a circle. Its pg driver,
`server/drivers/pg/motions.ts`, holds their SQL; the api binds
the handlers to it (`server/api/writes.ts`), so the shell, a graft
and every write a test calls take no port. The register's and core's
circles' writes, `adopting`, `ending`, `granting` and `revoking`, take
the write's transaction as before.

`_tests/handlers.test.ts` (`cella test slice motion`): a
proposal, a stance, a message and a close write the rows evolve leaves;
a close before its deadline, a stance and a message on a closed motion
and a stance for another member are refused before the append; and a
stance, a message and a close over a motion another write closed since
their load are refused, the other write rolled back with them; a call of
two proposals is one entry, taking two numbers; and a call of two
stances, one on a closed motion, applies the other and refuses it by
its place.

`_tests/found.test.ts` (`cella test slice motion`): `found` settled
alone on an empty log refused by `motion.founds`, leaving it empty; the
founding motion founded through a wrapping write, as the founding's
write runs it, numbered the year's first, its
roll the founders seated in the root, each stance before its cutoff, and
closed on the founding day, carried by consent, the procedure policy
policy's part adopted by it naming the procedure it makes and keeping
who counted as its electorate; a stance off the roll,
one given twice, one consent does not count and a founding motion with
none refused, leaving the log empty; on a log that holds an entry,
refused by `motion.founds` and, run inside another write, by its state,
each leaving no row; and the founding's entry folded into a scope with
no motion by `motion.fold_founding` and replayed by evolve, row for row.

### At its deadline

A motion still open once its deadline has passed, the verdict date on
or after it, closes itself: the server closes it as the scope, with no
person's write ([trust](../../../../_corpus/doc/trust.md#three-kinds-of-action)).
`motion.due()`, a definer function only the app calls, names each motion
still open whose deadline the verdict date has reached, by id alone,
oldest deadline first, since the scope holds no seat to read them by;
the slice lists it as its `due` (`@cella/org-db`), naming the
collection `motions` and its write `close`. The shell, but a demo's
whose clock stands on its story's last day ([due
writes](../../core/shells/web/index.md#due-writes)), asks it as it
starts and every minute after, and runs the close the collection's pages
run, an extension's where one replaces it, as membership-motion's does,
for each motion it names, one write each, as the scope: begun by
`cella.begin_as_scope`, which signs it with the key in office, its actor
the scope's address ([the scope's own action](../../core/notary/index.md#the-scopes-own-action)).
So the close is any close: it evolves the motion closed on the verdict
date at its own receipt, the cutoff that fixes which votes made it,
counts its roll, and carries each action its passed vote decides as an
effect in its transaction, each effect's actor whoever closed it, the
scope here; a failed vote decides nothing. A member's close at or after
the deadline that settles first stands, and the scope's then finds the
motion closed and is refused before it is written, so no motion closes
twice; a close the guards refuse is logged by the server and asked
again at the next sweep. A server that was down at a deadline closes
each motion due as it starts. Every motion with a deadline closes so;
the founding motion, closed at the founding in its own write, is never
due.

`_tests/due.test.ts` (`cella test slice motion`): a motion left open
past its deadline is due, and one not yet due or closed is not; the
scope's write closes it with no person's write, its entry's actor the
scope and its receipt's device the key in office, and the log verifies;
a motion closed once is due no longer, and a second close of it, the
scope's or a member's, is refused as closed; and the scope's write is
refused for a call of several items. The governance scenario
(`core/shells/web/_e2e/governance.test.ts`) runs the server's sweep on
Lanterne: a passed suspension closes itself and carries the suspension
out, its effect acting for the scope, a motion objected to closes
itself failed and decides nothing, and a member's close after the
scope's finds it closed.

## Circles

The circles' powers, by motion: the mandates core's circles and roles
hold, each a policy a circle adopts and ends
([mandates](../../core/feats/circle/index.md#mandates)), and whom a circle's
motion decides about (`010-circle.sql` to `012-requirements.sql`, and
in the shell `motion/circles`, `server/api/circles.ts` and
`client/api/views/circles.ts`).
Who sits where needs members as well, so seats by motion are
`membership-motion`'s, which builds on this feat.

It holds no table of its own for them: the actions are `motion.action`,
of this feat's own kinds, `policy` and `end`.
`motion.circle_action` reads them with the circle each is about: for a
mandate policy, the circle of the role it marks, or the circle it marks
for a collective mandate; for an end, the circle of the ended policy's
mandate. A role every working circle has (`*`) is the assembly's. It reads as its reader, so it shows the actions of the motions its reader reads.
`motion.concerns(op, args, decider)` names the circle any action a
motion of `decider` carries concerns, read by the op that carries it
out from its arguments at the proposal, or from its write's payload: a
mandate adopted or ended, the circle `motion.circle_action`
names; another policy, the deciding circle's own; a write naming a
circle, that circle, as a seat's; one naming a role, the role's
circle; and any other, as an admission, the assembly, since it
concerns the whole org.

### Guards of the circles

- `motion.decides(decider, subject)`: a motion of `decider` may
  decide about `subject`, never by where either sits, since circles
  never nest: the assembly about every circle, and any other circle
  about every circle but itself and the assembly. A circle does not
  decide its own seats or powers; another does.
- `motion.decider(subject, powers, day, grant)`: the circle a proposal
  about `subject` is put to, which `putting` and
  `membership-motion` ask: a circle other than the assembly that
  may decide about it and holds, on the day, a collective mandate for
  every power in `powers` whose scope covers `subject`
  (`circle.holds`), the first by id, or else the assembly. For a
  grant, `powers` is `adopt-policy` and the power granted, `grant` its
  values (its power, limit and budget in the base currency's minor
  units, read by string from the decimals the form typed, as `minor`
  reads them, never through a float, period and scope, and
  the days it applies from and until), and the circle's mandate for the
  power granted is one the grant is no wider than (`circle.wider`) over
  the days it applies, from the day it names or else the motion's
  deadline, until its own until or none: the days `motion.grant_flaw`
  judges it on, never the day it is proposed, so a grant is put only to
  a circle that may issue it under a mandate of its own, and neither
  `motion.grant_flaw` nor `circle.narrows` refuses it for the issuer
  `decider` chose: a circle holding `adopt-policy` alone, a mandate for
  the power narrower than the grant, or one ending before the grant
  applies or before its until, is passed over for the next, and where
  none is left the assembly decides it.
- `motion.grant_flaw(issuer, wording, from, until)`: what is wrong with
  a mandate policy of that wording a motion of `issuer` would adopt,
  applying from and until those days, as the field a form names it under
  and why, or nothing, which `putting` asks before it proposes a grant
  or a change: its values are unsound (`circle_policy.mandate_flaw`, under the
  field it is about); the issuer may not decide about its grantee's
  circle (`motion.decides`); or the issuer, not the assembly, holds no
  mandate for the power standing that day to issue it under, or none it
  is no wider than (`circle.parent_for`, `circle.wider`), the reason
  naming the parent and how the grant is wider, and saying to narrow it
  or put it to the assembly. Each reason names no one. Its values are
  read from the wording's marks by `motion.granting`, as the copy reads
  them, never from its words.
- `motion.issues(motion)`: what each action of a motion does to the
  mandates, which its page shows: for a mandate policy, the mandate it
  granted and its parent once closed, or while open the parent it would
  be issued under were it closed at its deadline and what
  `motion.grant_flaw` finds wrong with it; for the end or replacement of
  a mandate's policy, that mandate and every mandate below it its close
  revokes (`circle.under`), those standing on the day it ends while
  open, and once closed those its close revoked, as its write's
  `revoked` says, never one another write revoked the same day.
- `motion.circle_asks`, on `motion:motion:propose`: each mandate policy
  marks sound values (`circle_policy.mandate_flaw`: a role or a circle, a
  power in lower case, a cap by limit or by budget per month or year,
  never both, perhaps a procedure, perhaps a scope, and nothing else), a
  mandate's procedure is one the motion feat holds, and the motion's circle may
  decide it: about the role's circle or the circle a collective mandate
  is on; and the end of a mandate's policy is put to a circle on its
  chain as an issuer (`circle.chain`), the one that issued it or one
  that issued a mandate it is issued under, the assembly on every chain.
  A rule marking open books' disclosure values, the parts of the
  structure it publishes or the org's particulars is the assembly's and
  marks them soundly (`circle_policy.disclosure_flaw`,
  `circle.publication_flaw`, `circle.particulars_flaw`), and, since one
  of each stands at a time, replaces the one in force on days its own
  meet, which the refusal names, and is the motion's only one of its
  kind on those days (`circle.overlap_flaw`, `motion.standing_rules`).
  A rule marking a setting marks it soundly, for the motion's circle
  or, from the assembly, another, replaces the rule in force on days its
  own meet for that setting and circle (`circle_policy.setting_flaw`),
  and is the motion's only one for that setting and circle on those
  days (`motion.setting_rules`).
  And the policies the motion adopts, replaces and ends leave the
  assembly, once it is carried out, a collective `adopt-policy` mandate
  in force on the verdict date with no `until` (`circle.sovereignty`),
  judged at each action that ends or replaces one with the actions
  before it: a motion ending the last is refused at its proposal, and
  so is one adopting in its place one that applies only from a later
  day, while one adopting another in force in its place first passes.
- `motion.empowers`, on `motion:motion:propose`: the motion's
  circle holds, on the verdict date, a collective mandate
  (`circle.holds`) for the power of every action the motion carries:
  the power `motion.cites` lists for the action that carries out its
  kind (`motion.carries.op`), scoped to cover the circle the action
  concerns (`motion.concerns`). A motion of Web admitting a member
  is refused at its proposal, since Web holds no `admit-member`; so is
  a motion of a circle holding `seat-member` scoped `{scope: web}` that
  gives a seat in Brand, the refusal saying it needs one covering
  `brand`.
- `motion.mandated`, on every action in `motion.cites`: the cited
  motion's circle holds, on the verdict date, a collective mandate for
  the power `motion.cites` lists for the action, scoped to cover the
  circle the cited write concerns (`motion.concerns`, of the arguments
  of the action its payload numbers, `n`, or else of its payload), so a
  mandate revoked between the proposal and the close carries nothing, and nor does one that does
  not cover the write's circle. This feat
  registers it by `motion.register_cite_guard`, beside its own
  `carried`, that the motion passed on its roll. An admission settles inside
  the close, under the close's guards, so `empowers` checks it at the
  proposal alone.
- `motion.required(circle, actions, day)`: the procedure a motion
  of `circle` carrying `actions` is decided by, its requirements
  ([policies](../../../../_corpus/doc/architecture/policies.md)): for
  each action, what the chain of the collective mandate its circle holds
  for the action's power on the day asks (`motion.asks_of`, the
  nearest procedure stated on `circle.chain`), the first standing by id;
  and for each policy it replaces or ends, the procedure protecting it.
  It is the one of them as strict as all the others, or the circle's
  procedure where none asks one, or none where no one meets them all.
  `motion.requirements` lists them, each with why it is asked.
- `motion.requires`, on `motion:motion:propose`: the motion is
  decided by what `required` fixes on the verdict date, so a proposal
  naming another, or whose requirements no one procedure meets, is
  refused saying what they ask.
- On `motion:policy:adopt` and `motion:policy:end`, core's guards, the
  circles' and circle-policy's, which this feat attaches, its adoption and ending being the
  writes that grant and revoke a mandate:
  `circle_policy.grants` that a mandate policy adopted has its mandate as its
  values say, `circle_policy.revokes` that one ended has its mandate revoked,
  with every mandate issued under it,
  and `circle.narrows` on both that every mandate standing is a root
  the assembly issued or is issued under a parent its issuer holds,
  and is narrower than it, and `circle_policy.sovereign` on both that the
  assembly still keeps a collective `adopt-policy` mandate in force
  on the verdict date with no `until`. So a motion of coordination grants a
  working circle's role a mandate only under one coordination holds for
  the power, within its cap and its term. And `motion.passes_down`
  on adoption, as the feat that knows both mandates and procedures:
  a mandate adopted stating a procedure states one at least as strict
  (`motion.as_strict`) as what its parent's chain asks, so a procedure
  passes down the chain and no mandate issued under it loosens it.

The seed carries a circle's procedure in, and the fixture check holds
it to a procedure the motion feat holds, built in or made by a
procedure policy the fixture's motions carry; a motion's `amend-circle`
action changes it to a procedure in force, judged by
`membership-motion`'s guard on its action, not by a trigger on core's
table
([writes stay home](../../../../_corpus/doc/architecture/graft-placement.md#writes-stay-home)).
A circle's procedure whose policy a later one replaced decides as the
procedure the replacing policy makes, followed down the register's
replacements, each from the day it applies, to the last
(`motion.defaults_to(circle, day)`), which `motion.required` reads
where no chain asks a procedure and a circle's form shows as the
procedure its motions follow; so replacing Lanterne's consent
procedure, `m-2021-001/1`, moves every circle defaulting to consent to
its successor, with no write to core's table. A motion ending a
procedure policy, replacing it with none, while a circle defaults to
the procedure it makes (`motion.default_flaw`) is refused as it is
proposed (`motion.asks`) and again as its action is carried out
(`motion.leaves_default`), the reason naming the circles and saying
that a policy replacing it, or one ending it once they decide by
another, would pass. Nor does a circle's procedure lapse: a procedure
policy with an `until` that replaces one a circle defaults to, the
procedure it makes followed down the replacements, is refused the same
way (`motion.default_flaw`), as proposed (`motion.asks`) and as adopted (`motion.keeps_default`), the reason
naming the circles and saying that the same policy with no `until`
would pass; and an `amend-circle` action setting a circle's procedure
to one whose policy carries an `until` is refused by
`membership-motion`'s guard on its action, as proposed and as carried
out. So `motion.defaults_to` never stops at a lapsed policy.

### Handlers of the circles

- `adopt` and `end` (ordered, all or nothing), each taking a list: the
  motion feat's `adopting` and `ending`, extended in their one transaction under one verdict by
  core's `granting` and `revoking`, so a mandate policy's values
  are copied into its mandate as it is adopted, and its mandate revoked
  as it ends, with every mandate issued under it, by the policy's own
  write. They submit the motion feat's payload with the mandate, or none
  for a policy of another kind, and `revoked`, every mandate the write
  revoked, the one ended or replaced first, so the log says each.
  `membership-motion` carries out every policy a passing motion
  adopts or ends through them, each an effect of one item.
- `putting`: the proposal a motion about a circle (`about`, read from
  its page's form) makes, to the circle that decides it, naming no
  procedure, since `membership-motion`'s `propose` gives it the
  one its requirements fix: for a grant, the issuer it names, or else
  the circle `decider` finds holding `adopt-policy` and a mandate for
  the power granted that the grant is no wider than over the days it
  applies, the one it issues the grant under, or else the assembly;
  titled with what it decides.
  Granting a mandate is proposing its policy, from and until the days it
  names, its legal wording made from the role or the circle, the power,
  what it grants in words, its cap and its scope, each value marked
  (`The {role: finance} role holds {power: pay-supplier}, to pay suppliers, up to {limit: 3 000 €} a write`;
  `…, in its {scope: own} circle`; `…, over the records of its {scope: holder} alone`; `The {circle: coordination} circle holds {power: send-quote}, to …, by motion, up to …`);
  changing one is proposing a policy of those values replacing its own,
  and revoking one is proposing to end its policy, each put to the
  circle that adopted it, since a policy is replaced and ended by its
  own circle: a mandate the assembly adopted is the assembly's to
  change or end. A grant or a change `motion.grant_flaw` finds wrong is
  refused before anything is proposed, its reason after the label of the
  field it names. Setting open books'
  disclosure values is proposing the assembly's disclosure rule, its
  legal wording Lanterne's with the three values marked as core reads
  them ([open books](../../core/feats/circle/index.md#open-books)), replacing
  the rule in force, if any; withholding is proposing to end the rule in
  force, so no total of members' own figures is shared beyond each
  reader's own rights. Both are put to the assembly, whose rule it is;
  the values are judged by `circle_policy.disclosure_flaw` as the motion is
  proposed, never here. A withholding ends the disclosure rule in force
  on the verdict date and nothing else: one naming any other policy,
  put on another circle's page, or put where no rule stands is refused
  before anything is proposed, by `motion.withhold_flaw`, its reason
  naming the rule in force to name instead. It writes nothing: the circle
  page's `put` is `membership-motion`'s, which proposes it,
  its roll fixed in the same write by `proposing`.
  The writes that carry a passing motion out are
  `membership-motion`'s reaction to its close.

### The circles in the shell

Adds to the motions collection's `about` the circles a motion may be
put in, which the motion feat's New form offers.
On a mandate's page, while it stands, Change… and Revoke… (below,
under Shell). On a circle's page, which circle decides about it and the open motions
about it; in its Settings tab, its Mandates: those standing or yet to
be on each of its roles, then on its members, and on the assembly's
page every circle's members, but a circle's copies of the default
bundle, then on the circle itself, each by whom it is
granted to, its power, its cap, what it covers, the circle that issued
it and whether it stands or is yet to be, in the Mandates collection's
words, each opening its own page, with Propose… beside them: granting
a mandate to one of its roles, to its members or to it, changing one of its mandates
or revoking one, with a deadline and why, posted to the `put`
membership-motion serves (below, under Shell); and, in its Policies tab, the
policies it adopted that are in force, each as its legal wording
reads (`policy.sentence`), its kind, whether it takes a default of the
org's legal form (Default, or Default, since updated, where cella has
changed that default since) or is the org's own, the motion that
adopted it, linked, and the days it applies from and until, read from
the register in org's core (`inForce` in `@cella/org-policy/api`); and,
where the circle left any, its Defaults left: each default of its form
it left, let lapse or never took, its sentence, its form, the motion's
action that left it, linked, or Lapsed where its policy ended by its own
until, and the day (`departures`,
[legal forms](../../../../_corpus/doc/forms.md)).

On the assembly's page, in the same tab, Open books is where the org configures what
it shares with every member of the totals of members' own figures,
their pay, time, capital, work share and expenses (`disclosure`, read
from `circle.disclosed` on the verdict date). It says whether a
disclosure rule stands, since when and by which motion, linked, and
shows one row per setting the
[disclosure study](../../../../_corpus/doc/disclosure.md)
recommends: whether such totals are shared at all, off unless a rule
stands; the fewest people a total may count, 5 by default, from 1 to
200; the most of a total one person may put in, 50 % by default, from
20 % to 100 %; and the most two may, 80 % by default, from 40 % to
100 %. Each row gives the value in force and the value proposed, and
beside the value proposed the study's plain words on whether it
exposes personal data and why, marked as it is typed, before anything
is proposed (`exposure`, in the feat's `shared/models/disclosure.ts`):
**Exposes personal data** where a member can work out another's figure
from the totals alone (sharing on, one or two people, a check turned off at
100 %), **Weaker than the default** where it hides fewer totals than
the study recommends (three or four people, a share above the
default), and **A precaution, not a promise** for the default or
stricter; no value is called safe or anonymous. Its last row is the
rule no value turns off: the port withholds within each report, so no
withheld cell is had by subtraction there, but checks no report against
another view or period, so a member may still subtract one shared total
from another, or use what they know outside the books. Below, its form proposes the three values as a
motion of the assembly, with a deadline and why, prefilled with those
in force or else the defaults, posted to the `put` membership-motion
serves as `disclose`; and where a rule stands, a second proposes
ending it, `withhold`, which ends that rule and nothing else. A
refusal, a value outside its range among them, or a withholding that
names another policy, is put on another circle's page or finds no rule
standing, is the SQL's, saying what would fix it. No other circle's
page shows Open books. The values it shows and proposes are those for
every counted view; a view's own, which a rule's wording marks
([open books](../../core/feats/circle/index.md#open-books)), it neither
shows nor proposes, and a rule it proposes replaces the standing one
whole.

## Grafts

- `membership-motion`, which this feat declares: what a motion decides of a membership, the seats and circles a motion gives, ends and makes, and the founding; it draws the roll this feat fixes.

## Shell

The `motions` collection, open ones first. Its New form proposes one:
the circle it is put in, from those its circles' part lists in the
collection's `about`, and no procedure, since its requirements fix the one it is decided by, which its page shows; whom it is put by, its chosen circle or a role the acting member holds by a tenure on the day (`motion.authored`), the roles listed in the collection's `about` for that member (`authors`, by active tenure), its circle by default. Choosing a role sends its id as the proposal's `author`; choosing the circle sends no author. The server checks the choice again on the verdict date. The form also asks for the deadline, the title and the body, its choices of circle, author and kind held by its hook's state class, `NewMotionState`; and the
actions it carries, each a kind from `motion.carries`, whose arguments the
form then asks for: Adopt a policy asks for its kind, from the three this feat adds to the collection's `about` (`policyKinds`), its wording with each value marked `{name: value}`, perhaps its plain words, the days it applies from and until, the policy it replaces, from those not ended (`policies`), the procedure that alone changes it, from those in force (`protections`), and the default it takes, from the defaults of the forms the register offers (`defaults`); End a policy asks for the policy it ends, from the same list. Its options are added one line each, by Add an option, each perhaps linking a document at a version, picked from the versions `document-motion` adds to the collection's `about` (`pins`, each with its document's Ref and its hash), or a file uploaded with it, never both; and each action names the option it belongs to, from those added, or none, the motion's own, which a motion of two or more options refuses. A motion's page shows the circle it is put in by name (`circleName`), linking to its page, and who put it, its circle or the role by name (`authorName`), never the person who proposed it as that role, linking to the page of the circle it is or the role is of (`authorCircle`), its body and each action it
carries, its arguments by its kind's labels, a member by name, the default a policy takes as its form names it, each default the motion leaves and by which of its actions, every stance given as its activity, on a secret ballot the reader's own alone, and closes it (`close`), a verdict, marked `verdict` on its label and its form, which the page never predicts ([immediate intent](../../core/libs/ui/index.md#immediate-intent)): what the close decides is the notary's, its cutoff the close's own receipt, which the server takes, and passed or rejected counted from the stances that cutoff fixes, the roll counted that day and the quorum, so the page never predicts it; before it draws Close motion, the server judges the close by its own guards for the motion, made as a dry run the notary judges and rolled back (`verdicts` in its slice, from its labels), and draws it unavailable before the motion's deadline, with `motion.closes`'s reason and fix, as one the reader holds no power for is. Pressed, Close motion is pending and the motion drawn as read until the notary answers, then closed, its Vote panel naming its outcome and its Effects tab what it carried, as the entry it settled says; refused, Close motion says why and the motion stays as read. A stance (`vote`) and a ballot (`cast`) show once they settle: its receipt is the server's, and on a secret ballot the log keeps it as its commitment alone; so does a message (`post`).
Once closed, it shows under the close each effect the close's
transaction wrote, as the log keeps them (`effects`, read with the
motion): every entry after the close's own and before the next
decision's, since a write's entries are consecutive, in the order
logged, each by its kind's label where `motion.carries` registers its
op and by its action's words where none does (`Generate document`, `@cella/org-commands`), settled or forgone, and the entry it
follows, the close or an earlier effect. A forgone one is marked so,
with the reason its entry keeps, which `motion.forgone` gives whoever
reads the motion, by the motion's own reading rule, as `motion.tally`
gives its counts, never through `cella.disclosed`: a forgone entry is
the notary's record that an effect was refused, its form that reason
alone, which no slice's handler makes and so no slice keeps in its
rows, and the log's form is its owner's, so the function reads it as
its owner, an audience it declares. A guard's reason names no one, so
every reader of the motion reads every forgone effect's reason. So an admission forgone with the subscription
it requires shows forgone, its reason naming the refusal it follows,
over the subscription, forgone with its own reason, the statutes'
minimum and the shares asked. The outcome the close's post returns
holds the same; the page reads them from the log, so they stand once
the outcome is dismissed, for every later reader.
Its roll and its outcome are this feat's ([the roll](#the-roll)), drawn with the stance form by `membership-motion`;
the stance it posts is this feat's `vote`, for the acting member.

A mandate is granted, changed and revoked from where it is read, by a
motion this feat proposes from the circle's Settings tab, its
Propose… form beside the mandates it lists, posted to the `put` membership-motion serves, or, for a mandate that
stands, from its own page, whose Change… and Revoke… post the same
forms, of its own policy, to the `put` membership-motion serves there
(`revised`); a revoked or expired mandate's page offers neither. A
mandate's page finds the circle whose Settings lists it from its grantee
as the mandate holds it, a role, a circle, the members of a circle or
the members of every circle, and never falls back to the assembly for
one it can read: a mandate granted to the members of Web is changed and
revoked as Web's page lists it, one granted to the members of every
circle or to a role every working circle has as the assembly's does
(`revising`). Grant a mandate asks for
its grantee, a role of the circle, the members of the circle ("Members
of Web", `members:web`), on the assembly's page the members of every
circle too ("Members of every circle", `members:every`), or the circle
itself, by motion; a power and what it grants in words; perhaps a limit per write or a
budget and its period; perhaps a scope; perhaps the days it applies
from and until; and the circle whose motion issues it, the assembly or
another that may decide about the circle and holds `adopt-policy` by
motion (`issuers`), or else the first that holds a mandate to issue it
under, or the assembly (`motion.decider`). The form writes the mandate
policy's sentence with its values marked (`worded`, in the feat's
`shared/models/circles.ts`), the members as `The members of the
{members: web} circle hold …` or `The members of {members: every}
circle hold …`, shows it as it will read as it is typed, and
proposes a motion of the issuer carrying Adopt a policy, its procedure
the one its requirements fix. Change one of its mandates is the same
form filled with the chosen mandate's values, or with the values of
the mandate whose page it is, proposing a policy that
replaces its own, a motion of the circle that issued it, whose policy
it is; Revoke one of its mandates proposes ending its policy, a motion
of that circle too. Replacing or ending a mandate's policy revokes every
mandate issued under it the same day, and the form says so. Before
anything is proposed, a grant or a change is judged by
`motion.grant_flaw(issuer, wording, from, until)`, from the day it would
apply, the deadline unless it names one: its values as core holds them
sound (`circle_policy.mandate_flaw`), its issuer one that may decide about the
grantee's circle (`motion.decides`), and, for an issuer other than the
assembly, a mandate it holds for the power standing that day that the
grant is no wider than, found by the SQL that finds its parent as it is
adopted (`circle.parent_for`, `circle.wider`). A refusal is the write's
outcome, the label of the field it is about first, then what is wrong,
with the values it read, and what would fix it: a cap wider than the
parent's names the limit, the parent mandate and both caps; no mandate
to issue under names the issuer and the power. A motion's page shows,
under Mandates, what its actions do to the mandates (`motion.issues`):
for each grant, the parent it would be issued under were it closed at
its deadline, and what `motion.grant_flaw` finds wrong with it as it
stands, or once closed the mandate it granted and its parent; for each
end or replacement of a mandate's policy, that mandate and every one
below it its close revokes the same day (`circle.under`), or once
closed those it revoked; each by its power, its grantee and its issuer
by name, and its cap in the words of core circle's `cap` (`./models`), linking to
its own page and its chain.

A motion's state is open, passed or rejected: open until its close,
then passed or rejected by the outcome of the stances the close froze.
The outcome is this feat's (`motion.tally`), and `membership-motion`
reads it in SQL and gives the collection its State column and its board.
Of its outcome, this feat reads only whether and when a motion closed.

A motion's page, its header's crumb its id, has four tabs: Overview,
the motion's body in full under its deadline and what the grafts say is
decided (whom it admits, the version it adopts, the outcome), what
its actions change, each as its diff, and under
them its Activity, the stances given in time order, their one home;
Stances, the roll and the acting member's stance; under the Overview's Activity, not a tab of its own, its Discussion, its
deliberation, drawn as every comment is
([comments](../../core/libs/ui/index.md#comments)): each conversation, a
message that answers none with every reply under it, one card, each
message in its rich text under the one it answers, a mention drawn by
`membership-motion`'s `member` embed and a link by `document-motion`'s
`document` embed; while it is open, a message's Reply, at its top right
on hover, goes to the box at its card's foot, which answers the card's
first message or the one Reply chose, said inside its top, and the box
under the cards posts a message as the acting member; Effects, what its actions do to the
mandates and, once closed, the effects its close carried, or that it
carries them at its close. Its diffs fill one slot by the kind of action:
the graft that carries a kind out shows each change it makes as the UI
core draws a change (`Diff`, [the UI](../../core/libs/ui/index.md#components)),
on the Overview and again on Effects, a circle's features as their tree
with its marks and a circle's or a role's terms from the value they
replace, by `membership-motion`; a policy's text is the next. Who put it, by what procedure and in which
circle are its properties, and the template it was proposed from, by
its name (`scop-sarl-fr/worker/medium/now@1`), where it was one: so its
page is an adoption as one grouped change, the template, the actions it
carries under it and, once closed, every entry citing it as its close
carried them, on Effects.

A motion drawn inside a body is one card, the feat's plug into core's
embed socket, its page's `embed` (`components/Card.svelte`;
[embeds](../../../../_corpus/doc/architecture/shells.md#embeds)), composed of the
UI core's own `Card`, `Chip`, `Value` and `Meta` ([the UI](../../core/libs/ui/index.md#components)):
its title a `Chip` linking to its page, the circle it is put in and who put it, each by name (the circle's name or the role's name), method and where it stands, from
the motion as its reader reads it. A document or a meeting's minutes
embed it by its Ref, `motions/<id>` (`server/drivers/pg/016-refs.sql`), and no graft
draws it.

Its pages and blocks draw only the UI core's own components: Discussion's
thread is the UI core's `Conversation`, by its own `id`, and its reply
and comment boxes are the UI core's `Composer`; its mandate links are
`Cell`'s own `href`, never a wrapping `<a>`. No raw element, no `class=`,
no `phosphor-svelte` and no `Intl` of its own. Its tones are its own
maps in `shared/models/motion.ts` (a stance's, the vote's state's, an effect's,
a motion's card's, closed or open)
and `shared/models/circles.ts` (a policy's default, a departed one), never a
literal in a block's markup.

## Code

Motion is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the motion, its actions, stances, procedures and tones, its domain events and their evolve, its thread, its circles' proposals, open books' disclosure, its rules and the template generator (`templates/`); `./models` |
| `server/ports/` | interfaces | `Motions`, what its handlers need of storage |
| `server/handlers/` | handlers | `propose`, `vote`, `close`, `cast`, `post`, `adopt`, `end` and `found`, the writes a graft extends, `founding`, the founding's part, the circles' `adopt` and `end`, and `putting`, each handed its port, and what they share to load, decide, evolve and append (`evolved.ts`) |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Motions` port over `motion.*`, its reads of motions, its circles' reads, its rules compiled to its guards' SQL, and its folded motions compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its circles' slice and its analytical contract; `./api` |
| `client/hooks/` | hooks | the state classes of the New form, a ranked ballot, a motion's thread, the circles' form and open books, and their hooks |
| `client/components/` | components | `Card`, the motion's card any body embeds, and its blocks: `Create`, `Text`, `Vote`, `Effects`, `Close`, `Discussion`, and the circles' `Grants`, `Put`, `Revise`, `Granted`, `Mandates`, `Policies` and `OpenBooks` |
| `client/api/` | bindings | the handle of its `motions` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `motionsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `motions` collection and its page, and its circles' part, which the shell mounts by spec; `./app` |

## Domain

Ported from seedling's `specs/feat/06-motions.md` under this repo's labels and grafts: motions with the actions they carry, stances and the close. Amendments, delegates, which a procedure would configure, a second call without a quorum and closing early once everyone has spoken are not built.

## Queries

The grafts joining motion read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: views in `server/drivers/pg/018-queries.sql`, each reading as its reader under the tables' own row-level policies, so a graft's read shows a motion only to whoever reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). `motion.docket` holds each motion, its procedure and its days; `motion.actions` what each decides, an action a row, with the option it belongs to and whether it runs should its motion carry (`runs`); `motion.options` the options each carries, an option a row, its link, version, hash and attachment; `motion.messages` each message posted on one; `motion.followed` each procedure a motion follows; `motion.votes` each stance received; and `motion.rolls` each motion's roll. A graft's guard reads them as `cella_guards`, whom every one of those policies lets read the whole, so motion publishes no guard query.

The grafts joining motion call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `motion.passes`, whether a motion passes, `motion.electorate`, who counts on it, `motion.secret`, whether it is taken by secret ballot, `motion.votes`, whether a seat in a role votes by a procedure and `motion.required`, the procedure a circle's actions require on a day; and its guards on a proposal and a vote, `motion.balloted`, `motion.decides_by`, `motion.empowers`, `motion.fixed`, `motion.on_roll`, `motion.proposes` and `motion.requires`, each the reason it refuses or null, which membership-motion and motion-proposal call in their own guards. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `motion.motions` and `motion.procedures` to the analytics shell: each motion, its procedure and its days. Stances are not shared: a secret ballot's roll is never shown, and an open one's is on the motion's page. `motion.motions` is scoped by `circle`, the circle that owns the motion, and `motion.procedures` is shared by `id`, as the legal form's. Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside them, `motion.readable`, in `server/api/readable.ts`: each motion its reader reads, its id, its circle and its title, reading as its reader, by which a command that names a motion loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Becoming decision

**Label: proposed** ([labels](../../../../_corpus/doc/architecture/labels.md)): a design for the operator's approve of its intent, from their word of 25 December, and nothing here is built: "Im considering renaming motions to decisions. Reasoning: the feat can act as an interface to the notary, and include individual decisions too (ADR style)", and on its words: "You wouldnt say a decision was rejected. You would say there was a decision to reject a proposal." The rest of this doc, the glossary and [architecture](../../../../_corpus/doc/architecture.md) say what holds today. This section writes "org" for the subject cella serves and "coop" only of a cooperative as such, by the operator's org ruling.

**Why it reverses 1 November.** On 1 November the `decision` feat became `motion` (5d2e44a18): how a circle acts as a whole is a motion, a passed one is a decision in plain speech, and the code keeps no row and no name called decision. That holds while the feat only puts things to a circle. It stops holding on two new grounds. The feat would also keep the choices one holder makes alone under a mandate, which no one moves before a body and which are no motion in any sense. And the record outlives its outcome under a name that misreads it: a motion is "rejected" or "passed", where what happened is that there was a decision, to adopt a proposal or to reject it. So the record is named for what it is once made, and the word "decision" moves from plain speech into the code.

### The record

The feat `motion` becomes `decision`. A decision is the record from the moment it opens, never only once it passes: it is opened, considered and decided, or withdrawn by whoever opened it before it is decided.

Its options are its **proposals**, each one line with its own actions and at most one pinned document or file, as an option is today ([options](#options)), the proposal feat's word free since that feat was removed on 12 December. Deciding picks one proposal or rejects them all, "none of these"; a decision of a single proposal adopts or rejects it, and one of none decides its own text alone. Its states are `open`, `decided` and `withdrawn`, never failed, lost or rejected: a decided decision says what it decided, the proposal adopted, the one chosen of several, or none, and its page reads "decided to reject the proposal", never "rejected". A circle's decision whose quorum is not met or whose count is tied is decided too, to adopt nothing, saying why; a later decision takes the matter up again, as a later motion does today. Withdrawing is new: today a motion is closed or left to its deadline.

### Two ways it is decided

- **By a circle's procedure**, as today's motion is: put to the circle, its roll fixed as it opens, its stances or ranked ballots counted at its close by the procedure its requirements fix ([requirements](#requirements), [the count](#the-count)), the chosen proposal's actions carried out under the circle's collective mandate.
- **By one holder under a mandate**, an individual decision written as an architecture decision record is: its **context**, the matter and what bears on it, its body; the **proposals considered**; the **choice**, one proposal or none; and its **consequences**, what follows from it and what it gives up, written as it is decided. It names the mandate it is made under, held by the decider through a tenure on the day it is decided, and has no roll, no stance, no ballot and no deadline. Its chosen proposal's actions run as effects of the deciding entry, its actor the holder, each judged by its own guards and by the holder's own power, as if they had signed it themselves ([trust](../../../../_corpus/doc/trust.md#three-kinds-of-action)). A holder decision is refused where its actions' requirements ask a procedure: a mandate naming one, or a protected policy it would replace or end, is decided by a circle's procedure, never by one holder ([protected policies](#protected-policies)).

Its text, proposals, context and consequences are its writer's words, personal data of class `profile`, as a motion's title and body are today.

### The boundary

Decision is no write path for other feats. Every slice still writes its own rows through the notary itself, by its own commands ([I. Sealing](../../../../_corpus/doc/architecture/axioms.md#i-sealing)), and a decision's actions are those slices' commands, carried out as a passed motion's are today. What makes the feat "an interface to the notary" is reading, never writing: it reads the log to show any entry as decided by whom under which mandate, its actor, its op's power and the mandates their tenures gave them over the record's circle on its verdict date, derived from core's circles and the log and never stored, with the decision record it cites where it cites one. A command a holder signs with no record behind it is shown so too, a decision with no record.

The notary already says "decision" of something else: the one write in a transaction a member signed, which its effects follow ([effects](../../core/notary/index.md#effects)), in its docs, `core/libs/db` and `core/libs/guards`' log walk. The two meanings part where a circle decides, since a circle's decision is signed by no one and its close by whoever closes it.

### What the rename touches

| What | Today | Becomes |
|---|---|---|
| feat and schema | `feats/motion`, schema `motion` | `feats/decision`, schema `decision` |
| tables | `motion.motion`, `motion.option`, `motion.action`, `motion.vote`, `motion.ballot`, `motion.message`, `motion.procedure`, `motion.party`, `motion.carries`, `motion.cites`, `motion.stance_power` | `decision.decision`, `decision.proposal`, and `decision.action`, `.vote`, `.ballot`, `.message`, `.procedure`, `.party`, `.carries`, `.cites`, `.stance_power`; `decision.decision` gains `kind` (`circle` or `holder`), `mandate`, `consequences` and `decided`, its state `open`, `decided` or `withdrawn` |
| ops | `motion:motion:propose`, `vote`, `close`, `motion:ballot:cast`, `motion:message:post`, `motion:policy:adopt`, `end` | `decision:decision:open`, `vote`, `close`, `decision:ballot:cast`, `decision:message:post`, `decision:policy:adopt`, `end`, and new `decision:decision:decide`, a holder's, and `decision:decision:withdraw` |
| permissions and registers | `cella:motion:<verb>`; `motion.register_carries`, `register_cite`, `register_cite_guard`, `register_stance`, `register_owning` rows | `cella:decision:<verb>`; the same registers in `decision`, each graft's migration calling them by the new name |
| guards and queries | `motion.sits`, `on_roll`, `passes`, `chosen`, `mandated`, `carried`, `operated`; `motion.docket`, `actions`, `options`, `messages`, `followed`, `votes`, `rolls`, `readable`; analytics `motion.motions`, `motion.procedures` | the same in `decision`, `options` as `decision.proposals`, analytics `decision.decisions` and `decision.procedures`; a new `decision.decided`, each entry by whom under which mandate |
| refs | `motions/<id>`, role `options` | `decisions/<id>`, role `proposals` |
| routes and shells | `/api/motion/…`, collection `motions`, `cella motion …`, the web shell's e2e (77 files naming a motion) | `/api/decision/…`, collection `decisions`, `cella decision …`, the e2e renamed |
| numbering | `m-2026-013`, a policy `m-2026-013/1`, core's `policy.policy.motion` | by the numbering fork below; `policy.policy.motion` becomes `decision` |
| grafts | `account-motion`, `document-motion`, `employment-membership-motion`, `meeting-motion`, `membership-motion`, `motion-returns` | named by their feats in alphabetical order: `account-decision`, `decision-document`, `decision-employment-membership`, `decision-meeting`, `decision-membership`, `decision-returns`; their schemas (`membership_motion` to `decision_membership`), their guards (`membership_motion.supports`, `.installs`), the founding, `decision-membership:scope:found`, and each `feat.toml` declaring them |
| other slices | membership, returns, document, account, meeting, project, task, invoice, expense, employment and the grafts among them naming a motion they cite; core's circle (install and retire carried by a motion, the layout's `motion.motions`) | each names a decision it cites |
| tools | `tools/guarded.mjs`, `owned.mjs`, `fixture/`, `seed/` listing motion's ops | the same lists, by decision's ops |
| fixtures and seeds | Lanterne's `motion.toml`, `graft.document-motion.toml`, `circle.toml`, `scope.toml`, `meeting.toml` and `document.toml` (`m-2026-011` and the rest), Telar's and Arbor's `scope.toml`, Arbor's `app.toml` | `decision.toml`, `graft.decision-document.toml` and the rest renamed, Lanterne's ids by the numbering fork, one of its decisions a holder's |
| contracts | `public.json`: the seven `motion:` ops and each graft's; `events.json`: `motion:proposed`, `voted`, `cast`, `closed`, `posted`, `adopted`, `erased`, and `motion-returns:approving` | expand: decision's ops and events recorded by `cella public` at version 1; migrate: every dependent graft moves to them; contract: motion's taken out of both by hand, as the proposal feat's were on 12 December ([V. Evolution](../../../../_corpus/doc/architecture/axioms.md#v-evolution)) |
| docs | the glossary's motion, decision, proposal, procedure and requirement; architecture (344 lines name motion), trust, conflicts, enforcement, users, disclosure, forms, signatures, operations; cella's AGENTS.md; this doc and each renamed graft's `index.md`; the notary's `index.md` by the notary fork below | each says decision, the glossary's decision the record and its proposal one of its options |
| members' guide | `deciding/motions.md` and 22 other pages naming motions | `deciding/decisions.md`, each page saying decision, written from what main holds once the rename lands |

A feat's rename breaks every import of it at once, and a graft named by a feat it no longer joins is refused, so its dependents cannot migrate one lane each as [V. Evolution](../../../../_corpus/doc/architecture/axioms.md#v-evolution) plans a contract change: decision's contracts are recorded as an expansion, every dependent migrates in the same change, and motion's are contracted by hand, as the proposal feat's removal did on 12 December, while no org is live and migrations are rewritten in place.

### Where the choice forks

**Is an individual decision its own kind, or a procedure of one?**

- **A. Its own kind on one record** (`kind`: `circle` or `holder`): proposals, actions, pins, messages and the page shared; a holder's decided by its own command, `decide`, with no roll or deadline, its actions judged by the holder's own power under the mandate it names, its consequences a field of its own. Costs a second path beside the close, a form choosing "decided by the circle" or "by me, under a mandate I hold", and a Record panel beside the Vote panel.
- **B. A procedure of one**: a built-in procedure whose roll is the holder alone, decided by their stance or ballot at the close. Reuses the roll, the close and the count, but gives one person a deadline and a roll that mean nothing, runs the actions under the circle's collective mandate, so `motion.mandated` must judge a holder's mandate for that one procedure, a branch hidden in a procedure row, and leaves the consequences nowhere.
- **C. No record for an individual decision**: a holder signs commands as today, and decision only shows them from the log, by whom under which mandate. Costs nothing past the log's reading, and drops the record of the proposals considered and the consequences, which is what "ADR style" asks.

Recommended: **A**. Who authorizes is what the notary judges, a mandate held by one or a collective mandate held by a circle, and A keeps that difference on the record where every guard reads it, rather than inside a procedure.

**How does the numbering carry over?**

- **A. `d-2026-013`, one sequence for both kinds**: every decision's id and every policy's (`d-2026-013/1`) renumbered in place, the same numbers, in the fixtures, the meeting minutes Lanterne's docs cite and the e2e. Costs one sweep in the rename's change, and nothing later, since no org is live and migrations are rewritten in place; 1 November's rename did the same the other way (`d-2026-011` to `m-2026-011`).
- **B. Keep `m-2026-013`**: no id moves, but the letter names a word the code no longer has, for good once orgs are live.
- **C. Two sequences, `d-` for a circle's and another letter for a holder's**: a reader tells the kind from the id, at the cost of two counters and a policy's id telling a kind no guard reads.

Recommended: **A**, while renumbering costs a sweep and nothing more.

**What does the notary call the write a member signs?**

- **A. "The signed entry"**, a name coined here: the notary's docs, its comments, `core/libs/db`'s and `core/libs/guards`' say it where they say decision today, and `verify_log`'s reason "an effect acts for another actor than its decision's" says "its signed entry's". About two dozen lines of SQL and Rust and their docs; no op, table or contract moves.
- **B. One word at two layers**: the notary's decision any signed entry, the feat's the record behind one; costs nothing, but a circle's decision and its close's signed entry are then two decisions by two actors on one page.

Recommended: **A**, since the meanings part exactly where a circle decides.

### Increments

Each a lane's day, in order, none planned before the operator approves this design and picks its forks:

1. **The notary's word**, by the notary fork: its "decision" renamed in its docs, comments and reasons, so the word is free.
2. **Decided, never rejected**, on motion as it stands: its states `open`, `decided` and `withdrawn`, its pills and the guide saying "decided to reject the proposal", its options called proposals in the shell, and a proposer's `withdraw`, recorded by `cella public`.
3. **The rename**, one sweep, docs first: the feat, its schema, ops, permissions, registers, queries, refs, routes and shells, the six grafts, the other slices, tools, fixtures and seeds, the numbering by its fork; decision's contracts recorded and motion's contracted by hand; the glossary, architecture, the design docs and AGENTS.md with it. The largest, as 1 November's was.
4. **The members' guide**, from what main holds: `deciding/decisions.md` and every page naming a motion.
5. **A holder's decision**, by the kind fork: its kind, mandate, context and consequences, `decide`, its guards (the mandate held on the day, no procedure asked) and fold, its conformance test, and an e2e scenario in which Lanterne's finance role decides alone under its mandate.
6. **Its form and page**: the New form's "decided by", the Record panel, its guide page.
7. **By whom under which mandate**: `decision.decided`, each entry with its actor, power and the mandates in force on its verdict date, with the decision it cites, drawn on an entry wherever the log is shown.
