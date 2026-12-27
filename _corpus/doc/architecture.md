+++
title = "Architecture"
updated = 2026-12-28
+++

# Architecture

Feats do the work, [grafts](architecture/grafts.md) and plugins join them, and core
carries them all. An app is one coop's: **core**, always installed; the
**feats** it installs, each one area of work with its own data; the
**grafts**, the heavy joints that own what needs two or more feats; and
the **plugins**, the light joints that tie an owner feat into a host
and hold no memory. Five axioms hold it, Sealing, Grafting, Layering,
Composition and Evolution, each with the checks that follow from it,
every check labelled by what holds it. Categories and requirements
help a coop find and install feats; they are packaging, not
architecture. The words are [the glossary's](glossary.md#architecture).
The design is the Cella Architecture page, version 94, its text on the
box at `/srv/designs/cella-architecture-v94.md`.

The pages after [Open](architecture/open.md) say how each axiom is built today, in
the code's own names. A call that writes is a **command**, declared
with its label in its slice's `shared/models/commands.ts`
([commands](architecture/commands.md)), its permission `cella:<feat>:<verb>`. The
tree they describe is today's, [the tree](architecture/tree.md); [on disk](architecture/on-disk.md) is where the
axioms put each part, and maps today's paths to it.

## Pages

One page per section, in the order they read. A check's message cites
a page by its path under `_corpus/doc/` and its heading,
`(architecture/guards.md, "Early and actionable")`.

The design, its axioms and its labels:

- [Which feats work together](architecture/which-feats.md)
- [On disk](architecture/on-disk.md)
- [Why](architecture/why.md)
- [Costs](architecture/costs.md)
- [Labels](architecture/labels.md)
- [The axioms](architecture/axioms.md)
- [How a record changes](architecture/record-changes.md)
- [Agents](architecture/agents.md)
- [Where code lives](architecture/code.md)
- [Plugins](architecture/plugins.md)
- [Grafts](architecture/grafts.md)
- [Shells](architecture/shells.md)
- [Locales](architecture/locales.md)

Where it came from and what is open:

- [How others do it](architecture/others.md)
- [How we get there](architecture/getting-there.md)
- [Open](architecture/open.md)

How it is built today:

- [The tree](architecture/tree.md)
- [Feats](architecture/feats.md)
- [What may depend on what](architecture/dependencies.md)
- [Where a graft sits](architecture/graft-placement.md)
- [Guards](architecture/guards.md)
- [SQL](architecture/sql.md)
- [Inside a package](architecture/package.md)
- [The shell](architecture/the-shell.md)
- [The cli shell](architecture/cli-shell.md)
- [The analytics shell](architecture/analytics-shell.md)
- [Commands](architecture/commands.md)
- [Policies](architecture/policies.md)
- [Feat flags](architecture/feat-flags.md)
- [Flags](architecture/flags.md)
