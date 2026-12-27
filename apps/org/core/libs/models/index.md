+++
title = "Models"
updated = 2026-12-14
+++

What every slice's models build on (`@cella/org-models`), shared by
the server and the browser, with no I/O. Today, the rule builder
([rules, enforced
twice](../../../../../_corpus/doc/architecture/record-changes.md#rules-enforced-twice)):
`rule({ on, when, refuse })` builds a rule over a state, its `when`
an arrow run once, at build, on a proxy of the state, to capture an
expression tree that follows CEL's operators. A term compares (`eq`,
`ne`, `lt`, `le`, `gt`, `ge`), tests a list of values (`in`) or
presence (`exists`, CEL's `has()`) and measures a string (`size`); a
list the state declares gives `count` and `sum`; conditions join by
`and`, `or` and `not`. `truth` reads a condition over a state in
SQL's three-valued logic, `eq` and `ne` CEL's, missing equal to
missing, and `decide` names the first rule on a command that refuses:
one whose condition is false, never unknown. A rule marked `sqlOnly`, with
why, has no `when`: its condition is its guard's SQL alone, and `decide`
passes over it; one marked `tsOnly`, with why, has no SQL
([guards from
rules](../../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)).
A why that is empty is refused. A number a rule reads is
whole, as cents are, so TypeScript and SQL compare and sum it alike;
any other is refused. Core's db library compiles
the same tree to SQL ([db](../db/index.md)).

`ts/_tests/rule.test.ts`: a rule's arrow runs once, to a tree; the
three-valued reading; `size`, `count` and `sum`; and `decide`'s
first refusal; a number not whole refused. Core db's
`_tests/conformance.test.ts` builds rules marked `sqlOnly` and
`tsOnly`.

`Levels<Country, T>` is the shape of a feat's jurisdiction data for one
country, its `models/jurisdictions/<code>.ts` ([jurisdictions in the
feats](../../../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)):
the country's key whole, in the feat's shape `T`, and each state,
province or locality below it `Partly<T>`, what it changes of the level
above, which the registry merges, the most specific winning.

`Versions<Event>` is the shape of a slice's `versions`, one number for
each `type` its `Event` takes, so the compiler refuses an event left
out; `Upcasters<Event>` that of its `upcasters`, for each `type` the
steps from v1 up, each a pure function from one version's event to the
next's. `upcast(versions, upcasters, event, from)` runs an event
written at version `from` through each step to the latest, refusing a
version past the latest and a chain with a step missing ([domain events
over time](../../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).

`replays(chain, log)` replays a slice's fixture log through its chain,
as its conformance test does: each event of `log`, a `Written<Event>`,
the version it was written at with the event in that version's shape,
run by `upcast` to the latest and all folded by the chain's `fold`,
which calls the slice's evolve; it refuses a log leaving out an event
at some version from 1 to its latest, an event its slice declares no
version of, a broken chain and events that, upcast, no longer fold.

`ts/_tests/upcast.test.ts`: an event run step by step to the latest,
one at the latest unchanged, and a step missing and a version past the
latest refused; a fixture log holding each event at every version
replayed, and one leaving one out, one holding an undeclared event, one
through a broken chain and one that no longer folds refused.
