+++
title = "Conventions"
updated = 2026-12-29
+++

# Conventions

The rules of cella's words and work that are not architecture: how its
docs are written, how its design is said, how it spells, and the words
it builds and rules by. Review holds them, but spelling, which `cella
check spelling` refuses ([enforcement](enforcement.md#the-rules)).
[AGENTS.md](../../AGENTS.md#beyond-the-axioms) gives each a line and
links here.

## Docs

Docs are present-tense and say what the thing is. A feat's doc is its
`index.md`; when you change a feat, update its doc and its `updated`.
No tool sees a doc's tense or its `updated`; review holds both. The
docs and the code disagreeing is a question for the operator, never
something to reconcile silently.

## Design

Cella's design is said by its principles, never by another product as
the reference. A doc, a comment, a fixture or a string says what a
thing is (dense, calm, keyboard-first, a one-row header, flat replies);
it may name a product as an inspiration, "inspired by Linear" or
"inspired by Notion's block editor", once where naming it helps, never
in wording that reads as copying it: no product's possessive as the
model of a part, no "as it chooses them", and never what another
product would do as the test. A product a coop runs today, named as a
fact, is no reference. No tool sees it; review holds it.

## Spelling

Write "coop" and "coops", never with a hyphen, in every string, reason,
comment, fixture, doc and test. A proper name keeps its own spelling,
as "Co-operatives UK" and a legal form's "co-operative" do; `cella
check spelling` refuses the hyphenated word by file and line.

## Labels of a write

A write's label is mechanical. Whether a write is confluent, bounded or
ordered follows from which writes conflict and what they threaten
([conflicts](conflicts.md)): decide it, apply it, and report it in one
line. A real domain choice hidden inside a label question, such as
whether a correction needs a vote, is the operator's.

## Authority

Authority is RBAC in cella's own terms: users, roles, permissions,
assignment, constraints, and cella's [glossary](glossary.md). Name and
justify a concept by those, never by what a word means in seedling,
sociocracy or Holacracy; those models are use cases the RBAC
represents.

## Words

A unit of build work is an increment, never a slice: "slice" means a
feat or a graft. A test scoped to exactly one feat or graft is a slice
test; one spanning several is e2e.
