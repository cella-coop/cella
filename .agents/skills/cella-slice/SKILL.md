---
name: cella-slice
description: Making or changing a feat, a graft, a plugin or a core feat in cella's org app (apps/org/feats, grafts, plugins or core). Says where the slice goes, how its folders and package are laid out, what it may import, and how its calls and forms are declared, with the pages that state each rule and the check that refuses a mistake.
---

# A slice

A slice is a feat or a graft; a plugin is the light joint beside them.
This skill is the order of work. Each rule it rests on is stated once, on
the page it links; [enforcement](../../../_corpus/doc/enforcement.md#the-rules)
lists the check that refuses each, and `cella check feats` prints the
rule and its fix when one is broken.

## Place it

1. Name what the work needs: one area of work with its own data is a
   feat; what needs two or more feats is a joint. Read
   [which feats work together](../../../_corpus/doc/architecture/which-feats.md)
   and [the tree](../../../_corpus/doc/architecture/tree.md).
2. For a joint, choose its kind by whether it remembers:
   [graft or plugin](../../../_corpus/doc/architecture/grafts.md#graft-or-plugin).
   A graft's place and name follow
   [where a graft sits](../../../_corpus/doc/architecture/graft-placement.md)
   and [order](../../../_corpus/doc/architecture/grafts.md#order); a
   plugin's, [plugins](../../../_corpus/doc/architecture/plugins.md).
3. Something every slice needs is a candidate for core: read
   [feats](../../../_corpus/doc/architecture/feats.md) and
   [core grafts](../../../_corpus/doc/architecture/feats.md#core-grafts)
   first, and keep core small.
4. Write its manifest, `feat.toml`, as [feat flags](../../../_corpus/doc/architecture/feat-flags.md)
   says: its category, what it requires, and on the feat that extends,
   the grafts it declares.

## Lay it out

1. Copy the anatomy of a laid-out slice, expense's first:
   `shared/models/`, `server/{api,handlers,ports,drivers/pg}/`,
   `client/{api,components,hooks}/`, as
   [laid out](../../../_corpus/doc/architecture/package.md#laid-out) and
   [where code lives](../../../_corpus/doc/architecture/code.md) describe.
2. Export only the surface [inside a package](../../../_corpus/doc/architecture/package.md)
   names, and import only what
   [what may depend on what](../../../_corpus/doc/architecture/dependencies.md)
   allows; a handler reaches the database through its ports
   ([ports and drivers, laid out](../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)).
3. Its SQL goes in its pg driver: load the `cella-sql` skill.
4. Its client: load the `cella-ui` skill.

## Its calls

1. Declare each command in `shared/models/commands.ts` with its label,
   permission and power ([commands](../../../_corpus/doc/architecture/commands.md));
   decide its label from what conflicts
   ([labels of a write](../../../_corpus/doc/conventions.md#labels-of-a-write)).
2. Write its rules with the builder, and its guards from them
   ([how a record changes](../../../_corpus/doc/architecture/record-changes.md),
   [rules, enforced twice](../../../_corpus/doc/architecture/record-changes.md#rules-enforced-twice)).
3. Make each call plural from the first commit
   ([plural calls](../../../_corpus/doc/architecture/record-changes.md#plural-calls)),
   and declare each form's fields beside its reader
   ([rest](../../../_corpus/doc/architecture/shells.md#rest),
   [user commands](../../../_corpus/doc/architecture/shells.md#user-commands)).
4. A write another slice guards on, runs or reacts to is a contract:
   load the `cella-contracts` skill.

## Install and check it

1. Name it in `apps/org/app.toml` and run `cella registry`
   ([IV. Composition](../../../_corpus/doc/architecture/axioms.md#iv-composition)).
2. Run `cella flows` where its guards bind ends, and `cella public` where
   it adds a public op or an event version.
3. Write its doc, `index.md`, in the present tense, and the guide page
   naming it in its `feats` ([docs](../../../_corpus/doc/conventions.md#docs),
   [the sections](../../../apps/docs/index.md#the-sections)).
4. Run `cella check feats`, then `cella check`, and `cella test slice
   <name>` and `cella test conformance <name>` for a ruled slice. A joint
   is built with exactly its feats by `cella check pruned`
   ([removing a feat](../../../_corpus/doc/architecture/dependencies.md#removing-a-feat)).

## Reading a refusal

A refusal names the file, the line, the rule and its fix, and cites the
page that states it as `(architecture/<page>.md, "<heading>")`. Fix the
code, never the check: no re-export around it, no entry on a list in
`tools/` that only shrinks.
