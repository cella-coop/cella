+++
title = "membership-timesheet"
updated = 2027-01-01
+++

A member's time, as the members see it: none is a suspended or former
member's. The timesheet feat holds the member's address on each entry,
as a motion holds a voter's. Whose time an entry is otherwise, a
worker's within their employment, is `employment-timesheet`'s; a
person's months on their page are timesheet's, drawn on their Work tab
by the `timesheet-employment` plugin: member or not, a worker logs time
by the mandate the org grants their working circle's members, and one page shows it once. This graft says
whose time a power covers ([circles](#circles)). Declared by `timesheet`.

## Schema

`membership_timesheet` (`server/drivers/pg/`): `membership_timesheet.whose`, a guard on
`timesheet:entry:log`: the entry is no member's who is suspended or has
left. A worker who is no member, as Inès before her admission, is not
this graft's to judge, and logs by the same write. The graft holds no table,
no view and no write of its own.

`whose` reads the member through membership's published query, and the
member is the one the log names, so the graft declares
`timesheet:entry:log`'s `member` a member
(`circle_person.register_unbound`), a member being no end ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)):
core's guard on the power judges `log-time` over the entry's circle
alone.

Its guard's condition is membership-timesheet's rule, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)):
the member's status is neither suspended nor exited. The guard says its
rule's words, its reason and its fix with the status it read, never the
member, so a refusal reads the same in the preview and from the notary.
The driver, `server/drivers/pg/rules.ts`, lists the guard with the
column its rule reads, and `_tests/conformance.test.ts` (`cella test
conformance membership-timesheet`) holds its `WHEN` equal to the rule
compiled and its `THEN` to its words, and refusing and allowing as
`decide` does over generated states, by the same rule and in the same
words ([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Invariants

- an entry is no suspended or former member's.

## Circles

Whose time a power covers is the month's owning circle, the circle its
time is worked for: a member's month is one per circle, holding only
that circle's entries
([timesheet](../../feats/timesheet/index.md#schema)), and the
core's one guard on every power reads it, as it reads every record's
([who may act](../../core/grafts/circle-person/index.md#who-may-act)): a
lead approves the months of their own circle by a mandate on `own`, is
refused a month of another circle the same member worked for, and no
slice checks a worker's seats again.

In the shell, the graft adds to the acting member's inbox each month
submitted and not yet approved, of someone else, that they may approve
today by the same test as the guard: holding `approve-time` by a
mandate covering the month's circle (`circle_person.may`), a row for each
circle's month, naming the month in words, the circle and the person by name; linking to the person's page, which
approves it. In Lanterne, Yusuf, Web's lead,
approves Thomas's month, and Inès's, Web's; Hugo, Brand's, is refused
them; Camille, the manager, seated in the assembly by a mandate on the
whole org, approves anyone's, and so does Julien, seated there as
treasurer, for the pay run, who approved Inès's September. Its tests
are the membership feat's of `may`, and the `governance` and `people`
scenarios.

## Tests

`_tests/whose.test.ts` (`cella test slice membership-timesheet`): a
member suspended or gone is refused; an active member, one invited and a
stranger are not this graft's to refuse; the guard is on the log and no
trigger on the entries. A log binds nothing past its entry: its `member`
declared, it is judged over the entry's circle alone.

## Reads

membership-timesheet reads the feats it joins only through their published queries, never their tables ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): membership's `membership.roster`, in its guard, as `cella_guards`, whom membership's row-level policies let read the whole, so it needs no guard query; and timesheet's `timesheet.periods`, in the months waiting on a member's approval, which reads as its reader, so a month shows only to whoever reads it.

## Calls

The graft declares no command and answers no query by id: the inbox's
rows are the acting member's. It is held by `tools/calls.mjs` as it
stands, so a call it gains is held plural from its first ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).

## Code

Membership-timesheet is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `server/` and `shared/`, each file in its
layer, and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its rules; `./models` |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; its read of the months waiting on a member's approval, and its rules compiled to its guard's SQL |
| `server/api/` | api | its slice on the inbox; `./api` |

Its guard judges another feat's write, so it holds no port and no
handler. Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Lanterne

No entry is Paul's after his exit on 30 November 2025.
