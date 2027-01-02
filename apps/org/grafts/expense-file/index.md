+++
title = "expense-file"
updated = 2027-01-02
+++

The receipts on an expense: files of class `expense-receipt` about its
member, kept ten years as supporting vouchers (Code de commerce, art.
L123-22). Declared by `file`.

## Schema

`expense_file` (`server/drivers/pg/`): `receipt`, an expense and a file, each by id, a
file attached once.

`receipt` is a link table ([link
tables](../../../../_corpus/doc/architecture/grafts.md#link-tables)): its rows
link an expense to the file of its receipt and are no records of their
own, so it keeps no circle of its own and declares its ends, `expense
= expense.expense.id, file = file.file.id`. It takes core's policy
`ends`, so a receipt reads where the expense and the file both read,
each under its own feat's row-level policies, in its own circle. An
attach names the expense's circle, the one its power is asked over. Its
reads read it through core's `circle.linked` instead, the receipts
either of whose ends their reader reads
([reading](../../core/feats/circle/index.md#reading)), so a receipt
shows to a reader of either end, the other as Restricted
([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Commands

- `expense:expense:capture`, the expense feat's claim, replaced by one
  carrying its receipt: the claim, then the receipt stored and attached,
  in one write. A claim without one attaches nothing. Each claim of a
  call stands alone, as the expense feat's label declares.
- `expense-file:expense:attach` (confluent, `claim-expense`, a mandate the org grants, each item alone): a receipt attached
  to an expense already claimed.

Each stores the receipt about the acting member, and the log commits to
its name and BLAKE3. Each binds the receipt it stores too, so it also
needs `upload-file`, the power the file feat names over its files and
a mandate the org grants (Lanterne: every circle's members), over the file's circle: `001-expense-file.sql`
registers that end of both, the payload's `file` read by
`expense_file.bound(file)`, its owning circle through file's
`file.kept`, its kind `files`, with `circle_person.register_binding`,
and core's guard on the power judges the expense's circle first, then
the file's; a capture without a receipt names no file and binds none.
The guard on capture reads the file, so `cella check flows` refuses a
capture that registers no end for it. An attach's expense is an end
too, its record's own: the payload's
`expense` read by `expense_file.owning(id)`, its circle through
expense's `expense.claims`, by `claim-expense`, so the expense's circle
is judged as the expense holds it ([permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

`expense-file:expense:attach` judges its power over the expense's own
circle, read by `expense_file.owning_expense(jsonb)`, the one
`expense_file.owning(id)` reads, never over a circle its payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

A claim's form declares the expense feat's fields and `file`, the
receipt a page uploads, and an attach's `file` alone, required, so the
description names them and a body naming another is refused
([rest](../../../../_corpus/doc/architecture/shells.md#rest)); a file is left
out of a body posted as JSON.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic` `false`: an attach of several receipts attaches each one it
can, a refused one leaving no file. A call of several is one entry,
signed once; a call of one is the entry it always was. Its api names
the writes `capture`, the expense feat's command it replaces, and
`attachExpense`, its verb and the entity it writes. Its read of an
expense's receipts takes the ids it reads and answers one list for each,
in their order.

## Guards

- `expense_file.attaches`, on both: the receipt was uploaded by this write
  about the actor, of class `expense-receipt`, and is attached to their
  own expense, neither refused nor reimbursed.
  A receipt for an expense not there is refused by the handler before
  anything is stored, in the guard's words, `no expense <id>. Name an
  expense the org holds.`

The guard's conditions are expense-file's rules, declared once as data
in `shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the expense is there, the actor's own, neither refused nor
reimbursed, and the file attached to it. An attach names only its expense,
so it registers it as its actor's own (`circle.lets_actor_own`,
`005-own.sql`, `tools/whose.mjs`), and core's guard judges a mandate
scoped `holder` as the actor's. A capture that carries no
receipt attaches nothing, which is each rule's other way to hold, so the
guard has no `WHEN` that lets the write stand. Its last, the file
feat's `file.stored`, the check that the file was uploaded by this
write, of its class, about the member, is the file feat's own, so that
rule is `sqlOnly`, and it says what that check said. The driver,
`server/drivers/pg/rules.ts`, lists the
guard on both commands with the columns its rules read, and
`_tests/conformance.test.ts` (`cella test conformance expense-file`)
holds its `WHEN`s equal to its rules compiled and its `THEN`s to their
words, and refusing and allowing as `decide` does, in the same words,
over generated states. Each says its rule's words, its reason and its
fix with the values it read, the expense by its id, its status and the
file, so a refusal reads the same in the preview and from the notary:
`ex-0001 is reimbursed. Attach it to an expense still open.`
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Who opens a receipt

Beyond the person it concerns and who uploaded it, a receipt opens to
whoever approves or reimburses expenses, the powers over what it records
(`server/drivers/pg/003-opens.sql`): `expense_file.opens(id, actor)` reads
`circle_person.may` on the verdict date, and each power is also
registered as one that reads the class `expense-receipt`
(`cella.reading`), so the file feat's row-level policy lets its holder
see the receipt before `opens` opens it. In the shell it extends the
files collection with `allows`: the shell serves a file's bytes where
the file feat's guard or this one opens them. `_tests/opens.test.ts`
(`cella test slice expense-file`): a power over expenses opens receipts
and only receipts, one to hire none, and no seat nothing. In Lanterne,
Julien, as finance, opens Sofia's receipt; Thomas does not.

## Reads

It reads the feats it joins only through their published queries ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)), never their tables: an expense through expense's `expense.claims` and a file through file's `file.kept`, each reading as its reader, a receipt's blob by the one `file.kept` names for a file it shows them, and its name, type, size and day by core's `blob.held`. Its guard runs as `cella_guards`, which reads every expense, so it judges the claim the write names, and needs no guard query; `opens` reads the receipt as the app reads it, and a receipt the reader may not read opens to no one.

Its reads of a receipt read it through `circle.linked`, so a receipt shows to a reader of either end, the end they cannot read as Restricted, by its role's words alone, never its id or its name:

- the receipts of an expense, on the expense's page, show a receipt its reader cannot read as a Restricted row after those they read, its id, name, type, size and day null, opening nothing, drawn in its Related as Restricted, a receipt;
- the expenses' Receipts column, and `counts`, count what that list shows, a receipt its reader cannot read among them.

Each reads only a receipt of an expense its reader reads: a reader of the receipt alone, as an approver of expenses reads every receipt, reads none of an expense they do not read. `_tests/reads.test.ts` (`cella test slice expense-file`) holds each as a reader of the expense alone, of the receipt alone and of both.

## Folds

A claim carrying its receipt and a receipt attached fold by
`server/drivers/pg/002-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)),
once the expense feat's fold has made the claim: the file its entry
stored, by the file feat's fold of `storing`, as its handler stored it,
its name and BLAKE3 as the commitments its payload keeps, then attached
to the expense it names. A claim without one folds no receipt. Both ops'
entries carry the version of file's `stored` and of core's blob's
`hosted`, registered in `002-folds.sql`, since its fold makes both
([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).

Its evolve, `shared/models/evolve.ts`, makes the same links from its own
domain event, `receipted`: a claim carrying its receipt, or a receipt
attached, links the file its payload names to the expense it names, read
by expense-file's own keys, from the links the founding carried. The
expense is the expense feat's evolve's to make, and the file the file
feat's, from the same entry. It refuses, as the fold does, a file
attached twice. Both ops' entries carry the version of `receipted`,
registered in `002-folds.sql` beside the others, and replay equality
holds the evolve equal to the fold over every e2e scenario folded and in
its slice test ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).

## Handlers

`capture` and `attach` load, decide, evolve and append, as expense's
handlers do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)),
in `server/handlers/receipt.ts`. An attachment loads the expense the
command names as its reader, before the write's transaction, and an
expense not there, or one its actor cannot read, is refused there,
`no expense <id>`, in the same words
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)); a
capture reads the expense it makes inside its transaction. Each reads
the expense's receipts and the verdict date inside the transaction;
stores the receipt about the acting member by the file
feat's published write, `storing`; reads the command as its domain
event, `receipted`, by the actor on the verdict date, and evolves the
receipts read by it; judges the link evolve made by expense-file's
rules, refusing in the rule's own words, as another member's expense
does with "a receipt is attached only to one's own expense"; and
appends the link. A capture runs the expense feat's own claim first,
its load, decide, evolve and append, and attaches its receipt to the
expense it made. A receipt is confluent, so the append checks no
version. The guard judges the write again as the notary settles it,
the authority, and alone checks that the file was uploaded by this
write as the member's receipt; a refused write leaves no file.

## Tests

`_tests/expense-file.test.ts` (`cella test slice expense-file`): a
claim carrying its receipt, committed to in the log; a claim without one,
and one attached later; a receipt refused on someone else's expense and on
one reimbursed, each in its rule's words, leaving no file; a call of two receipts attaching the one
it can, saying why of the other, as one entry. `_tests/folds.test.ts`: a claim's
receipt and one attached later fold stored, their name and bytes as
erasure leaves them, and attached; a claim without one attaches nothing.
`_tests/evolve.test.ts`: a fixture log folded by its folds and replayed
by its evolve gives the same receipts, row for row, from the links the
founding carried; evolve refuses a file attached twice.
`_tests/conformance.test.ts` replays a fixture log holding `receipted`
at every version through its upcaster chain into its evolve.
`_tests/reads.test.ts`: an expense's receipts, the Receipts column and
`counts`, read as a reader of the expense alone, show and count its
receipt as a Restricted row; as a reader of the receipt alone, nothing of
an expense they do not read; and as a reader of both, the receipt whole.
`_tests/opens.test.ts`: who a power over expenses opens a receipt to.

## Code

Expense-file is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers: its package sits at its own folder, beside this doc, its code in `client/`, `server/` and `shared/`, each file in its layer,
and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | its actions, a claim with its receipt and a receipt attached, its rules, and its evolve |
| `server/ports/` | interfaces | `Receipts`, what its handlers need of storage |
| `server/handlers/` | handlers | `capture` and `attach`, each taking a list and handed the port, and `claiming` and `attaching`, one item's write each |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations among it; the `Receipts` port, the expense loaded as its reader, its receipts read and the receipt appended; its reads of an expense's receipts and whether a power opens one; its rules compiled to its guards' SQL; and its replay equality, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver (`writes.ts`) and `against`; `./api` |
| `client/components/` | components | `Capture` and `Receipts` |
| `client/api/views/` | app | its extension of the expenses collection, which the shell mounts; `./app` |

`capture` and `attach` reach the database only through the `Receipts` port, opened on the reader's connection for the expense an attachment loads and on the write's transaction for the rest ([ports and drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
Its SQL sits in its pg driver, `server/drivers/pg/`, beside the TypeScript
that queries it.

## Shell

The expenses' New form, a claim with its receipt as a file; how many
receipts each expense holds; and on an expense's page, in a Receipts tab, its receipts,
each opening as its file, one its reader cannot read a Restricted row
opening nothing, with another attached. A claim and a receipt
attached are creates, each a record no page shows before it stands, so
each shows once it settles and its extension declares no `intends`
([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

Its records are the UI core's own `Table` and `Value` kinds; no raw
element, no `class=` and no `Intl` of its own.

## Lanterne

Sofia's print proofs and Chloé's workshop coffee hold their receipts.
