+++
title = "How a coop's installed feats are declared, built and bootstrapped: a research memo, 13 December"
updated = 2026-12-13
+++

# How a coop's installed feats are declared, built and bootstrapped

> A research memo for the dash decisions on `app.toml`
> (`cella-install-app-toml`) and the per-coop build
> (`cella-install-per-coop-build`), answering the operator's question of
> 7 Dec: "should app.toml even exist if installation is dynamic? This is
> a bootstrapping problem, isn't it?" It weighs three models against
> [IV. Composition](architecture/axioms.md#iv-composition),
> [V. Evolution](architecture/axioms.md#v-evolution),
> [installing](../../apps/org/core/feats/circle/index.md#installing) and
> [operations](operations.md), and proposes a docs diff it does not
> apply. Its reviewable page is
> [26-12-07-install-model.html](26-12-07-install-model.html), beside it.

**In short.** No: once a coop installs by motion, `app.toml` should not
exist as the coop's file. Two things are mixed in it today: what a
**build carries**, the catalogue, which is the release's; and what a
**coop installed**, which is already its log's (`circle:circle:install`,
folded into `circle.installed_feat`). Lanterne's `app.toml` names all 20
feats and all 42 grafts of the tree, so it carries nothing the tree does
not but the coop's name and its jurisdiction. The recommendation is
**model A**: one build per release carries the whole catalogue, and an
install is a motion that the running server obeys at once, with no build
and no switch; the v94 pipeline (plan, check, build, rehearse, switch,
verify, roll back) stays, for releases. Model C, shared builds per
installed set, is the path once the catalogue is too big to ship whole
or a third party publishes modules; model B, each coop's server building
itself, is not recommended.

```mermaid
flowchart LR
  subgraph rel["The release's: what a build carries"]
    T["the tree<br/>every feat.toml"] --> C["catalogue<br/>circle.catalogue"]
  end
  subgraph log["The coop's: what it installed"]
    M["motion: install-feat"] --> E["entry<br/>circle:circle:install"] --> I["circle.installed_feat"]
  end
  A["app.toml today<br/>= the tree + name + jurisdiction"] -. "duplicates" .-> C
  A -. "should be" .-> I
```

## What exists today

| Piece | What it does | Source |
|---|---|---|
| `apps/org/app.toml` | names the feats and grafts Lanterne's shell mounts, its name and its jurisdiction record | [IV](architecture/axioms.md#iv-composition) |
| `cella registry` | writes the shell's two registries, the plugin barrels, `built.json` and the jurisdiction files from it | [the CLI](../../apps/org/core/shells/cli/index.md) |
| `cella check registry` | refuses an `app.toml` naming what the tree lacks, a `builtin` left out, a graft without its feats or one left out; refuses a stale registry | [enforcement](enforcement.md) |
| `cella migrate` | migrates **every** feat of the tree, writes `circle.catalogue` whole, refuses a database whose installs hold a feat `built.json` lacks | [IV](architecture/axioms.md#iv-composition) |
| `circle:circle:install` | a passed motion installs a feat or a category, ordered, its entry naming `feats` and `was`, folded by `circle.fold_install` | [installing](../../apps/org/core/feats/circle/index.md#installing) |
| the enabling guard | refuses a feature's write in a circle that has not enabled it; an available feat is enabled nowhere | [features](../../apps/org/core/feats/circle/index.md#features) |
| `cella-org` | one derivation: the shell, its modules, the tree, the CLI; the module runs **every scope of a host** from its one `package` | [packaging](operations.md#packaging) |
| releases | a flake lock moves by commit; staging, `cella smoke`, promotion; rollback reverts the lock. "A feat a scope has not installed … is in the release and not in front of anyone." | [releases](operations.md#releases) |

So the database side is already the whole catalogue: every schema is
migrated, every fold registered, every guard live. Only the web shell's
TypeScript (its registries and plugin barrels) and the jurisdiction's
compiled files vary by `app.toml`. And operations.md already states
model A's exposure rule, while IV states "building is installing": the
docs disagree, which is the question here.

## The bootstrap

```mermaid
sequenceDiagram
  participant B as build
  participant DB as database
  participant L as log
  B->>DB: cella migrate: core, every feat, catalogue
  Note over DB: core + builtin installed
  L->>L: founding motion installs its categories
  L->>DB: circle:circle:install, folded
  Note over B,DB: A: served at once<br/>B, C: the build must catch up
```

Core and the `builtin` feats (motion, membership, file, import) run
before any motion; the founding's `[install]` names its categories. The
hard case is an install the running build lacks. Every model must say
what happens in the minutes between the motion's close and a build that
carries the feat:

| Window | A | B | C |
|---|---|---|---|
| Install entry written before the build | no window: the build has it | the old build is refused by `cella migrate` on the next start: the coop goes down until the new one switches | the same, shorter (a cache hit) |
| Way out | none needed | the install waits on the build (a pending install the pipeline carries out after rehearsal), or the old build serves and hides what it lacks, which is A's runtime gating | the same as B |
| A failed build | cannot happen per install | the motion passed and nothing is installed: the log must say so | the same; rarer |

So B and C both need A's runtime gating anyway, for the build window:
**A is a part of every model**.

## Replay and retirement

A log's entries need their feat's fold to replay. `cella migrate`
registers every feat's folds today, so a fresh database replays any log
the tree's feats wrote. What keeps that true:

| | A | B | C |
|---|---|---|---|
| A build replays a coop's log when | the catalogue never drops a feat | its build carries installed ∪ retired, read from the log | the same, keyed by that set |
| Retired | stays in the catalogue, read-only: evolve and upcasters kept, commands refused | must stay in the coop's build forever | must stay in the set forever, so sets only grow |
| V's proposed "a feat with entries … cannot be left out, only retired" | becomes "the catalogue only expands", one rule for every coop | a per-coop check at each build | a per-set check |

## The three models

### A. One build per release, installing at run time

```mermaid
flowchart LR
  R["release<br/>whole catalogue"] --> S["coop server"]
  M["install motion"] --> E["entry"] --> G["shell mounts<br/>what circle.installed() reads"]
  S --> G
```

The release's build carries every feat and graft of the tree. The shell
mounts a slice only where `circle.installed()` holds its feats (a graft,
every one it joins), read per request as the layout already is; the
notary already refuses an available feat's writes. `app.toml` retires;
its jurisdiction moves into the founding, as the particulars did.

### B. Each coop's server builds its installed set

```mermaid
flowchart LR
  M["install motion"] --> P["plan: the set from the log"] --> C2["check"] --> BU["nix build<br/>on the coop's server"] --> RH["rehearse<br/>on a snapshot"] --> SW["switch"] --> V["verify"]
  V -- fails --> RB["roll back:<br/>generation + snapshot"]
```

The log is the source; the server derives its manifest, builds it with
nix, rehearses and switches, v94 step 23 run for every install. Nix
caches nothing across coops unless they share a cache.

### C. Shared builds per installed set

```mermaid
flowchart LR
  M["install motion"] --> H["set hash<br/>installed ∪ retired"]
  H --> Q{"in the signed cache?"}
  Q -- yes --> SUB["substitute"]
  Q -- no --> CB["civitas builder"] --> SIG["sign, cache"] --> SUB
  SUB --> SW["switch on the coop's server"]
```

The set is a build input; identical sets are one derivation, so nix
shares them: built once by a central builder, signed, substituted by
each server, then switched as a release is. A coop's set leaves its
server.

## Costs, leaks and refusals

| | A | B | C |
|---|---|---|---|
| **Cost now** | smallest: drop `app.toml`'s lists, build the registry from the tree, gate mounting by `circle.installed()`, move the jurisdiction into the founding and read the base currency at run time | largest: build the whole pipeline (#3) per install, nix and a builder on every coop server, a pending install state, plus A's gating for the window | B's pipeline minus the on-server build, plus a builder, a signing key and a cache; plus A's gating |
| **Cost later** | the build grows with the catalogue; third-party modules cannot all be compiled in | minutes and CPU per install per coop; every server carries a nix builder | one build per distinct set; sets multiply with modules |
| **Install time** | one motion's close | minutes (a cold build) | seconds on a cache hit, minutes on a miss |
| **Shared hosts** | fit: the module's one `package` serves every scope | break: each scope its own package | break unless the host's scopes share a set |
| **Code an attacker reaches** | every feat's server code, gated; an available feat's tables are empty | only the installed set | only the set |
| **What leaks** | which feats exist (public anyway) | nothing beyond the coop's server | the coop's installed set, to civitas's builder |
| **Trust added** | none | the server builds its own code: a compromised server builds anything | the builder's signing key |
| **What refuses** | the notary (enabling, `install_flaw`), `cella migrate` holding installs to the catalogue | B's pipeline at check, rehearsal and verify | as B, at the builder |
| **Failure mode** | a gating bug shows an available feat's empty pages | a failed build after a passed motion | as B, rarer |

Prior art, as inspiration only: a distribution that ships every package
and lets each user enable services at run time (A); a source
distribution that compiles each machine's selection (B); nix's binary
caches serving the same derivation to every machine that asks (C).

## One server per scope, and nix

| Question | A | B | C |
|---|---|---|---|
| Does each coop need its own build? | no: one per release | yes | no: one per distinct set |
| What nix does | one store path for every coop on a release | a store path per coop, built where it runs | a store path per set, substituted |
| Before real coops | one coop (Lanterne), one build: what runs today | a pipeline built for one coop | a builder and cache for one coop |
| Later | the release path only | N coops × installs builds | ≤ N builds, usually far fewer |

Single-tenancy is about data, never code: one server per scope keeps
each coop's data apart, and every model keeps that. A shares code
freely, which is what single-tenancy permits.

## The checks, under A

| Today | Under A |
|---|---|
| `cella check registry` from `app.toml` | from the tree: every feat, every graft whose feats the tree holds; still refuses a stale registry or barrel. Its `builtin` and graft-left-out refusals fall away, since nothing chooses |
| `cella migrate` against `built.json` | against the catalogue it just wrote: refuses a database that installed a feat this release's tree lacks (a downgrade, a feat dropped), naming each; `built.json` retires |
| none | the shell's registry mounts a slice only where its feats are installed, refusing a call to an available feat's api as not installed; an e2e scenario installs a feat by motion and sees its pages appear without a restart |
| V *proposed*: entries forbid leaving a feat out | the catalogue only expands: a feat in the last release's catalogue is in this one, installed, available or retired |
| `cella check pruned` | unchanged: it proves core stands without the feats, which matters still |
| `[jurisdiction]` in `app.toml` | the founding carries it (`scope.toml`), `cella.jurisdiction` written by its entry; every jurisdiction's data built in and the record picks |

## Recommendation

**A now; C when the catalogue outgrows one build or a third party
publishes; never B.** A matches what the system already is (every schema
migrated, every guard live, exposure gated) and what operations.md
already says. It makes an install a motion and nothing else, which is
what "installing by motion" promised. The pipeline of v94 step 23 is
still needed, for **releases**: a lock moving under an upgrade policy
(#4), switched and rolled back as the box's deploys are. The box's own
deploys showed what that costs: a proof that runs before the new
generation's keys exist, and a config the rolled-back build refused
(23 Nov); per-install builds would multiply those by every install.
Under C later, a set is `installed ∪ retired` read from the log, never
a file a person edits.

What the install stream becomes: #3 is the release pipeline, run on a
lock that moves, never per install; #4 is unchanged. A new change gates
the shell's mounting by `circle.installed()` and retires `app.toml`,
`built.json` and the jurisdiction's build input.

A ruling is the operator's: IV's tagline, "Building is installing", is
v94's, approved; A replaces it.

## The docs diff, proposed

Not applied; each hunk lands with the change that builds it.

```diff
--- architecture.md, IV. Composition
-**Only shells compose. Building is installing.**
+**Only shells compose. Installing is a motion; building is a release.**

-- *enforced* (`cella check registry`; `registry.test.mjs`): **each
-  coop's shell is built from its `app.toml`.** `apps/org/app.toml` is
-  the coop this tree serves, Lanterne: …
-  So building is installing: every install costs the coop a build, …
+- *enforced* (`cella check registry`; `registry.test.mjs`): **a
+  release's shell is built from its tree.** `cella registry` writes the
+  shell's registry from every feat the tree holds and every graft whose
+  feats it holds, in the tree's order; no coop names
+  them. Every coop on a release runs the same build.
+- *accepted* (the shell's registry): **the shell mounts what the coop
+  installed.** A slice's collections, calls and plugs are served only
+  where `circle.installed()` holds its feats, a graft every one it
+  joins, read as the layout is; an install shows at the motion's close,
+  with no build.

-- *enforced* (`cella migrate`; `installs.test.mjs`): **a database is
-  served only by a build that carries every feat it installed.** …
-  `cella registry` writes the feats `app.toml` names into
-  `core/feats/circle/built.json`, and `cella migrate` … refuses a
-  database whose installs … hold a feat that list lacks …
+- *enforced* (`cella migrate`; `installs.test.mjs`): **a database is
+  served only by a release whose catalogue holds every feat it
+  installed**: after writing the catalogue, `cella migrate` refuses a
+  database whose installs hold a feat it lacks, naming each.
```

```diff
--- architecture.md, V. Evolution
-- *proposed* (the registry): a feat with entries in the log cannot be
-  left out of the build, only retired.
+- *proposed* (the registry): the catalogue only expands: a feat in a
+  release's catalogue is in every later one, installed, available or
+  retired, so every build replays every log.
```

```diff
--- architecture.md, On disk
-  app.toml                     the feats this coop installs, and its jurisdiction
```

```diff
--- circle/index.md, Installing
-`builtin`, each in the order of its name. The build carries the feats
-its `app.toml` names, which `cella registry` writes into `built.json`
-beside this doc; `cella migrate` refuses a database that installed a
-feat the list lacks, …
+`builtin`, each in the order of its name. Every release carries its
+whole catalogue; `cella migrate` refuses a database that installed a
+feat the catalogue lacks, naming each, and the shell mounts a feat once
+it is installed.
```

```diff
--- glossary.md
-| **installed** | a feat in this coop's build, its commands and queries live; before that it is **available**, in the catalogue and not built |
+| **installed** | a feat the coop installed by motion, its commands and queries live; before that it is **available**: in the catalogue, built, and served to no one |
-| **jurisdiction record** | … written from its `app.toml` at build |
+| **jurisdiction record** | … written by its founding |
```

```diff
--- operations.md, Upgrades
+A release moves under the coop's upgrade policy through one pipeline:
+plan, check, build, rehearse on a snapshot, switch to a new generation,
+verify by `cella smoke`, and roll back to the previous generation and
+snapshot on a failure. An install never runs it.
```

## The decide item

Replaces `cella-install-app-toml` and `cella-install-per-coop-build`.
The laptop session places it on the dash.

**Question**: Once a coop installs feats by motion, does `app.toml`
stay, and who builds what a coop installed?

```json
[
  {
    "label": "One build per release, installing at run time (my pick)",
    "tradeoffs": "An install is a motion and nothing else: no build, no switch, no window. app.toml and built.json retire; the jurisdiction moves into the founding. Every server carries every feat's code, gated. Replaces IV's 'Building is installing'. The pipeline still runs, for releases.",
    "prompt": "Pick A: every release builds its whole catalogue; the shell mounts a slice only where circle.installed() holds its feats; retire app.toml and built.json, cella migrate holds installs to the catalogue, the jurisdiction moves into the founding; the catalogue only expands. Replan the install stream: #3 is the release pipeline, never per install. Apply the memo's docs diff with the change that builds it."
  },
  {
    "label": "Shared builds per installed set, from a signed cache",
    "tradeoffs": "Each server runs only the code it installed. Costs a central builder, a signing key and the full pipeline per install now; a coop's installed set leaves its server; still needs A's gating for the build window.",
    "prompt": "Pick C: a coop's set is installed ∪ retired read from its log; civitas builds each distinct set once, signs and caches it; the coop's server substitutes and switches through the pipeline after the motion passes, the install pending until it does. app.toml retires."
  },
  {
    "label": "Each coop's server builds its own set",
    "tradeoffs": "The log alone decides and nothing leaves the server. Minutes per install, nix and a builder on every server, a failed build after a passed motion; shared hosts break; still needs A's gating for the window.",
    "prompt": "Pick B: an install's motion starts the v94 pipeline on the coop's own server, the set derived from its log, built by nix, rehearsed, switched, rolled back on failure; the install is carried out after rehearsal. app.toml is derived, never edited."
  }
]
```

## Sources

- Cella: [architecture](architecture.md) (IV, V, on disk, removing a
  feat), [installing](../../apps/org/core/feats/circle/index.md#installing),
  [operations](operations.md) (upgrades, releases, packaging, the
  module), [the CLI](../../apps/org/core/shells/cli/index.md)
  (`registry`, `build`, `migrate`), [enforcement](enforcement.md),
  [glossary](glossary.md), `apps/org/app.toml`,
  `apps/org/fixtures/lanterne/circle.toml` (`[install]`).
- The approved design, Cella Architecture v94: the pipeline (operations
  tab) and Migration steps 7, 8, 23 and 24.
- The install stream,
  `26-11-30-a-coop-installs-a-feat-by-motion-and-its-server-builds-rehearses-and-switches-to-it`:
  #1 and #2 landed (install by motion; the `built.json` check), #3 and
  #4 planned and held on this memo.
- The box's deploys that switched and rolled back, 22 and 23 Nov
  (workshop diagnoses of 22 Nov 19:57 and 23 Nov 23:10).
