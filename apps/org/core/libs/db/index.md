+++
title = "Db"
updated = 2026-12-14
+++

The shape every write handler takes (`@cella/org-db`). `write` runs one write in one transaction. First the actor's device signs the write's request, the handler's input made plain (`@cella/org-sign`), as the member's device does before sending, with no connection held, since a signature may wait on a person; then, on a connection borrowed for the transaction alone (`Deps.borrow`), in the transaction, the actor set as its reader and the transaction marked a write's (`cella.actor`, `cella.writing`, both local to it, so the row-level policies let the state change read the whole state, as the guards do), the handler's state change, its deferred constraint triggers made immediate (`SET CONSTRAINTS ALL IMMEDIATE`, so an unbalanced entry refuses before the verdict, not at commit), then `cella.submit(op, payload, actor, { request, device, salt, nonce, sig })`, then its effects, then commit, and the connection goes back. Its effects are the reactions to it (`Deps.react`, the shell's, which runs every slice's `on`): each write a reaction makes under `Deps.effect` is an effect rather than a decision, signed by no one, in a savepoint of the decision's transaction, its state then `cella.follow(op, payload, cause)` citing the entry it follows, then the reactions to it in turn, five deep at most ([effects](../../notary/index.md#effects)). A refused effect rolls back to its savepoint and is recorded forgone by `cella.forgo`, its outcome `Refused` marked forgone; an effect it requires (`cella.follows`) refused forgoes it with every effect after it, and refuses a decision whole. The decision and its effects commit together or not at all. A payload marks each personal value it carries with `personal(field, subject, value)` and an erasure with `erasure(subject, classes?)`, which the notary turns into commitments and carries out ([the vault](../../notary/index.md#the-vault)); it never carries a personal value unmarked. A null value is no personal data and stays null, as a founding carries one, so a field a write clears folds as null, never as a commitment to null. A refusal, SQLSTATE `09000` from the notary's signature check, a guard or a feat's trigger, rolls the transaction back and returns `Refused`, numbered by the last verdict it was judged after; a deadlock or a serialization failure (`40P01`, `40001`), which Postgres rolled back whole, runs the transaction again, three tries in all with a short jittered pause between (`retrying`): the request was signed once, before, and the same proof, its nonce among it, is submitted again, since the attempt rolled back appended nothing, its verdict, receipt and effects undone with it, so nothing posts twice and no one signs twice; a handler's state writes the database alone, so it may run again, and an effect is never retried alone, its error rolling back the decision, which runs again whole. Any other error rolls back and is thrown. It is the one package whose TypeScript calls `cella.begin`, `cella.submit` and `cella.follow`, and `cella check feats` refuses a call of them in any other ([writes stay home](../../../../../_corpus/doc/architecture.md#writes-stay-home)). Every write takes this path, whatever its label: until rung 2 a confluent or bounded write still meets the server's guards and triggers, so it too may return `Refused` (`Outcome` in `@cella/org-actions`); only an ordered write may also be `Pending`.

It compiles a rule of the builder ([models](../models/index.md)) to SQL
(`src/rules.ts`): `refusing(rule, columns)` is the SQL its guard
refuses under, the negation of what must hold pushed down to its
comparisons, as a guard's `WHEN` is written; a driver's `Columns` map
each field of the state to its SQL, one never null compared with `=`,
one that may be null with `IS NOT DISTINCT FROM`, and a list to the
rows `count` and `sum` fold. `whens(rules, op, columns)` is a guard's
`WHEN`s on a command, in order, null where a rule marked `sqlOnly` has
its `WHEN` written by hand; `Guard` is a guard as a pg driver lists it,
from rules over its columns or `sqlOnly` with why.
`ts/_tests/rules.test.ts` holds its forms.

It holds the conformance suite (`src/conformance.ts`; [rules, enforced
twice](../../../../../_corpus/doc/architecture.md#conformance)), which each
ruled slice's `_tests/conformance.test.ts` runs: `unlisted` names a
guard the database holds as the slice's that its driver does not list,
or one listed and not registered, or one from rules registered on
a command it does not list, or not on one it does; `unheld` names a guard from rules
whose `WHEN`s, as its last migration writes them (`caseWhens`, one whose `THEN` is
`NULL`, letting the write stand, kept with it, so no rule matches it), are not
its rules compiled, and a command a rule judges that no such guard
runs; `disagreeing` runs
the compiled `WHEN`s in Postgres over generated states, read as rows,
and names each state where they and `decide` refuse apart, a rule the
first to refuse none and a command no state passes; `vary` generates
states near one that stands, seeded; `gaps` lists each `sqlOnly` and
`tsOnly` rule and guard with why. `ts/_tests/conformance.test.ts` holds
what each names.

It also holds a slice's server side as the shell mounts it (`src/slice.ts`):
`Slice`, its collections' reads and writes, an item's bytes (`content`),
what it adds to the collections of the feats it joins, whether it opens
bytes the owner keeps closed (`allows`), its reactions, the kinds of
file it imports (`imports`) and, for the one slice that serves them, how
an invitation's link is taken up (`joins`, a `Joining`: whom it invites
and the write that takes it up), whether a person holds a power
(`may`, a `May`), and why the reader may not make each of some writes
on a record of each of some circles, asked before they make them in one
read (`judges`, a `Judge`, each a `Judged`, an op over a circle with its
reason, the refused alone), so a record's page asks of its own circle
and a collection's of every circle its rows drawn name; `Action`, a write
from a page, the form read into a handler's input; `action(op, input,
handler)`, which makes one; `Form`, a form's fields and the files it
carries (`file`); `money.ts`, typed money read by string, never through
a float, the one parser every form and importer reads an amount or a
percentage by: `decimal(typed, places)`, a decimal typed with a comma or
a point and spaces between thousands as an integer of `places`
decimals, refused past them, for anything but digits or past 2^53;
`round(x, mode?)`, a number to a whole one by a named rounding mode, the coop's, `rounding`, unless it names another, as the notary's `cella.round` rounds; `divided(whole, by, mode?)`, minor units divided by a decimal string and rounded so, exactly, through integers and never a float; `minor(typed, currency?, positive?)`, an amount in a currency's minor
units by its `exponent`, `base`, the coop's base currency, which `cella registry` writes into `src/jurisdiction.ts` from `app.toml`'s jurisdiction as `cella.base()` reads it,
unless it names another, refused unless it is more than nothing where
`positive` holds, as every slice's form reads one; `hundredths(typed)`,
a percentage, `5,5` or `20`, in whole hundredths of a percent (550,
2000), as a VAT rate rides in a signed request; `plus(...amounts)`, a sum of them refused past 2^53; `whole(v, nullable?)`, money
read back from SQL, a `bigint` or a `numeric` sum `pg` gives as text, as a
number, refused for a fraction or past 2^53, never `Number()`; the
exponents those of `cella.currency`, which a slice test checks ([money](../../../../../_corpus/doc/architecture.md#money)); and `Done`, a write's outcome made plain:
settled, pending, refused, or failed before any verdict, with its
effects, settled or forgone, which `done` reads beside the outcome `write`
returned.

`src/plugin.ts` wires the plugins' server sides, which the shell lists beside its slices ([how a plugin acts](../../../../../_corpus/doc/architecture.md#how-a-plugin-acts)). A `Plugin` is named `<owner>-<host>` and holds its effects, each `on(event, run)`, a `Hook`: the op of one of its host's public writes, which the host's `Slice` lists in `public`, and what to do once an entry of it has settled. `wire(slices, plugins)` makes the `Registry` the shell runs them from, refusing, as the shell loads, a plugin not named by two feats the slices mount, two plugins of one name, an effect hooking an op its host does not declare public, and a cycle among the plugins' subscriptions: each effect leads to the effects hooking the ops of its owner's published writes, and a path of them back to where it began is refused, naming each plugin, the event it hooks and the write it calls. `heard(deps)` lends a write deps that hear each entry it settles, its decision's and each effect's, with its op and its request, and `ensue(registry, done, heard, deps)` runs the effects hooked to the entries `done` names settled, once the write's transaction has committed, each given the `Event` and `call(write, input)`, which runs one of the owner's published writes, named from the owner's `Slice` api and refused for any other: every action of the owner's own op its collections, the collections it extends or its settings pages serve, with no list declared apart, as the acting person, a write of its own in a transaction of its own, `Deps.cause` set to the entry it follows; `write` then signs a request naming it, `$cause`, and refuses a request that carries a `$cause` of its own before it is signed, so the log keeps what caused it and nothing else can name it. `heard` listens through `Deps.hear`, which `write` calls for each entry it settles, the decision's and each effect's, however deep, before it asks whether anything may react further. A plugin's write logs its cause at its payload's top level too, `$cause`, which the notary keeps in the entry's form and holds equal to the signed request's; `write` refuses a payload naming a `$cause` of its own, and a plugin's payload that is no plain object. Where `write` ran an attempt again, `ensue` takes the last heard of each entry, the settled attempt's. An effect's calls take turns, one write signed at a time, however the effect makes them, and `ensue` waits for every one. What a refused call's own effects settled is hooked as a settled call's is. What an effect's write settles is hooked in turn, three causes deep at most, a call past that failing with no write. The outcomes are the host's `Done`'s `after`; an effect that throws is a failed outcome, its op its hook's event, and never the host write's.

`Db` is the one method a handler needs of a connection, which a `pg` client fits. `Deps` carries the actor, their `Signer`, `db`, which a handler reads on before its write, and `borrow`, which lends a connection inside a transaction of its own, committed when what it is lent for returns and rolled back when it throws: a write's transaction is its borrow's. A server borrows with `lending(pool, role)`: one of the pool's connections, whose transaction sets the role and `cella.actor`, the reader, for itself alone (`set_config(…, true)`), so both clear themselves at its end and the connection goes back to the pool reading as no one, with no reset, even after a borrow that threw; one whose rollback fails is closed. The server's `Deps` come from `lent(using)`: `db` borrows a connection for each statement alone and `borrow` one for each transaction, so a write waiting on its signer holds none. A `Deps` over one connection held throughout, as a test's, leaves `borrow` out, and `write` opens its transaction on `db`. A refusal rolls its borrow back and is numbered on a second. Nothing a handler reads on `db` binds its write: the guards read again inside the transaction, and the notary checks the signature, the keyring and the nonce under its head lock, so a state changed between the read and the commit is refused, never committed stale. A `Write` names its action, the `request` the member signs, the state change, which is handed the proof so a write can record the device that signed it (an enrolment does), and the payload the log commits to.

`src/read.ts` reads a collection in SQL. A collection's rows are a `Read`, a select of `id` and each field under the key of the column that shows it, as the acting member sees them (`cella.reader()` and the row-level policies), with the order it lists in, and the circle that owns each row under `circle` where its rows have one; an extension's fields are a select of `id` and what it adds to that row. Every row carries four fields more, which no slice writes, read from the log: `created` and `updated`, the dates of the first and the latest settled entries about it, and `created_by` and `updated_by`, the actors of those entries, each a person's address. An entry is about a row where `cella.records` holds the row's id under any of its names; `cella.made(ids)` reads each id's two entries through the log's index of them ([the notary](../../notary/index.md#surface)), for the ids of rows the reader already reads, so the log adds nothing to a row its row-level policies hide and names no row they hide. A page asks it for the rows it draws alone, a hundred at a time, after they are kept, ordered and cut; where a scope's condition, a condition, the text filter, a sort, a group, a board's lane or a value names one of the four (`logged`), every row read carries them first. A key's values among them, as Filter offers Created by, are read beside the rows, from one `cella.made` over the rows read, never merged into each; a key's values are its distinct ones hashed once, then sorted. A forgone effect changed nothing and counts for neither. A row's own field of the same key wins, as a task's `created` is its own; a row no settled entry names, as one the founding carried in, has none of the four, and one the founding carried in that a later entry names has only `updated` and `updated_by`, since it was made before the log and no entry created it. They are a date as a date column shows one, `2026-11-15`, and a person, so the conditions and the text filter read them as any field's, in the same one statement. `made(db, ids)` reads the four for some ids alone, as a record's page shows them under its properties, of a record the reader already read. A `Source` is a collection's: its owner's read and those of the extensions that add rows, each extension's fields, those of the extensions only a page shows (`shown`), the member's lens, the circle it is read through, if any, and its `scope`, conditions every read of it keeps to, tested on the merged row, as a record's tab lists only a collection's rows that name the record ([record page layout](../../../../../_corpus/doc/architecture.md#record-page-layout)). One statement composes them, each row the JSON of its fields with every extension's merged over it, one join per extension, and keeps the rows a `Keep` keeps: where the member has a lens, only the rows whose `circle` is the lensed circle, a row whose `circle` is empty kept and a source none of whose reads exposes `circle` read whole whatever the lens, which `read` answers as `whole`; each `Condition` (any field among some of its values, a date within the month or year of `cella.verdict_date()`) and a text filter over some keys. A `Sort` orders the rows a keep keeps by one field, ascending or descending, before the collection's own order, which breaks its ties, a row with no value for it last either way. A field orders by the value the row holds under its key, as JSON orders it, never by the text a column shows it as: a `Read` selects money and numbers as numbers, so `1200` follows `950`, where the text `€1,200.00` would precede `€950.00`, and dates as `YYYY-MM-DD` text, which orders as the days do. A `Group` orders the rows by one field's value before the sort, its values in the order it is given and any other after them, a row with none last; `read` answers with a page how many rows each of its values holds across every page. A board's `Lanes` read the rows lane by lane instead of a page, a lane one value of each of its fields (a swimlane's, then a column's, or a column's alone, a row with none under the empty value): each lane's first rows in the read's order, numbered within it by a window, its `limit` of them or as many as `more` asks of it under its values as a path, `{ doing: 50 }` or `{ web: { doing: 50 } }`, and `read` answers how many rows each lane holds across every page (`cells`), nested the same way, in the same one statement. `read` answers what a page asks in one statement over the rows composed once: those a keep keeps in its sort's order, else the collection's, a limit and an offset of them, how many each of several keeps, and each key's values; `page`, `counts` and `values` each ask one of them. The filter, the sort, the group, the lanes and the page all run in that statement, under the reader's row-level policies, and the server is handed back only the rows the page draws, never the rows it kept or ordered them among; nothing is filtered, sorted or cut in TypeScript. What is composed over every row is the owner's select, the lens's test on it and the extensions under `fields`, which the shell gives as those a condition, the text filter, a sort, a group, a lane, a count, a value or the scope names a field of; an extension under `shown`, none of whose fields the read keeps, orders or counts by, is joined to the rows the page draws alone, after they are kept, ordered and cut (`drawn`), so a hundred rows of fifty thousand merge its fields a hundred times, never fifty thousand. A read that draws no row, a count, a tally or offers, never joins one. `composed(db, s, a)` resolves the statement `read` runs, its text and its parameters, as a test explains it. `numbered` orders a numbered id, `je-0041`, by its number, its length first, so `je-10000` follows `je-9999`, which as text it precedes; every list ordered by such an id orders it so. `ordered` names the field a source's rows are ordered by first, and which way, where one select reads them and its order leads with a field it selects by name or with an id by its number, and none otherwise, so a table can say how its rows are sorted. `today` is the scope's day, `cella.verdict_date()`. The SQL is the slices'; the composition is this library's, so the shell writes none.

`read` answers a key's values in full, over every row, or, for the keys a page asks as `few`, over the rows its `keep` keeps but for its conditions on that key, and only where they number at most its `most`, none where they number more, so a view's Filter offers a field with a handful of values among the rows its other conditions keep, a person's or a circle's among them, and never a value only a row they exclude holds, without reading every value of a long one.

`src/import.ts` runs an import's records (`Imported`, as an `Importer`
reads them) as writes, in the file's order, as the importing member:
`importing(records, deps, dry)`. A dry run makes each write and throws its
outcome out of the borrow its transaction runs in, which rolls it back;
the notary takes one receipt for a transaction, so each write has its
own and each line is judged on the coop as it stands. `csv(text)`
reads a CSV's records by its header's names, its separator the comma,
semicolon, tab or bar its header holds most of.

`src/schema.ts` is a call's argument as a Standard Schema (version 1),
which every transport validates by before the call runs, as SvelteKit's
remote functions take it: `texts(keys, most?)`, an object of exactly
those texts, each at most `most` characters, 4096 unless it says, its
issues naming each key that is missing, too long or not asked for.

`src/query.ts` runs a query a slice writes in SQL, a view of its own
schema that reads as its reader ([queries in
SQL](../../../../../_corpus/doc/architecture.md#queries-in-sql)). A `Query`
names its view, the columns its argument holds (`by`), each a text
matched by equality, the columns of its rows and those they are ordered
by; a slice declares its own in `Slice.queries`. A query a slice
publishes in its analytical contract is `published`, and names the
columns its contract comments personal (`personal`)
([analytical contracts](../../../../../_corpus/doc/architecture.md#analytical-contracts)).
`argued(query, arg)` validates the argument by `texts` of `by`, throwing
`Unfit` with its issues where it fails. `ask(db, query, arg)` validates
it so and reads `SELECT <columns> FROM <view> WHERE … ORDER BY …` on
`db`, as its reader; it refuses a published query, whose view reads as
its owner and is read only through the analytics port, as the web
shell's `ask` reads it. `malformed(query, schema)` says what
is wrong with its names, a view outside `schema` or a column that is not
a plain name, which the shell's registry refuses as it starts.
