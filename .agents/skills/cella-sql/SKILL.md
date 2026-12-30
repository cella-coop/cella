---
name: cella-sql
description: Writing or changing a slice's SQL in cella's org app (any file under a slice's server/drivers/pg/): its schema, row-level policies, guards, folds, Refs, money and migrations. Says the steps in order, the pages that state each rule and the check that refuses a mistake.
---

# A slice's SQL

A slice's SQL lives in its pg driver, `server/drivers/pg/`, numbered
migrations beside the TypeScript that queries them. Each rule this skill
rests on is stated once, on the page it links;
[enforcement](../../../_corpus/doc/enforcement.md#the-rules) lists the
check that refuses each. `sql-check` reads every file by Postgres's own
parser and runs inside `cella check feats`.

## The schema

1. Make and change only the slice's own schema, named as the slice
   ([SQL](../../../_corpus/doc/architecture/sql.md)); reference only the
   schemas it may, and join across feats in a graft, never by a foreign
   key ([where a graft sits](../../../_corpus/doc/architecture/graft-placement.md)).
2. Name each table's owning circle, or declare it a registry or, in a
   graft, a link table with its ends
   ([link tables](../../../_corpus/doc/architecture/grafts.md#link-tables)).
3. Until launch, edit the migration that makes what you change and run
   `cella db reset`; never add a migration that patches another
   ([migrations](../../../_corpus/doc/architecture/sql.md#migrations)).

## Reading

1. Put every table under the known row-level policies
   ([reading](../../../_corpus/doc/architecture/graft-placement.md#reading)).
2. A definer function or an owner-rights view declares its audience and
   its grants as Reading says; a query in SQL is a view that reads as its
   reader ([queries in SQL](../../../_corpus/doc/architecture/package.md#queries-in-sql)).
3. A graft reads a feat it joins through the queries the feat publishes
   ([permission propagation](../../../_corpus/doc/architecture/grafts.md#permission-propagation)),
   and a slice's analytical contract is its published views
   ([analytical contracts](../../../_corpus/doc/architecture/sql.md#analytical-contracts)).

## Writing

1. Register each command's power and fold
   ([commands](../../../_corpus/doc/architecture/commands.md),
   [folds](../../../_corpus/doc/architecture/commands.md#folds)), and its
   owning resolver where its record exists
   ([permission propagation](../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
2. Write only home: a graft changes a feat by its published write and
   reacts by `on` ([writes stay home](../../../_corpus/doc/architecture/graft-placement.md#writes-stay-home));
   the notary appends the log ([the notary and the log](../../../_corpus/doc/architecture/record-changes.md#the-notary-and-the-log)).
3. Declare the Refs it keeps and stores
   ([references](../../../_corpus/doc/architecture/feats.md#references)).
4. Keep personal values out of the log
   ([personal data](../../../_corpus/doc/trust.md#personal-data)), and
   every amount with its one currency
   ([money](../../../_corpus/doc/architecture/locales.md#money)).

## Guards

1. Put the guard at the lowest slice that owns what it guards
   ([guards](../../../_corpus/doc/architecture/guards.md)), compiled from
   its rules and listed in the driver
   ([guards from rules](../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)).
2. Read the verdict date and a policy's typed columns
   ([policies](../../../_corpus/doc/architecture/policies.md),
   [settings](../../../_corpus/doc/architecture/policies.md#settings)).
3. Refuse early, with what would fix it and the values read
   ([early and actionable](../../../_corpus/doc/architecture/guards.md#early-and-actionable)).
4. Hold it by its conformance test
   ([conformance](../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Check it

1. `cella check feats` runs `sql-check`, `writes`, `powers` and the
   guards' checks; `cella check flows` holds the bindings, after `cella
   flows` writes them.
2. `cella db reset`, then `cella test slice <name>` and `cella test
   conformance <name>`; an e2e scenario's log must fold, so `cella test
   e2e <name>` where the write spans slices
   ([tests](../../../_corpus/doc/architecture/sql.md#tests)).
