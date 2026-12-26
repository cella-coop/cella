+++
title = "What may depend on what"
updated = 2027-01-01
+++

# What may depend on what

| A package in | may depend on |
|---|---|
| a core library | the other libraries of its core; its ancestors' cores; never a feat, a core feat or a core graft |
| a core feat | its core's libraries, the notary among them; its ancestors' cores; never another core feat nor a core graft ([core grafts](feats.md#core-grafts)) |
| a core graft | its core's libraries; the core feats it joins; its ancestors' cores |
| a feat's core | the other packages of its own core; its app's core, its libraries, core feats and core grafts, and so org's circles and people; never another feat |
| a graft | the cores of the feats it joins and of their ancestors, its node's among them; the grafts of its app that join a proper subset of its feats, found by name ([graft order](graft-placement.md#graft-order)) |
| a node's root, its shells in `core/shells/` | its own and its ancestors' cores, the cores and roots of the feats below it, the grafts at or below it; a shell, the other shells of its node, as the cli shell starts the analytics shell |
| the brand, `packages/brand` | no package of the repository; and any package may depend on it |
| the diagrams, `packages/diagrams` | the brand alone; and only the site depends on them |
| the site, `apps/site` | the brand and the diagrams; and no package depends on it |
| the docs shell, `apps/docs` | the brand alone; and no package depends on it |

Nothing is ambient: no global module, no library outside the tree but the
brand, which depends on nothing in it, and the diagrams, which depend on
the brand alone; no re-export that reaches around it, which
`cella check feats` refuses ([III. Layering](axioms.md#iii-layering)). Third-party crates and npm packages are the only other dependencies
from outside. When two apps need the same library, the
repository's root becomes the top node and the library moves into its core.

Architecture rules are enforced by tooling wherever a tool can see them.
`tools/feat-check.mjs` (`cella check feats`) reads each `package.json` and
`cargo metadata`, the manifests cargo and pnpm read, and not the lockfile.
It places each package by its path and refuses any other edge, as the
table above gives them: the brand, `packages/brand`, sits outside the
tree, may be depended on by any, and depends on no package of the
repository; the diagrams, `packages/diagrams`, sit outside it too,
depend on the brand alone, and only the site depends on them; the site,
`apps/site`, sits outside it as well, depends on the brand and the
diagrams alone, and no package depends on it; and the docs shell,
`apps/docs`, sits outside it as the site does and depends on the brand
alone. It also
checks that every graft is declared by a feat it joins, that its name is
in order, that every feat it names is below its node and that no child of
its node holds them all, that it joins no feat with one nested in it, that
a feat's name is unique in its app, that a package's relative imports stay
inside it, that its exports' targets sit in the layers they name, that no
module re-exports another package of the tree, that only a node's root
imports a slice's `./app`, and that a feat's or graft's commands are named for it and
declared in its `models/commands.ts` alone. Through
`tools/sql-check.mjs` it checks every SQL file (see [SQL](sql.md)), and
through `tools/powers.mjs` that the power each command's label names in
`commands.ts` is the one its SQL registers in `cella.power`, and that an
command with no power declares a check its SQL backs
([commands](commands.md)), and
through `tools/writes.mjs` that no feat or graft writes a table it does
not own, with no exceptions ([writes stay
home](graft-placement.md#writes-stay-home)). It places a node's core packages too, and
refuses a core feat's depending on another core feat
([core grafts](feats.md#core-grafts)).
`cella test tools` holds their negative tests. [Enforcement](../enforcement.md)
lists every rule with the check that refuses it and its negative test,
or says that no tool can see it, as the section stating it says too.

## Removing a feat

Every feat outside core can be removed, and removing one removes exactly
the grafts that join it and what it registers: its schema and rows, its
collections and what it adds to others', its reactions, importers and
invitations, and the powers, standings and folds its SQL registers, each in
its own package and its own pg driver. Nothing below it names it: core
depends on no feat, in code or in SQL, and stands with nothing a feat
registers; the shell imports the slices above core only in its
composition root's `feats/` modules ([the shell](the-shell.md)); and no
other feat depends on it, but the grafts that join it ([what may depend
on what](#what-may-depend-on-what)).

Removing every one at once is the case that proves it, and it is
enforced. `cella check pruned` copies the app with every feat and graft
left out, the shell's composition root above core emptied and every
manifest's dependency on them dropped (`tools/prune.mjs`), refusing a
package it keeps whose source still imports one, then installs,
svelte-checks and builds that tree. `cella test pruned` migrates a fresh
database with that tree's migrate, which finds core's SQL alone, enrols
one person and their device below the notary, since a scope's founding
is a graft's write, starts the built server and signs in by the device's
answer to its challenge, and the Inbox, the people and the circles must
answer (`tools/pruned.mjs`). A core package or the shell that depends on
a slice above core, by an import, in SQL, or by a registration or an
effect only a feat makes, fails one or the other; `tools/_tests/prune.test.mjs`
holds the negative tests, a core package and the shell each importing a
feat.

Each feat also stands on core alone, the case that proves it imports
no other feat and no graft. `cella check pruned` then prunes the app
once for each feat, keeping that feat and leaving out every other and
every graft (`tools/prune.mjs --keep <feat>`), refusing the feat's
package where it still imports one. A tree kept is installed as an org
installing exactly what it keeps would install it: its `app.toml` names
only the feats and grafts kept, its composition root above core mounts
what the registry installs and nothing of its own, since the root's own
joins feats a kept tree may lack, and `cella registry` writes its
registry from that `app.toml`. The check then installs the tree and
svelte-checks its shell, whose `tsconfig.json` takes in every package's
sources, so the feat's code is type-checked against core and nothing
else; four feats at a time. `prune.test.mjs` holds its negative test, a
feat kept alone that imports another feat and a graft.

Each graft and plugin, a joint, is tested so with exactly its feats
installed, and run as well. The app is pruned once for each joint,
keeping it, the feats it joins, named by its name, and every graft and
plugin joining some of those feats, as an install of exactly them
carries them, with the barrels of `@cella/plugin` those plugins need,
and leaving out every other feat, graft and plugin (`tools/prune.mjs
--keep <joint>`). `cella check pruned` refuses a kept package that
still imports one left out, then composes, installs and svelte-checks
that tree, so the joint's code is type-checked against core and its
feats and nothing else; four joints at a time. `cella check --since
<rev>` type-checks only the feats' and joints' trees the diff from
`<rev>` reaches: a tree where the diff touches a slice it keeps, every
one where it touches a file outside a slice's package that a pruned
tree reads, as the app's core, the shell, the pruning's tools or a
lockfile, and none where it touches only docs, records or the site,
each printed with why it is checked or left out; so a change in one
feat type-checks that feat alone and the joints keeping it, while core
alone is built whatever the diff. `cella test pruned`,
after core alone, builds each joint's tree as `cella build` builds the
whole, migrates a fresh database, `cella_pruned_<n>`, with that tree's
migrate, which finds core's SQL and the kept slices' alone, then serves
the built server on it and signs in as core alone's run does
(`tools/pruned.mjs`), six joints at a time, each database and tree
removed after; a joint whose build, migration or sign-in needs a feat it
does not join fails, the output of the step that failed under its name.
For the app's 42 grafts and its plugin the check adds about two
minutes to `cella check`, beside the feats' one, and the run about four
minutes to `cella test pruned`, each joint's migration one at a time,
since two at once collide on the cluster's roles. Under `--since <rev>`, as a gates run's `cella test` runs, it serves only the joints whose trees keep a slice the diff touches, by the same reach, and core alone only where the diff touches a file outside a slice's package that its tree reads, so a change in one feat serves the joints keeping it; the whole suite, `cella-test-all` over main and before a deploy, serves every one. A graft's SQL is tested on its own too: `cella
test slice` migrates every graft that holds SQL, one with no test file
and no contract among them, on a database of the app's core and its part
of the tree alone, its feats, its lower-order grafts and itself, where
SQL reaching a feat it does not join fails to migrate; a plugin holds no
SQL. `prune.test.mjs` holds the negative tests of the pruning, a graft
kept with its feats that imports a feat it does not join, and a tree
kept whose `app.toml` and composition root name exactly what it kept;
`tools/_tests/pruned.test.mjs` those of the sign-in every pruned tree
gets, a built server that exits before it answers, refuses the sign-in
or fails a page, each failing and saying which.
