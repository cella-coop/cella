+++
title = "employment-file"
updated = 2026-12-07
+++

A worker's employment records, such as their signed contract and its
amendments: files of class `payroll` about them, kept five years (Code du
travail, art. L3243-4), member or not. Declared by `file`.

## Schema

`employment_file` (`sql/`): `record`, a worker and a file, each by address or
id, a file kept once.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture.md#sql)): the root's, the
assembly's, unless the write that makes it names another.

## Actions

`employment-file:worker:attach` (confluent, `hire-worker`): whoever hires
files a worker's record; the log commits to its name and BLAKE3.

## Guards

- `employment_file.files`, on the write: the worker is employed by the coop,
  and the file was uploaded by this write about them, of class `payroll`.
  A record of one who is no worker is refused by the handler before
  anything is stored, in the guard's words: `the payload names no worker`.
- `001-employment-file.sql` registers the power, which the membership
  feat checks.

The guard's conditions are employment-file's rules, declared once as
data in `ts/src/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture.md#guards-from-rules)), in
that order: the worker is there, the file on their record; its `ELSE`,
the file feat's `file.stored`, the check that the file was uploaded by
this write, of its class, about the worker, is the file feat's own, so
that rule is `sqlOnly`. The driver, `ts/src/drivers/rules.ts`, lists the
guard with the columns its rules read, and
`ts/_tests/conformance.test.ts` (`cella test conformance
employment-file`) holds its `WHEN`s equal to its rules compiled, and
refusing and allowing as `decide` does over generated states.

## Folds

An attachment folds by `employment_file.fold_attach` (`sql/002-folds.sql`,
[folds](../../../../_corpus/doc/architecture.md#folds)): the file stored about the
worker by the file feat's fold of `storing`, the write its handler
calls (`file.fold_storing`), its name and bytes as the commitments its
entry keeps, then kept on the worker's file.

## Tests

`ts/_tests/record.test.ts` (`cella test slice employment-file`): a record
filed about a worker opens to them and to who filed it; never about
someone the coop does not employ.

## Shell

Employment records in a person's Work tab, each opening as its
file, and another filed.

Its records are the UI core's own `Table` and `Value` kinds; no raw
element, no `class=` and no `Intl` of its own.

## Lanterne

Inès's contract, filed by Camille as manager.
