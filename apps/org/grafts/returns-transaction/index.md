+++
title = "returns-transaction"
updated = 2026-12-22
+++

A year's distribution in the books: distributing an approved split posts
it from the year's result to where each share goes, in one entry, and the
legal reserve takes its 15 % until it reaches the highest capital.
Declared by `returns`.

Each line it posts names an account role, `result` or `legal-reserve`, and
takes its code in the jurisdiction's chart from `transaction.code`
([account roles](../../../../_corpus/doc/architecture/locales.md#account-roles)); the codes below are France's, Lanterne's.

Each entry it posts is in the currency of the split it posts, which the
entry and its payload name ([money](../../../../_corpus/doc/architecture/locales.md#money)).

## Schema

`returns_transaction` (`server/drivers/pg/`):

- `returns_transaction.distribution`: the entry each distribution
  posted; `lines(distribution)`, its split as lines: the year's result,
  `120`, debited by the surplus, and each share credited to where it goes
  in a French SCOP's chart, the work share to `424`, what the workers are
  owed, the legal reserve to `1061`, the development fund, an indivisible
  reserve, to `1068`, and the interest on capital to `457`.
- `capital(day)`, the members' capital, every account of class `101`, on
  a day, and `highest()`, the most it ever reached on a day the journal
  moved it; `account-membership-returns-transaction` caps the
  interest share by the capital on the day of the approval.

The app role may select and insert a distribution's entry; the guards
role may select.

`distribution` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its
rows link a distribution to the entry in the journal that posts it
and are no records of their own, so it keeps no circle of its own and
declares its ends, `distribution = returns.distribution.id, entry =
transaction.entry.id`. It takes core's policy `ends`, so a link reads
where the distribution and the entry both read, each under its own
feat's row-level policies, in its own circle. A link is made by the
distribution's own write, which names the distribution's circle,
and names none of its own. Its read of where a distribution stands
reads it through core's `circle.linked` instead, the links either of
whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a link shows
to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Guards

- `returns_transaction.posted`, on `returns:distribution:distribute`:
  the distribution posted one entry, dated the day it was distributed,
  which posts exactly the lines of its split and no other. The shares
  the work share buys are credited by writes of their own after it, so
  none of their lines are in it.
- `returns_transaction.reserves`, on `returns:distribution:approve`:
  at least 15 % of the surplus goes to the legal reserve until the
  reserve, read from the journal, reaches the highest amount the capital
  ever reached (loi n° 78-763, art. 33, 1°).

`returns_transaction.interest` (`server/drivers/pg/002-interest.sql`)
stays registered on `returns:distribution:approve` and refuses
nothing: the cap on the interest on capital is
`account-membership-returns-transaction`'s, which sees the capital's
terms that hold its rate.

Each guard's conditions are returns-transaction's rules, declared once
as data in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)): the
distribution posted an entry, dated the day it was distributed; whether
that entry posts the split's lines and no other reads several records
and is `sqlOnly`. The driver, `server/drivers/pg/rules.ts`, lists each
guard the graft registers: `posted` with the columns its rules read;
`reserves` `sqlOnly`, its one condition over the legal share, the
reserve in the journal and the highest capital; and `interest`
`sqlOnly`, refusing nothing. `posted` says its rules' words, the
`sqlOnly` rules' among them, their reason and their fix with the values
it read: the distribution by the id the payload names, the entry, the
day it is dated and the day the distribution was, so a refusal reads
the same in the preview and from the notary: `2025 posted no entry.
Distribute it again, posting its split.` `reserves` says its reason
and its fix too, `<id> puts less than 15 % in the legal reserve, which
is under the highest capital (loi 78-763, art. 33, 1°). Raise the legal
share to 15 % of the surplus.` `_tests/conformance.test.ts` (`cella
test conformance returns-transaction`) holds each guard's `WHEN`s equal
to its rules compiled and its `THEN`s to their words, and refusing and
allowing as `decide` does over generated states, by the same rule and
in the same words
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Folds

A distribution folds by `returns_transaction.fold_distribute`
(`server/drivers/pg/004-folds.sql`, [folds](../../../../_corpus/doc/architecture/commands.md#folds)), once the
returns feat's fold has distributed the split: the entry posting it,
as its payload keeps it, linked to the distribution.

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain event, `booked`, the distribution and the entry its payload
names, from the links the founding carried; the entry itself is the
transaction feat's evolve's to post from the same payload. It refuses,
as the fold does, a distribution whose entry keeps no posting, and a
distribution or an entry linked twice. The returns feat's distribution
entries carry the version of `booked`, registered in `004-folds.sql`
beside the journal's `posted` ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and replay equality holds the evolve equal to the fold over every e2e
scenario folded and in its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. The graft has no label of its own: its
command is the returns feat's, atomic as its label in the returns
feat's `shared/models/commands.ts` declares, `true`, so a call of
several distributions is distributed whole or not. Its api names the
write `distributeDistribution`, the returns feat's command it
replaces. A call of several is one entry, signed once,
each item posting its own entry through the transaction feat's
published write in its own savepoint; a call of one is the write it
always was. Decide and evolve stay singular, the handlers mapping them
over the call's items.
 Its read of where a distribution stands takes the ids it
reads and answers one value for each, in their order.

`distribute` (ordered, `approve-distribution` by motion) wraps the returns feat's
`distributing`: the distribution marked, then its posting, which loads,
decides, evolves and appends, as expense's handlers do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)): it loads
the split's lines, `returns_transaction.lines`, and the distribution's
entry, with the verdict date, one posted already refused there; records
the entry through the transaction feat's published write, `record`;
reads the command as its domain event, `booked`, by the actor on the
verdict date, and evolves what it loaded by it; judges the link evolve
made by returns-transaction's rules, refusing in the rule's own words;
and appends the link only where no other write linked the distribution
since the load. The guards judge the write again as the notary settles
it, the authority, and alone check that the entry posts the split. It cites the motion that
approved the split, and `motion-returns`'s guards check it.

## Reactions

- To `returns:distribution:approve`: `distribute`, a call of one, an effect citing
  the approval in its transaction, its actor whoever signed it, citing its motion,
  and judged by its own guards. A refused one is forgone, leaving the split approved
  and undistributed, and says why, as when the verdict date's month is
  not open; the Distribute button then posts it, citing the same motion.

## Tests

`_tests/distribution.test.ts` (`cella test slice
returns-transaction`): a distribution's lines; its entry posts the
split, and is refused when it misses a line or posts any beside it; the
legal reserve's 15 % is owed while it is under the highest capital, and
no longer once it reaches it. `_tests/folds.test.ts`: a distribution
folds the entry its payload keeps, and one that keeps none is refused.
`_tests/evolve.test.ts`: a fixture log folded by its fold and replayed
by its evolve gives the same links, row for row, from the links the
founding carried; evolve refuses a distribution keeping no posting and
one posted twice. `_tests/conformance.test.ts` replays a fixture log
holding `booked` at every version through its upcaster chain into its
evolve. `_tests/reads.test.ts`: where a distribution stands, read as a reader of
the distribution alone, shows its entry as Restricted; as a reader of
the books alone, nothing posted; and as a reader of both, its entry. From the entry's side, an entry's posting, read as a reader of the books alone, shows the distribution it posts as one Restricted row; as a reader of both, the distribution; and as a reader of the distribution alone, nothing.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: a distribution and its split through returns' `returns.booked` and `returns.split`, and the journal through transaction's `transaction.entries` and `transaction.lines`, each reading as its reader, so `lines`, `capital` and `highest` answer for a reader only what they read. Its guards, `posted` and `reserves`, read the distribution they judge through `returns.booked` and the journal through its guard queries, `transaction.journal_entries` and `transaction.journal_lines`, which only `cella_guards` reads: the legal reserve is summed over every line whoever approves.

Its read of where a distribution stands, `posted`, reads the distribution through returns' `returns.drafted`, its link through `circle.linked` and the entry through transaction's `transaction.entries`, so a link shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id: a distribution its reader reads, posted by an entry they cannot read, shows that entry in its Related as Restricted, linking nowhere, its id null. Its read of where a distribution stands reads only the link of a distribution its reader reads. Its read of an entry's posting, `posts`, reads it from the entry's side through `circle.linked` too, of an entry its reader reads, through `transaction.entries`, and the distribution it posts through `returns.drafted`, as its reader reads it: an entry's page shows, in its Related, the distribution it posts, linking to its page, or Restricted, linking nowhere, its id null, where its reader cannot read it; no year, surplus or amount of it shows. So a reader of the books alone reads the distribution an entry posts as Restricted, and a reader of the distribution alone reads nothing from the entry's side, since they cannot read the entry. `_tests/reads.test.ts` (`cella test slice returns-transaction`) holds both sides as a reader of the distribution alone, of the books alone and of both.

## Code

Returns-transaction is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | where a distribution stands in the books, its rules, and its evolve; `./models` |
| `server/ports/` | interfaces | `Books`, what its handlers need of storage |
| `server/handlers/` | handlers | `distribute`, taking a list, and its reaction `distributed`, each handed the port, and `distributing`, one item's write with its posting |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Books` port, a distribution's lines and entry loaded and the link to its entry appended; its reads of where a distribution stands; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its write and reaction bound to the pg driver (`writes.ts`), its analytical contract and `against`; `./api` |
| `client/components/` | components | `Distribute` |
| `client/api/views/` | app | its extensions of the distributions collection and of the journal's transactions, which the shell mounts; `./app` |

`distribute` and `distributed` reach the database only through the `Books` port, opened on
the write's transaction ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

Distributing declares its field beside its reader, in
`server/api/index.ts`, and a command's flags, and its body in the
description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): `motion`, the
motion that approved the split, required. So `cella returns distribute
--help` lists them, and a flag or a field none declares is refused
before anything is signed.

## Shell

Adds to a distribution's page, among its related links once it is
distributed, the entry that posted it, linking to the transaction, or
Restricted, linking nowhere, where its reader cannot read it; and,
where the posting that follows the approval was refused, the Distribute
button, citing the motion that approved the split; and to a journal entry's page, in its Related, the distribution it posts, linking to its page, or Restricted, linking nowhere, where its reader cannot read it. Distributing shows
the split distributed at once, predicted by the distribution's page,
returns' own command's evolve on the split it shows; the entry that
posts it, which the server numbers, shows once it settles, so its
extension declares no `intends` ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Lanterne

The distribution that
follows, signed by Camille, who approved it, posts 61 400 € out of
`120`: 27 630 € to `424`, 9 210 € to the legal reserve, 24 111,78 € to
the development fund and 448,22 € to `457`.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `returns_transaction.postings` to the analytics shell: which entry posted which distribution. It shows the distribution's circle, `circle`, read from the returns feat's own contract, `returns.distributions`, never its table, and is scoped by it, so a posting shows in its distribution's circle, never always the assembly's; the entry's circle it leaves out, since the journal reads past its circle, by whose its accounts are, and a contract shows no row of it. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.
