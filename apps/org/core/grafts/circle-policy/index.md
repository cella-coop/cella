+++
title = "circle-policy"
updated = 2027-01-02
+++

Core's graft joining the circles to the policy register, two of org's
core feats that know nothing of each other
([core grafts](../../../../../_corpus/doc/architecture/feats.md#core-grafts)).
A mandate, open books' disclosure values, the publication and
the org's particulars are each a policy's: a sentence a circle adopted by motion, its values
marked in it. The circles keep them in their own tables by the policy's
id ([circle](../../feats/circle/index.md#mandates)), and the register keeps
the policy ([policy](../../feats/policy/index.md)); this graft reads the one
and writes the other, through the circles' writes. It is also how the
circles read the law: the legal mandates of the org's form, which no
motion adopts, the register keeps as `policy.legal`, and this graft
hands them to the circles by the one function they read them by
([legal mandates](../../feats/circle/index.md#legal-mandates)).

## Schema

`circle_policy` (`server/drivers/pg/`) holds no table, only what reads both:

- `001-circle-policy.sql`: a policy's values as the register types them,
  a mandate's cap with the currency it is written in
  (`circle_policy.mandated`, `circle_policy.disclosure_of`,
  `circle_policy.publication_of`, `circle_policy.particulars_of`,
  `circle_policy.marks_of`), what is wrong
  with them for their kind (`circle_policy.mandate_flaw`,
  `circle_policy.disclosure_flaw`), the
  mandate a mandate policy is issued under (`circle_policy.parent_of`, by
  the circles' `circle.parent_for`), the copies of a policy as it is
  adopted and ends, and the guards over them.
- `002-register.sql`: the register's tables under the circles'
  row-level policies, which the register, knowing no circle, cannot put
  them under: a member of the scope, a write's transaction and anyone
  signed in while the org publishes its register read every policy,
  its wordings and its values ([who reads the
  structure](../../feats/circle/index.md#who-reads-the-structure)), and the
  forms, their defaults and their legal mandates are registries every
  reader reads. And `circle_policy.law(day)`, the legal mandates of the
  org's form in force on a day (`policy.law`), each grantee as the
  circles name it, `person`, the members of every circle (`members:*`)
  or of the root circle (`members:` and its id), and each ended by the
  `from` of the row superseding it, registered with the circles by
  `circle.register_law`, which `circle.legal` calls. And
  `circle_policy.says(id)`, a policy's legal wording as it reads, to
  whoever reads the register, by the register's own `policy.says`, which
  no role calls but through it.
- `003-folds.sql`: how a policy's adoption and end apply to the circles.

It writes no table: a mandate is issued by `circle.issue`, open books' values set by `circle.disclose`, a
publication made by `circle.publish`, the particulars set by
`circle.particularise`, human-only commands made by `circle.reserve`, and what a policy granted revoked
by `circle.withdraw`, each the circles' own write
([writes stay home](../../../../../_corpus/doc/architecture/graft-placement.md#writes-stay-home)).

## Copies

`circle_policy.mandate_from(policy)`, in the write that adopts a
policy: first what the policy it replaces granted is revoked the day it
applies, whatever it is, its mandate with every mandate issued under it
(`circle.withdraw`); then a disclosure rule's values are copied into
open books (`circle_policy.disclosure_from`) and a publication's parts
into the publication (`circle_policy.publication_from`) and the
particulars' into `circle.particulars` (`circle_policy.particulars_from`)
and a setting rule's into the circle's value (`circle_policy.setting_from`),
each refused
where its values are unsound or its days meet another's it does not
replace (`circle.overlap_flaw`); and a mandate policy's values are
issued as its mandate, by the circle that adopted it, under the mandate
it holds for the power, and a batch mandate's key, source and slices
(`circle_policy.batch_of`) as its batch (`circle.batch_terms`),
by `circle_policy.grant_from`. Values
that grant nothing are refused, saying what is wrong (SQLSTATE
`09000`). It returns the mandate, or none for a policy of
another kind, and every mandate it revoked.

`circle_policy.mandate_ended(policy)`, in the write that ends a
policy: what it granted is revoked the day it ends (`circle.withdraw`),
and returns the same.

## Founding

The founding's first policies, which the register's own part of the
founding adopts ([policy](../../feats/policy/index.md#founding)), are
the root circle's, and this graft joins them to it as it joins any
policy adopted: the register's row-level policies here let read them
whoever reads the root's structure, and what each grants, a mandate
or a copy, is made by `granting`, which the founding calls for
each policy in its motion's order, as the motion feat's adoption
calls it, so the root holds the form's mandates from the founding day.
The procedure the root decides by is one of them, a procedure policy
the register keeps by its kind and the motion feat makes its procedure
from; the graft grants nothing for it, as for any procedure, and the
founding's guard, membership-motion's `founds`, reads it in force in
the root by `policy.in_force`.

## Human-only commands

A rule of the assembly's marking `{human_only: …}` names the commands
only a person makes, each by its op's id, apart by commas
([human-only
commands](../../../../../_corpus/doc/architecture/agents.md#human-only-commands)):

```text
Only a person, never an agent, votes: {human_only: motion:motion:vote}
```

- `circle_policy.human_only_flaw(marked, issuer)`: what is wrong with
  one, or null: it is the assembly's, the org's own, marks one or more
  commands, each `<slice>:<entity>:<verb>`, and nothing else. A command
  of a feat not installed is no flaw; the rule holds it once it is. The
  motion feat asks it as the motion is proposed, the same SQL.
- `circle_policy.human_only_from(policy)`, run by `mandate_from` in the
  write that adopts it: refuses an unsound one (SQLSTATE `09000`) and
  copies each command into `circle.human_only` on the rule's days
  (`circle.reserve`), in the order of their ids; `circle.withdraw`
  revokes them as it ends or is replaced. `circle_policy.grants` and
  `circle_policy.revokes` judge both again as the notary settles them
  ([guards](#guards)), reading what the rule marks by
  `circle_policy.human_only_of(policy)`, each command on its days. Its rows have no ids in the
  entry, so a fold takes them from their sequence.

The refusal of an agent is circle-person's
([circle-person](../circle-person/index.md#human-only-commands)).

## Handlers

- `granting(tx, policy)` and `revoking(tx, policy)`, the state of a
  write the motion feat extends, each returning the mandate, or none,
  and every mandate it revoked, the one ended or replaced first, which
  the motion feat submits.

Each loads, decides, evolves and appends, as expense's grafts' handlers
do ([handlers](../../../../../_corpus/doc/architecture/code.md#handlers)), in
`server/handlers/mandate.ts`. `granting` loads the policy's terms as the
register holds them, its kind, circle, marks, days and the policy it
replaces, and what that policy and this one granted, as evolve holds
it; makes what its terms grant (`copies`) through the circles' writes,
which give the mandate its id, in `circle_policy.mandate_from`'s order:
the replaced policy withdrawn the day this one applies
(`circle.withdraw`), then each copy, open books' values
(`circle_policy.disclosure_from`), the publication
(`circle_policy.publication_from`), the particulars
(`circle_policy.particulars_from`) and a setting
(`circle_policy.setting_from`), then the mandate
(`circle_policy.grant_from`); and reads the adoption, with the mandate
and the revocations those writes return, as its domain event,
`granted`, evolving what it loaded by it, which refuses in the write a
policy granted already or a mandate its terms do not make. The graft
holds no table, so the circles' writes are its append, as the
transaction feat's `record` is expense-transaction's first step.
`revoking` loads the policy's end day and what it granted, withdraws it
(`circle.withdraw`), and reads the end as its domain event, `revoked`,
evolving by it, which refuses a mandate other than the one the policy
granted. Unsound values are refused by the circles' SQL as it copies
them (SQLSTATE `09000`), and the guards judge the write again as the
notary settles it, the authority.

Its package, `@cella/org-graft-circle-policy`, sits at its own folder, beside this doc, and is laid out as
every feat's is ([laid
out](../../../../../_corpus/doc/architecture/package.md#laid-out)): its
handlers reach the database only through its `Mandates` port,
`server/ports/`, whose pg driver, `server/drivers/pg/mandate.ts`, loads
a policy's terms and what it granted, appends by the functions above
and reads a mandate's policy for its page; its `./api` exports
`granting` and `revoking` bound to that driver, so the motion feat
calls them by name and never sees the port, and `against`, its replay
equality (`server/drivers/pg/replay.ts`).

## Guards

The motion feat attaches each to its own actions:

- `circle_policy.grants`, on `motion:policy:adopt`: a mandate policy
  the write adopted has its mandate, to the grantee, for the power,
  capped, scoped and on the days its values and its policy say, issued
  by the circle that adopted it under the mandate it holds, and a batch
  mandate its batch, by the key, source and slices it marks; no policy of another kind has one; a disclosure rule
  has its values in `circle.disclosure`, a publication its parts in
  `circle.publication`, the particulars their values in
  `circle.particulars` and a human-only rule exactly the commands it
  marks in `circle.human_only`, on its days
  (`circle_policy.human_only_of`), so the copies an agent is refused by
  are the authority's and not only the handler's; and what the policy
  it replaces granted is revoked the day it applies, its human-only
  commands among it, with every mandate issued under it
  (`circle.outlives`, the first still standing, as a reason).
- `circle_policy.revokes`, on `motion:policy:end`: the mandate, the
  disclosure values, the publication, the particulars or the
  human-only commands of a policy the write ended are revoked by the day
  it ends, and with the mandate every
  mandate issued under it.
- `circle_policy.sovereign`, on both: a write that ends, or adopts a
  policy replacing, one that grants the assembly a collective
  `adopt-policy` mandate with no `until` (`circle.sovereign_by`) leaves
  it still keeping one (`circle.sovereignty`).

The motion feat judges a grant's values before its policy exists, as
its form asks, by the same SQL: `circle_policy.mandate_flaw`,
`circle_policy.disclosure_flaw` and the
circles' `circle.publication_flaw` and `circle.particulars_flaw`
([motion](../../../feats/motion/index.md)). A mandate's grantee is one
mark: a role it has, `{role: finance}`; a circle it has, `{circle: ag}`;
a role every circle has with a circle, `{role: lead}` and `{circle:
web}`, that role as held there; or the members of a circle it has,
`{members: web}`, or of every circle, `{members: every}`, which names no
role and no circle beside it, a circle there is not refused by name;
never a person, nor `person`, the grantee no circle holds, marked as a
role or a circle (`{role: person}`), whose mandates are the law's alone,
nor a right (`{right: …}`) or the law as its issuer (`{issuer: …}`),
each refused saying what the law gives is its legal form's legal
mandate, which no motion grants or adopts
([person](../../feats/circle/index.md#person), [the members of a
circle](../../feats/circle/index.md#the-members-of-a-circle)).
`circle_policy.mandated` reads it as the grantee's id, `members:web` or
`members:*` for the members, and the TypeScript mirror in
`shared/models/evolve.ts` the same. A mandate's scope is a circle it has, `own`, the
circle its holder holds the role in or is a member of, `held`, the record their tenure
is held for, or `holder`, its holder's own
([mandates](../../feats/circle/index.md#mandates)); any other
is refused, naming the four, and `holder` on a circle as a whole too,
since a collective mandate has no holder of its own, and `holder` over a
power an op needs that registers neither whose record it concerns nor
its record as its actor's own (`circle.own`), naming that op, since the
mandate would reach none of its records ([whose a record
is](../../feats/circle/index.md#whose-a-record-is)).

## Folds

`motion:policy:adopt` and `motion:policy:end`
(`circle_policy.fold_granting`, `circle_policy.fold_revoking`), after
the motion feat's own folds, run `circle_policy.mandate_from` or
`circle_policy.mandate_ended` on the register as it then stands, the
mandate's id pinned to the entry's (`circle.pin_mandate`), and refuse a
mandate or a revocation other than the entry's. `granting` answers the
disclosure and the first human-only command a rule makes by their ids
too, which the founding's granting
part carries for each first policy
([founding](../../../grafts/membership-motion/index.md#folds)): where
an entry says one, the fold pins its id to the entry's
(`circle.pin_disclosure`, `circle.pin_human_only`)
and refuses one other than it, so a founding after one refused, whose
grant moved their sequences, folds row for row. A publication's and
the particulars' ids are in no entry, so they come from their
sequences. Each event the folds make is registered at its
version on the motion feat's op whose fold is the graft's
(`cella.lets_version`): `granted` on `motion:policy:adopt`, `revoked`
on `motion:policy:end`.

## Evolve

Circle-policy's evolve, `shared/models/evolve.ts`, makes what an
adoption grants and an end revokes from its own domain events alone
([one command](../../../../../_corpus/doc/architecture/record-changes.md#one-command)):
`granted`, read from a `motion:policy:adopt` entry by the graft's own
keys, `policy`, `applies`, `mandate` and `revoked`, and `revoked`, from
a `motion:policy:end` entry's `policy`, `ends`, `mandate` and
`revoked`. A policy's terms, its kind, circle, marks, end and the
policy it replaces, are the register's, which an adoption reads from
the action of the motion that passed it; the replay is handed them by
the shell, as circle's is handed an admission, since the graft names no
motion. Granted, a mandate policy makes its mandate under the entry's
id, issued by the circle that adopted it, to the grantee its marks
name, for their power, per, procedure and scope, on the policy's days;
a rule each copy its marks make, open books'
values, the publication, the particulars or a setting; and what the
policy it replaces granted is revoked the day it applies, its copies by
their policy and its mandates by the ids the entry lists. Revoked, what
the policy granted is revoked the day it ends, the same way. Evolve
leaves out a mandate's cap and currency, which the register types, its
parent, which the circles' standing mandates give, and a copy's values,
which the register types too; and a circle's copies of the default
bundle, which circle's evolve leaves out as well.

## Tests

`_tests/mandate.test.ts` and `_tests/particulars.test.ts` (`cella test
slice circle-policy`): a mandate's, a publication's and the
particulars' values held sound, copied as their policy is adopted and
revoked as it ends, and the guards over them. `_tests/evolve.test.ts`:
a fixture log of adoptions and ends folded by the SQL folds and
replayed by evolve gives the same mandates and copies, row for row,
from those the founding carried; evolve refuses a policy granted twice.
`_tests/conformance.test.ts` (`cella test conformance circle-policy`)
holds its guards' words to its rules' by core db's `unsaid`, over none:
circle-policy registers no guard and declares no rule, since
`circle_policy.grants`, `revokes` and `sovereign` are the motion feat's
to attach, which its pg driver lists `sqlOnly`
([conformance](../../../../../_corpus/doc/architecture/record-changes.md#conformance));
and it replays a fixture log holding `granted` and `revoked` at every
version through its upcaster chain into its evolve. Replay equality holds circle-policy's mandates and copies equal
to their folds in every e2e scenario folded ([replay
equality](../../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Calls

Circle-policy declares no command: its grant and revocation are handlers
a motion's writes run in their transaction. Its read of a mandate's
policy, `worded`, takes the mandates it reads and answers one wording
for each, in their order, null for one the reader cannot read, their
sentences read once for the call. It is held by `tools/calls.mjs`
([plural
calls](../../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Shell

A mandate's page reads as its policy's sentence (`sentences` in
`@cella/org-policy/api`), its subtitle, and names the motion that adopted
it, Adopted by, linking to the motion's page: the graft extends the
circles' `mandates` collection with both, since the circles' own page
knows no policy.
