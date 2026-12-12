+++
title = "motion-proposal"
updated = 2026-12-24
+++

Motions weighing proposals: which proposals a motion weighs, at which
revision, which one it adopts, and what came of each; and the adoption a
passing motion carries out. Declared by the `proposal` feat.

Nothing puts a motion to adopt a proposal or to choose among proposals
now: a motion carries its own options, counted by its procedure's ranked
method ([options](../../feats/motion/index.md#options)). This graft
registers neither of its kinds, `proposal` and `choice`, in
`motion.carries`, so the New form offers neither, Adopt a proposal nor
Choose among proposals, and no motion carries either; what this page
says of them is what its writes still fold, which the motion-proposal
graft and the proposal feat keep until they go from the tree whole.

A motion weighs none, one, or several competing proposals. With none or
one, it is a simple motion, decided as any motion is, by its
procedure's stances, For, Against or Abstain, or consent's: it adopts
at most one, by one action of the `proposal` kind naming a revision,
weighs no other, and its members stand for or against adopting that
one, so a motion's rules, its roll, its quorum, consent or a majority,
stay the motion feat's. As soon as it weighs several, it is a choice,
by one action of the `choice` kind, and its members choose among them
by the one voting method its circle configures, whether the circle
decides by consent or by a majority ([choices](#choices)): a proposal
is weighed beside another only on a choice, never on a simple motion.
A proposal a motion weighed and did not adopt is open again: its
authors revise it, and a later motion weighs it again at its new
revision.

## Choices

A choice is a motion carrying one action of the `choice` kind, `Choose
among proposals`, with no argument, and weighing two or more proposals,
each at its revision, by considerations
(`motion-proposal:proposal:consider`), until its first ballot fixes
what it weighs. Beside them, "keep things as they are" (`keep`) is
always one option, and it winning adopts nothing. The choice carries
one action adopting whichever proposal the count chooses: at the close,
the chosen one is adopted at the revision weighed, by the proposal
feat's `adopt`, as a `proposal` action's is. A motion carries a
`choice` or a `proposal` action, never both, and one at most. A choice
weighing fewer than two proposals takes no ballot (`motion_proposal.casts`
refuses one), so it gives no stance, closes failed and adopts nothing:
a single proposal is a simple motion, put to adopt it.

A choice names no method of its own: it is counted by its circle's
voting method, the one the choice policy in force there on the day it
is proposed configures, with that method's settings ([the
policy](#the-choice-policy)): the policy as it stood before that day,
one adopted before it, applying on it and not ended by it by an end
decided before it. So the method is fixed as the motion is proposed, as
its ballot is: a policy adopted, ended or replaced on the day a choice
is proposed changes the choices proposed from the next, and the one it
ends or replaces still counts that day's. A choice naming a
method is refused (`a choice is counted by its circle's voting method,
instant-runoff in ag on 2027-03-01: it names none of its own`).

The procedure still rules a choice:

- Its roll: those on the motion's roll cast ballots, each their own,
  where their seat counts on the day (`motion.on_roll`,
  `motion.own_stance`).
- Its quorum: a ballot cast is a stance given. The cast's reaction gives
  the member's stance, `motion:motion:vote`, an effect citing the cast:
  under a majority, For where the ballot puts some proposal strictly
  above keeping things as they are, Against where it puts none there;
  under consent, Consent where it puts some proposal there, and where it
  puts none, Abstain, or Object from a veto party. So the motion feat's
  turnout, its quorum, its share and its tally count a choice as they
  count any motion, and a stance on a choice is refused unless it is the
  stance of its member's latest ballot (`motion_proposal.stands`).
- Its ballot: a secret choice logs each ballot by its commitment, the
  vault keeping its marks under the member's key, as a secret stance
  does; a member reads their own ballot, and an open choice's ballots
  are read by whoever reads its circle.
- Its vetoes: a veto party's ballot that puts no proposal above keeping
  things as they are gives Against, or Object under consent, which
  vetoes the motion as their stance would.
- Its share: under a majority, a chosen proposal is adopted only where,
  head to head against keeping things as they are, it carries the
  procedure's share of the ballots that prefer one to the other, more
  than half where the procedure names no share, two in three for two
  thirds. Consent names no share: under consent, the proposal the count
  chose over keeping things as they are is adopted
  (`motion_proposal.carries`).

So a circle deciding by consent decides a motion weighing one proposal
by consent, its members consenting or objecting, and a choice among
several by its voting method, keeping things as they are still one of
the options, so it may choose none of them.

### Ballots

A ballot is an entry, `motion-proposal:ballot:cast`, its member's mark
for each option, by the option's name, a proposal's id or `keep`
(`{"p-7": 3, "p-8": 1}`); an option it leaves out is marked 0, or for a
ranking, ranked below every option it ranks. The member's latest ballot
received before the motion's cutoff counts, as their latest stance
does, from the motion's electorate (`motion.electorate`). The guard
refuses a ballot its method does not take, each reason saying what
would fix it: an option the motion does not weigh, a rank given twice,
a score or a grade out of its range, an approval of nothing, a
plurality marking other than one option, or quadratic votes costing
more than the member's voice credits.

Every method reads one preference per ballot and option, its mark,
higher preferred (a rank `r` of `n` options reads as `n + 1 - r`, an
unranked option as 0; `motion_proposal.preferences`), so a ballot
prefers `a` to `b` where `a`'s mark is higher. The count is SQL in this schema,
read by the close: `motion_proposal.totals` sums the marks for the
methods that sum them, plurality, approval, score and quadratic, and
each other method has a function of its own, `star`, `runoff`,
`schulze` and `judgment`, each returning the count's rounds, an
option's value in each (`motion_proposal.rounds`); the options with the
highest value in the last round are chosen, one alone, or tied
(`motion_proposal.outcome`).

### Ties

A guard reads no randomness, so a tie for the win adopts nothing: the
outcome names the tied proposals, and a later motion decides between
them. Keeping things as they are tied for the win adopts nothing too.

### The methods

The examples are Lanterne's choice `m-2026-030`, which weighs three of
its proposals for the year's surplus, a tool library (`p-7`), a
training fund (`p-8`) and a solidarity fund (`p-9`), by nine members'
ballots: four who like the tool library best, then the training fund,
three the solidarity fund, then the training fund, and two the training
fund, then the tool library, none of whom would keep things as they
are.

- `plurality`: the ballot marks one option, `{"p-8": 1}`; each option's
  value is the ballots marking it. Four mark `p-7`, three `p-9`, two
  `p-8`: `p-7` is chosen.
- `approval`: the ballot approves any options, marking each 1,
  `{"p-7": 1, "p-8": 1}`, at least one; each option's value is its
  approvals. The four approve `p-7` and `p-8`, the three `p-9` and
  `p-8`, the two `p-8`: `p-8` has nine, `p-7` four, `p-9` three, and
  `p-8` is chosen.
- `score`: the ballot scores each option from 0 to 5, `{"p-7": 5,
  "p-8": 3}`; each option's value is its total. The four score `p-7` 5
  and `p-8` 3, the three `p-9` 5 and `p-8` 3, the two `p-8` 5 and `p-7`
  2: `p-8` 31, `p-7` 24, `p-9` 15, and `p-8` is chosen.
- `star`, score then automatic runoff: the ballot scores as for
  `score`; the first round totals them, and the two highest go to a
  runoff, whose value for each is the ballots scoring it above the
  other. Where one leads and several tie for second, the second place
  goes to the one of them more ballots score above each other one, head
  to head; where none is, or more than two tie for first, the count ends
  tied among those it cannot part. On the scores above, `p-8`
  and `p-7` go to the runoff, where five ballots score `p-8` higher and
  four `p-7`: `p-8` is chosen.
- `instant-runoff`, ranked choice: the ballot ranks options from 1, no
  rank twice, `{"p-7": 1, "p-8": 2, "p-9": 3}`. Each round, each ballot
  counts for the option it ranks highest among those left; an option
  with more than half of the ballots counting wins, and otherwise every
  option with the fewest is eliminated, all of them where several tie
  for fewest, unless none would be left, when those left are tied. The
  first round counts `p-7` 4, `p-9` 3, `p-8` 2 and keep 0, which goes;
  the second the same, and `p-8` goes; the third `p-7` 6 and `p-9` 3:
  `p-7` is chosen.
- `schulze`, the Condorcet method: the ballot ranks as for
  instant-runoff. For each pair, the ballots preferring one to the
  other; a path's strength is its weakest link, a link where more
  prefer the one than the other, and the strongest path from each
  option to each other is found; an option is chosen where no other has
  a stronger path to it than it has back, its value the count of
  options with a stronger path to it, negated, so the chosen read 0.
  `p-8` beats `p-7` five to four and `p-9` six to three: `p-8` is
  chosen, where instant-runoff chose `p-7`.
- `majority-judgment`: the ballot grades each option, 0 Reject, 1 Poor,
  2 Fair, 3 Good, 4 Very good, 5 Excellent, `{"p-7": 5, "p-8": 3}`, an
  option left out graded Reject. Each option's value is its median
  grade, the lower of the two middle ones for an even count; where
  several share the highest, one of that grade is taken from each of
  them and their medians read again, round by round, until one is
  highest, or their grades run out and they are tied. The four grade
  `p-7` Excellent, `p-8` Good, `p-9` Reject, the three `p-7` Poor,
  `p-8` Good, `p-9` Excellent, the two `p-7` Fair, `p-8` Very good,
  `p-9` Poor: medians `p-7` Fair, `p-8` Good, `p-9` Poor, and `p-8` is
  chosen.
- `quadratic`: the ballot spends voice credits, giving each option
  whole votes, `{"p-7": 3, "p-8": 2}`, each option's votes costing their
  square, 13 credits here, never more than the circle's policy gives
  each member; each option's value is its votes. With sixteen credits
  each, the four give `p-7` 3 and `p-8` 2, the three `p-9` 4, the two
  `p-8` 4: `p-8` 16, `p-7` 12, `p-9` 12, and `p-8` is chosen.

### The choice policy

A circle configures one voting method for its choices, once, with that
method's settings: a rule its circle adopts by motion, marking
`choice_method` (the method by name, `{choice_method: instant-runoff}`)
and, where it is `quadratic`, `choice_credits`, the voice credits each
member spends (a whole number, saying which way is stricter,
`{choice_credits: 16 | less is stricter}`). As it is adopted, its
values are copied into this graft's own typed rows,
`motion_proposal.choices`, by `motion-proposal:choices:adopt`, an
effect citing the motion, never parsed from its wording. The rule
counting a choice is the one applying in its circle latest on the day
it is proposed, adopted before that day and not ended by it by an end
decided before it, by `motion:policy:end`, decided as its motion
closes, or by a rule replacing it, decided as that rule is adopted
(`motion_proposal.in_force`); where none is, a circle's choices are counted by plurality. A later
rule changes the method for the choices proposed from the day after it
is adopted, once it applies. Every reader reads a choice's method so,
the rule's row read as its owner, so a ballot is drawn by the method
its guards hold it to. The New motion form names the circle's method
beside `Choose among proposals`, its helper saying that several
proposals are decided by it.

## Reads

motion-proposal reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture.md#permission-propagation)): motion's `motion.docket`, `motion.actions`, `motion.followed`, `motion.votes` and `motion.rolls`, and proposal's `proposal.filed`, `proposal.revisions` and `proposal.latest`, each reading as its reader, as its own views do, so a reader sees a choice's options only where they read the motion and the proposals it weighs. Its functions that run as their owner, `in_force` and `count`, read them past every row-level policy, as they read the tables before. Its guards read them too, run as `cella_guards`, whom the feats' row-level policies let read the whole, so a guard judging past what its reader reads needs no feat's guard query.

## Schema

`motion_proposal` (`server/drivers/pg/`):

- `motion_proposal.consideration`: a proposal a choice weighs among the
  others, the motion and the proposal by their ids, the revision
  it weighs and the day. It is a link table ([link
  tables](../../../../_corpus/doc/architecture.md#link-tables)): its rows
  link a motion to a proposal and are no records of their own, so it
  keeps no circle of its own and declares its ends, `motion =
  motion.motion.id, proposal = proposal.proposal.id`, and takes core's
  policy `ends`, a consideration reading where its motion and its
  proposal both read. Its write names the motion's circle, the one its
  power is asked over.
- `motion_proposal.considerations()`: the proposals each choice weighs,
  with its motion's circle, to whoever reads the motion and to no one
  else; it runs as its owner, so a reader of a choice is told every
  proposal it weighs, even one of a circle they do not read.
- `motion_proposal.considered`: every proposal a motion weighs, in the
  motion's circle, a view: the one its `proposal` action adopts
  (`adopts`), read from the motion feat's action, never copied, and
  those its considerations add, through `considerations()`.
- `motion_proposal.weighing`: those an open motion weighs, so the
  proposal is under consideration.
- `motion_proposal.ballot`: a member's ballot on a choice, by its
  receipt: the motion, the member, their marks and the day, in the
  motion's circle. Its marks are personal data of class `books` on a
  secret choice, as a stance is. Who reads a ballot is its row-level
  policy's, as the motion feat's stances are: an open choice's, whoever
  reads its circle; a secret choice's, its member alone; a write's
  transaction and the guards role, every one.
- `motion_proposal.method`: the voting methods a choice may take, a
  registry, each with the mark its ballot gives an option.
- `motion_proposal.choice` and `motion_proposal.option`: each choice,
  read from the motion feat's action, with its method, its circle's on
  the day it is proposed (`motion_proposal.method_on`), and its options,
  the proposals it weighs and `keep`, views.
- `motion_proposal.preferences(motion)`: each counting ballot's
  preference for each option, the member's latest before the cutoff
  from the electorate (`motion_proposal.ballots`).
- `motion_proposal.choices`: a choice policy's values, copied as it is
  adopted: the rule by its id, its circle, the day it applies from, its
  method and, for quadratic, its voice credits.

The app role and the guards role may select them; the app role inserts
considerations, ballots and choices. A choice's count is read through
`motion_proposal.count(motion)`, which runs as its owner and is sealed
on a secret choice until its close, as `motion.tally` is; and the rule
counting a circle's choices on a day through `motion_proposal.in_force`,
which runs as its owner too, so every reader of a choice reads the
method its guards count it by. Each other reads as its reader, so a reader who may not read a
proposal of another circle sees the motion weigh it by its id alone.

It registers with the motion feat (`server/drivers/pg/001-motion-proposal.sql`): the
`proposal` kind a motion carries, `Adopt a proposal`, its argument a
revision the New form picks from those this graft adds to the motions'
`about` (`proposals`); `proposal:proposal:adopt` in `motion.cites`, with
`adopt-proposal`, a collective mandate of the motion's circle, to which
the motion feat attaches `motion.carried` and `motion.mandated`; its
guard on what a motion asks by `motion.register_ask_guard`, so a motion
put by any write is judged the same; and that the close may be followed
by the adoption (`cella.lets_follow`). The `choice` kind, `Choose among
proposals`, which takes no argument, the New form naming the chosen
circle's method from what this graft adds to its `about` (`methods`),
carried out by the same adoption; the cast,
whose power is the stance's, `vote`, in `motion.stance_power`, followed
by its stance; and the choice policy's copy, in `motion.cites` with
`adopt-policy`, followed by the adoption of a policy.

## Commands

| Action | Label | Power | Why |
|---|---|---|---|
| `motion-proposal:proposal:consider` | confluent | `propose` | a fact: a motion weighs a proposal once, until its first stance fixes what it weighs |
| `motion-proposal:ballot:cast` | confluent | `vote` | signed by its member; their latest ballot counts, as a stance does |
| `motion-proposal:choices:adopt` | ordered | `adopt-policy` | the cited motion carries the rule it copies |

Weighing a proposal on a motion needs `propose`, the participant's, in
the motion's circle, and a seat there that counts on the day: whoever
may put a motion of a circle may have it weigh a proposal. Weighing
binds the proposal too, so it also needs `discuss`, the power the
proposal feat names over its proposals, over the proposal's circle:
`001-motion-proposal.sql` registers that end, the payload's `proposal`
read by `motion_proposal.bound(proposal)`, its owning circle through
proposal's `proposal.filed`, with `circle_person.register_binding`, and
core's guard on the power judges the motion's circle first, then the
proposal's, refusing an actor who lacks `discuss` there, naming its
circle and what would fix it. The motion is an end too, its record's
own: the payload's `motion` read by `motion_proposal.owning(id)`, its
circle through motion's `motion.docket`, by `propose`, so the motion's
circle is judged as the motion holds it ([permission
propagation](../../../../_corpus/doc/architecture.md#permission-propagation)).
A ballot
needs `vote`, which the motion's procedure gives the seats on its roll,
as a stance does.

`motion-proposal:proposal:consider` judges its power over the motion's
own circle, read by `motion_proposal.owning_motion(jsonb)`, the one
`motion_proposal.owning(id)` reads, never over a circle its payload
names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture.md#permission-propagation)).

Its forms declare their fields beside their readers, and a command's
flags, and its body in the description, are those fields
([rest](../../../../_corpus/doc/architecture.md#rest)): a consideration's `revision`, `p-3@2`, required; a
ballot's `choose`, the one option chosen, `approve`, those approved,
and `option` beside `mark`, each option by name with its mark, each of
the three a list. So `cella motion-proposal cast --help` lists them,
and a flag or a field none declares is refused before anything is
signed.

## Public

The ops motion's guards judge through its helpers, marked public in the
graft's slice's `public`, each request fingerprinted in
`apps/org/public.json` so it only expands (`cella check public`):
`motion-proposal:ballot:cast` and `motion-proposal:choices:adopt`.

## Guards

- `motion_proposal.asks`, on `motion:motion:propose` and every action
  that puts a motion: a motion adopts at most one proposal (`m-2026-031
  adopts 2 proposals, and a motion adopts at most one: adopt one, or
  weigh them all as a choice among them`), named by a revision, `p-3@2`, of a
  proposal published, neither adopted nor withdrawn, at its latest
  revision (`p-8@1 is not p-8's latest revision: weigh p-8@2`), weighed
  by no other open motion (`weigh_flaw`). A motion carries a `choice`
  or a `proposal` action, not both, and one choice at most, which names
  no method, since its circle's counts it, whatever its procedure
  (`motion_proposal.chooses`).
- `motion_proposal.considers`, on `consider`: the motion is open and no
  stance is given, since what a motion weighs is fixed once its members
  vote, as its actions are; the actor is seated in its circle; the
  motion is a choice, since a simple motion weighs the one it adopts
  alone (`m-2026-031 adopts one proposal and weighs no other: weigh
  several proposals as a choice among them`); it does
  not weigh the proposal already; and the proposal passes `weigh_flaw`.
- `motion_proposal.casts`, on `cast`: the motion is open and a choice
  weighing two or more proposals; the member is on its roll, the actor,
  with a seat that counts (`motion.on_roll`, `motion.own_stance`); a
  secret choice's ballot is logged by its commitment, an open one's as
  cast; and its marks are ones its method takes (`ballot_flaw`).
- `motion_proposal.stands`, on `motion:motion:vote`: a stance on a choice
  is the stance of its member's latest ballot; one erasure redacted is
  none cast, and the stance is refused until they cast again.
- `motion_proposal.adopts`, on `proposal:proposal:adopt`: the cited
  motion adopts this proposal at this revision; for a choice, the count
  chose it, alone, and, under a majority, it carries the procedure's
  share head to head against keeping things as they are.
- `motion_proposal.copies`, on `choices:adopt`: the choices copy the
  rule the write names, as it marks them, one method a choice takes,
  `quadratic` only with voice credits (`motion_proposal.choices_flaw`).
- `motion_proposal.withdraws`, on `proposal:proposal:withdraw`: no open
  motion weighs the proposal, since its members are deciding on it; it
  may be withdrawn once that motion closes.

Each guard's conditions are motion-proposal's rules, declared once as
data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)): the
motion is there and open, a choice where a ballot is cast on it; the
consideration, ballot or copied choices are as the payload names them;
a ballot is its own member's, logged by its commitment on a secret
choice and as cast on an open one; and an adoption is of what the
motion's count chose, or, for a simple motion, of the revision it
adopts, a choice being a simple motion's rule's other way to hold, so
`adopts` has no `WHEN` that lets the write stand. Those over several
records or authority are `sqlOnly`: the stances given, the seat, the
motion's actions, its considerations, `weigh_flaw`, the options a choice
weighs, the roll, a ballot's marks compared as `jsonb` and
`ballot_flaw`. `asks`, `chooses`, `withdraws`, `stands` and `spends` are
`sqlOnly` whole, each over several records, the first two on every
command that puts a motion. The driver, `server/drivers/pg/rules.ts`, lists
each guard the graft registers, its four with the columns their rules
read, and `_tests/conformance.test.ts` (`cella test conformance
motion-proposal`) holds each guard's `WHEN`s equal to its rules
compiled, and refusing and allowing as `decide` does over generated
states.

## Reaction

On `motion:motion:close`, in the close's transaction: where the motion
passed, the proposal its `proposal` action names is adopted at the
revision it names by the proposal feat's `adopt`, an effect citing the
close and the motion, its actor whoever closed it, judged by its guards
(`server/handlers/consider.ts`). Where a passing choice closes, the proposal
its count chose is adopted the same way, where it carries against
keeping things as they are; a tie, or keeping things as they are
chosen, makes no write. A motion that did not pass makes no write: the
proposals it weighed stay open, not adopted.

On `motion-proposal:ballot:cast`, in the cast's transaction: the
member's stance, For or Against, as the ballot gives it, by the motion
feat's `vote`, called with one item (`server/handlers/ballot.ts`). On `motion:policy:adopt`: a rule
marking a `choice_…` value is copied into the choices
(`server/handlers/choices.ts`).

## Folds

A consideration folds by `server/drivers/pg/001-motion-proposal.sql`, inserting the
row its entry names on its day; a ballot by `server/drivers/pg/002-ballot.sql`, its
marks as the entry gives them, from the vault on a secret choice; the
choices by `server/drivers/pg/004-choices.sql`. What a motion adopts is its action,
which the motion feat's fold writes, and the adoption is the proposal
feat's write, which its own fold applies.

## Code

Motion-proposal is laid out ([laid out](../../../../_corpus/doc/architecture.md#laid-out)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | a ballot, a consideration, its labels and its rules |
| `server/ports/` | interfaces | `Weighing`, what its writes and reactions need of storage |
| `server/handlers/` | handlers | `cast`, `choose` and `consider`, and the reactions `stanced`, `adopted` and `carried`, each handed the port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Weighing` port (`weighing.ts`); its reads of choices and considerations; and its rules compiled to its guards' SQL |
| `server/api/` | api | its slice, its writes and reactions bound to the pg driver (`writes.ts`); `./api` |
| `client/hooks/` | hooks | the ballot's state, `BallotState` and `useBallot` |
| `client/components/` | components | `Ballot`, `Compare`, `Motions` and `Weighed` |
| `client/api/views/` | app | its extension of the motions and proposals collections, which the shell mounts; `./app` |

Its handlers reach the database only through the `Weighing` port, opened on the reader's connection for what a write loads, an end not there or one its actor cannot read refused there in the words a missing one's refusal gives ([handlers](../../../../_corpus/doc/architecture.md#handlers)), and on the write's transaction for the rest or, for a reaction's read deciding
what to write, on the connection it is handed
([ports and drivers](../../../../_corpus/doc/architecture.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

- On a motion's overview, after its proposal, Proposals considered: the
  proposals it weighs, the one it adopts first, each at its revision,
  whether it is put to adopt or to choose among, and its outcome, weighing,
  adopted or not adopted. While a choice is open, no stance given,
  and the reader seated in its circle, a field picks one more proposal
  to weigh, posted by Weigh proposal in the footer.
- On a motion's Proposals tab, which the motion feat names and this graft
  fills, each proposal it weighs in full at its revision, one after
  another, the one it adopts first, saying where its authors have revised
  it since.
- On the New motion form, `Adopt a proposal`, with the open proposals'
  latest revisions that no open motion weighs; and `Choose among
  proposals`, naming the chosen circle's voting method, read only, its
  helper an icon whose tooltip says that several proposals are decided
  by the circle's method, the proposals weighed then on the motion's
  page.
- On a choice's Vote panel, its method's ballot, from the kit's
  components alone: a ranking, dragged in order; an approval of each
  option; a score or a grade per option; or votes per option with the
  credits they spend and what is left; cast by Cast ballot. The count is
  sealed on a secret choice until its close; once counted, its rounds,
  or for Schulze its pairwise table, and the outcome: the proposal
  chosen and adopted, chosen and not carried, keeping things as they
  are, or the proposals tied.
- On the proposals, each one's stage, `considering` while an open motion
  weighs it, and the motion weighing it, and their board by stage; on a
  proposal's overview, Motions, every motion that weighed it with the
  revision, how it was put and its outcome, so a proposal not adopted
  months ago shows what came of it; and its property Under consideration
  while one does.

## Lanterne

No motion of Lanterne's weighs a proposal, and it adopts no choice
policy (`fixtures/lanterne/graft.motion-proposal.toml` holds nothing):
its pay scale, its four-day week and its surplus vote are motions of
options, `m-2026-001` to `m-2026-003` and `m-2026-030`, the surplus
counted by Ranked Pairs ([Lanterne](../../fixtures/lanterne/index.md)).
