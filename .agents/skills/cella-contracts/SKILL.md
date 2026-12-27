---
name: cella-contracts
description: Changing what other slices in cella's org app depend on: a public op, a domain event and its versions, a change flag, an install or a retirement of a feat. Also load it on a refusal from `cella check public` or the events check. Says how a contract expands, migrates and contracts, with the pages that state each rule.
---

# A contract

A contract is what another slice guards on, runs, reacts to or hooks.
It expands, migrates or contracts, never changes in place
([V. Evolution](../../../_corpus/doc/architecture/axioms.md#v-evolution)).
[Enforcement](../../../_corpus/doc/enforcement.md#the-rules) lists the
check that refuses each mistake.

## A public op

1. Mark an op public in its feat's slice once another slice depends on
   it, then run `cella public`, which records its request in
   `apps/org/public.json`.
2. To change it, plan three steps: expand (add the new member or op),
   one migration per dependent, each its own change, and contract once
   all have landed, in a commit of its own.
3. `cella check public` refuses a member that went or changed type.

## A domain event

1. Declare each version of the slice's `Event` beside it, and an
   upcaster for each step ([domain events over
   time](../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)).
2. A version once written is frozen: add a version, never edit one, and
   run `cella public` to record it in `apps/org/events.json`.
3. Replay it in the slice's conformance test, `replays`, and run `cella
   test conformance <name>`.

## A change flag

1. Declare it in the feat's `feat.toml` and read it only there, by
   `flagged`, `useFlag` or `cella.flagged`
   ([flags](../../../_corpus/doc/architecture/flags.md)).
2. Turn it on for one scope with `cella flag on <feat> <name>`; the
   commit that makes the change whole removes the flag and its branch.

## Installing and retiring

1. A coop installs and retires a feat by motion; core and a `builtin`
   feat are always installed
   ([installing](../../../apps/org/core/feats/circle/index.md#installing),
   [IV. Composition](../../../_corpus/doc/architecture/axioms.md#iv-composition)).
2. A feat that keeps jurisdiction data holds a file per country
   ([jurisdictions in the feats](../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)).
3. A retired feat stays in `app.toml`, built read-only with its evolve
   and upcasters ([features](../../../apps/org/core/feats/circle/index.md#features)).
4. `cella check registry` refuses an `app.toml` the tree cannot build;
   `cella test e2e install` and `cella test e2e retired` hold the run
   time.
