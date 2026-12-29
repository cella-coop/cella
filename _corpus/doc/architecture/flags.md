+++
title = "Flags"
updated = 2026-12-28
+++

# Flags

The coarse flags are core's, out of what a coop installs and what each
circle uses of it, so a feat ships in a release and stands in front of
nobody until a coop turns it on ([releases](../operations.md#releases)).
Three say it, each apart
([features](../../../apps/org/core/feats/circle/index.md#features)):

- **installed**: a feat the coop has not installed by motion, and its
  `feat.toml` does not mark `builtin`, is no feature of its scope;
  `circle.installed()` reads core's three, `circle`, `person` and
  `policy`, and every feat of the catalogue installed or built in.
- **shown**: a circle's sidebar draws only the groups of the coop's
  layout it shows, `circle.shown`, less the menu items it hides,
  `circle.hidden`, as `circle.features` spells them
  ([the shell](../../../apps/org/core/libs/ui/index.md#components)); that
  is display alone and changes no write.
- **enabled**: a feat's write in a circle that has not enabled it,
  `circle.enabled_feature`, is refused by core's one guard of enabling,
  a graft's where any feat it joins is not enabled, and a retired
  feat's in every circle.

A change inside a feat, not yet whole, sits behind a **change flag**,
finer than install, layout or enabling, since none of them waits on one
change. A scope is its database, so a change flag ships in a release
and stays off in every scope until the operator turns it on in one:

- **declared** in the feat's own `feat.toml`, `flags = ["split"]`, each
  a lowercase word or words joined by hyphens, beside its [feat
  flags](feat-flags.md), never in core's tables, which hold the coarse
  ones. `cella migrate` writes a row, off, into the notary's
  `cella.flag` for each flag the build's feats declare, and drops one
  no feat declares any longer, its setting with it
  ([the notary](../../../apps/org/core/notary/index.md#surface)).
- **read** by the feat alone: its server by `flagged(db, '<feat>',
  '<name>')` in `@cella/org-db`, its SQL by `cella.flagged('<feat>',
  '<name>')`, and its client by `useFlag('<feat>', '<name>')` in
  `@cella/org-ui`, from the flags the shell reads with every page
  (`shell`, handed down by the root's `provideFlags`). Each refuses a
  flag the build does not declare, never reading it as off.
- **turned on** by the operator, for one scope, by `cella flag on
  <feat> <name> [--url URL]` (`cella.turn`, which only the database's
  owner may call), and off by `cella flag off`; never by a member and
  never by motion, since it governs no one's rights, so no entry
  carries it and a fold's database holds none
  ([the cli](../../../apps/org/core/shells/cli/index.md)).
- **removed** once the change is whole: the flag and the branch it
  chose between go in the commit that finishes it, never left standing
  once nothing reads it.

- *enforced* (`cella.flagged`, `cella.turn` at run time; `cella test
  slice db`): a change flag is read and turned only where its feat
  declares it, and turned only by the database's owner.
- *enforced* (`feat-check`): a feat reads only its own flags, each one
  its `feat.toml` declares, by `flagged`, `useFlag` or `cella.flagged`
  naming itself, outside its `_tests/`; a read naming another feat, a
  read by a graft, a plugin or core, a read of a flag the feat does not
  declare, and a flag not a lowercase word or hyphenated words are
  refused by file and line. A declared flag nothing of its feat reads is
  refused, naming the feat and the flag and saying to remove it with the
  branch it chose between, so a whole change takes its flag with it. A
  read built at run time, its feat or name no literal, no tool sees.
