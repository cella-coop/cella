+++
title = "Cross-circle links"
updated = 2026-12-08
+++

# Cross-circle links

**Verdict: anchor every graft.** A link is owned by the record that
holds it. Every graft names one of its feats its **anchor**; its row
takes and follows the anchor record's circle, and every other side is a
**guest**, held by key, resolved as the viewer and never copied. A link
that only points needs power where it lives and read where it points; a
link that binds a guest needs power in the guest's circle too. The root
rule and the actor's circle are dropped; the laptop's "readable from
any side" survives only for binding links.

The question, from the operator on 7 Dec: how ownership works when a
relation crosses circles, whether grafts need a direction as plugins
have, and what the laptop's per-side-circle idea gets right and wrong.

```mermaid
flowchart LR
  E["event<br/>Coordination"] --- L(("link row<br/>circle = ?")) --- T["task t-5<br/>Web"]
```

## What a link reveals

A link between two circles' records carries information both ways.

| Channel | Example | Who learns it |
|---|---|---|
| Existence | an agenda item raises *some* task | whoever reads the row |
| Keys | `t-5`; `coordination-2026-10-20` (an event's id is its circle and day); `halles-handover` (a project's id is its title's slug) | whoever reads the row's columns |
| Copied content | the item takes the task's title; the entry keeps it as `named` | whoever reads the anchor and the log |
| Inference | Care's event raises Malik's task: Care is discussing Malik | the far side's readers |
| Refusal oracle | "no task t-31" vs "t-31 is a task of care, which … does not read" | the actor |

Ids are not opaque in cella: many are slugs. Any rule that shows the far
side's key to a reader who cannot read it shows its title or circle.

## The baseline and GPT's finding

Main says a graft's row is the root's unless its write names a circle,
and the row does not keep the circle its guards judged. Every active
member sits in the assembly, and the default bundle gives the
participant `read` over `{scope: own}`, so every member reads the
assembly's rows. A worker who is no member does not.

```mermaid
flowchart BT
  R["link row: assembly"] --> M["every member reads it: leak"]
  R -.-> W["a worker in Web who is no member: refused"]
```

So the same row **leaks** to every member and **refuses** a
non-member participant of the very circle that made it. The parked
branch's fix copies the event's circle onto event-task, event-proposal,
event-membership, event-motion and document-event rows by trigger. It
builds half of the anchored model below and keeps two leaks: the item
still copies the guest's title, and `event_task.legible` names the
circle of a task its actor cannot read.

## Readers and examples

Lanterne's circles, four kinds of reader.

| | Example |
|---|---|
| E1 | Coordination's weekly event raises Web's task t-5 |
| E2a | Care's event, about Malik's workload, raises Web's task t-12, assigned to Malik |
| E2b | Care's lead puts Care's task "Mediation: Hugo and Sofia" on the assembly's agenda |
| E3 | Brand's task t-40 is needed by Web's project and Brand's own |

| Reader | Reads |
|---|---|
| anchor-side | the circle of the record the link is made on |
| guest-side | the far record's circle only |
| member | the assembly only |
| worker | one working circle, no assembly seat |

## Model B: every side

The laptop's idea: the row keeps one circle per joined record; anyone
who reads any of them reads the row; the unreadable side shows as
Restricted; a graft follows a side that moves by updating its copy.

```mermaid
flowchart BT
  T["task: Web"] --> L["row: {event: Coordination, task: Web}"]
  E["event: Coordination"] --> L
  L --> RA["Coordination readers"]
  L --> RG["Web readers"]
```

| | Leaks | Refuses |
|---|---|---|
| E1 | Web readers read `coordination-2026-10-20`; Coordination readers read `t-5` | nothing either side expects |
| E2a | Malik reads that Care's 3 Dec event raised his task | — |
| E2b | every member reads the link, and the title unless copying is banned | — |
| E3 | Brand readers read `halles-handover`, Web's project title | — |

**Right:** a graft stays symmetric; nobody loses a link on their own
side; it reuses "resolve as the viewer"; it keeps copies in the graft's
own schema, as writes stay home asks.

**Wrong:**
- RLS shows rows, not columns: "the other side as Restricted" still
  hands over its key, which is often its title or circle.
- Union reading exports the anchor's confidential act to the guest's
  readers (E2a). Each side added widens it; a triple has three.
- It says nothing of writing: HR could put a row into Web's view with no
  power in Web.
- A move fans out to every graft with that feat on any side.
- One row, many circles breaks what assumes one: the `circle` policy,
  `circle.enabling`, the power guard, and every analytical contract
  scoped by `circle`.

It is right for exactly one case: a link both circles consented to.

## Model C: the actor's circle

The link is owned by the circle where the act of linking happened.

```mermaid
flowchart BT
  A1["Camille: manager, assembly seat"] --> R1["row: assembly"]
  A2["Julien: Operations seat"] --> R2["row: Operations"]
  R1 --- S["same link"]
  R2 --- S
```

| | Leaks | Refuses |
|---|---|---|
| E1 | Camille links under a whole-coop mandate: every member reads it | Julien links from Operations: Coordination loses its own item |
| E2a | Care's lead also sits in Web: Malik reads it | — |
| E2b | — | linked from Care: the assembly cannot read its own agenda's link |
| E3 | a filer from Tools makes it Tools' | Web cannot read its own project's filing |

A person sits in three to five circles, and a mandate's scope is a
condition, not a seat. "Where it happened" is not determinable, and
where it is guessed the same link reads differently by who made it,
breaking "a record is the same whoever reads it". Rejected.

## Model D: the anchored link

Main already has an anchor: the record a graft's write attaches to,
whose circle the power and enabling guards judge. The root rule only
makes the row forget it. Model D keeps it.

```mermaid
flowchart BT
  G["guest: task t-5, Web"] -.->|"Ref, resolved as viewer"| L["row: Coordination"]
  A["anchor: event, Coordination"] --> L
  L --> RA["Coordination readers: item, task Restricted"]
```

| Rule | |
|---|---|
| Anchor | one feat per graft, named in the declaring `feat.toml` |
| Circle | the anchor record's, copied at insert, followed on move |
| Guest | a Ref: title or Restricted by role, never its key, through the graft's invoker view |
| No copy | nothing of a guest lands in the anchor, the row or the entry |
| Linked from | quiet for a pointing link: a guest's reader who does not read the anchor sees nothing |
| Binding | a link that guards, calls or changes a guest also keeps `bound` circles, read from any |

| | Leaks | Refuses |
|---|---|---|
| E1 | Coordination reads "a Restricted task" | Web does not see it in t-5's Linked from unless it reads Coordination |
| E2a | — | Malik learns nothing: Care's act stays Care's |
| E2b | every member reads that the agenda raises a Restricted task: existence, put there by one who reads both | the title, unless the actor types it as their own words |
| E3 | Web's list shows a Restricted task to those who cannot read Brand | Brand does not see Web's filing |

Its cost: a guest's readers do not learn of pointing links to their
record. That is the point, since the link is the anchor's record; binding
links, which change the guest, are always shown to it.

## Writing and consent

```mermaid
flowchart BT
  P["pointing: power in anchor + read of guest"] --> B["binding: + power in each bound guest"]
```

| | Make | Remove | Far side consents |
|---|---|---|---|
| Root (main) | power over the attached record's circle | same | never |
| B every side | unsaid | unsaid | never, yet its readers see it |
| C actor's | power wherever the actor sits | unclear | never |
| D anchored | pointing: power over the anchor's circle, and read of each guest; binding: and power over each bound guest's | anchor's power; a bound guest's for a binding link | binding links only, by the power check |

Binding is mechanical, read from the graft: a guard on a guest's op, a
call of a guest's published write, or an `on` that changes a guest's
state. event-task points (its only guard is on the event's own op).
event-motion binds: a motion tabled at an event and closed that day is
refused below the event's quorum (event-membership-motion's guard), so
Coordination tabling the assembly's motion can gate the assembly's close
by Coordination's turnout. Under D that tabling needs power in the
assembly too. A task two projects share is two links, each anchored
on its project and made by that circle's power: consent is structural.

A refusal for an unreadable guest reads exactly as one for a missing
guest, so refusals stop being an existence oracle.

## Lifecycle and the log

No write moves a record's circle today, and none dissolves a circle.
The rules have to hold once they exist.

```mermaid
flowchart BT
  M["anchor moves circle: the feat's write"] --> O["anchored grafts follow through on, same transaction"]
  O --> F["folded: replay moves the rows again"]
```

| Event | Root | B every side | D anchored |
|---|---|---|---|
| Anchor moves | row stays root | every side's copy updated, across every graft holding the feat | anchored grafts follow in the move's transaction |
| Guest moves | nothing | every copy updated | nothing; the Ref resolves live (bound copies follow) |
| Circle dissolves | nothing | every copy | its records move first; dissolution refused while it owns any |
| Erasure | row holds keys and addresses only | same | same; no personal value in a link, and no copied text to erase |
| Entry's circle | payload names the attached record's, row says root: they disagree | needs a list, read by any: the same leak in history | the anchor's; `bound` names the bound guests' |

## Asymmetric grafts and the axioms

Yes, grafts get a direction, but of **ownership**, not of dependency.
A plugin's direction says whose API it writes through; a graft's anchor
says whose circle owns the row. Code reach is unchanged.

```mermaid
flowchart BT
  C["core: circles, Refs, notary"] --> F1["feat: event"]
  C --> F2["feat: task"]
  F1 -->|anchor| G["graft: event-task"]
  F2 -->|guest| G
```

| Axiom | Effect |
|---|---|
| I. Sealing | none on imports; core's Ref guard checks the actor reads each target |
| II. Grafting | a graft reads its feats as equals; one is its anchor; order and placement unchanged; a triple has one anchor and two guests |
| III. Layering | a guest's key reaches the app only through the graft's invoker view |
| IV. Composition | none |
| V. Evolution | a graft's anchor is contract: changing it migrates every row's circle |
| Writes stay home | following a move is the graft's `on` writing its own schema |

## Prior art, as inspiration

| Idea | Where | What it gives cella |
|---|---|---|
| A relation tuple is written on its object, by one who holds a relation to that object | relationship-based access control (Zanzibar and its open descendants) | the anchor owns the link |
| Putting a file in a folder whose rights flow into it needs rights on both | shared-drive models | binding needs both circles |
| A hard link needs write on the directory, not the file; the link count leaks | Unix | Linked from is quiet |
| No write down: high data must not be copied to a wider-read place | lattice models | no copy of a guest |

## Recommendation

1. Adopt **D, the anchored link**, and drop the root rule. Each graft
   names its anchor; default the declaring feat, since it already
   extends the others.
2. Land the parked event stream on D: keep its circle triggers, drop the
   item's copy of a guest's title and `named`, refuse an unreadable
   guest as a missing one, and declare event-motion binding.
3. Make Linked from quiet for pointing roles. This changes built
   behaviour: today it shows every linker as Restricted.
4. Sweep the other grafts' rows from root to anchor in one migration
   rewrite, as no scope is live.

## The architecture diff

```diff
--- a/_corpus/doc/architecture.md
+++ b/_corpus/doc/architecture.md
@@ -264,6 +264,16 @@
   contract, never a slice's `./app`.
 - *enforced* (`feat-check`): core grafts join core feats ([core
   grafts](#core-grafts)).
+- *accepted* (`feat-check`): a graft names one of the feats it joins
+  its anchor, in the `feat.toml` that declares it, and every other it
+  joins is a guest: it reads its feats as equals, and its anchor owns
+  its rows ([anchor and guests](#anchor-and-guests)).
+- *accepted* (`sql-check`, `cella test e2e denial`): a graft's row is
+  its anchor record's circle's, and a binding graft's names each bound
+  guest's circle beside it; no graft's row is the root's by default.
+- *accepted* (`feat-check`): a graft copies nothing of a guest into its
+  anchor, its rows or its entries; a guest is read as the viewer reads
+  it.
 - *accepted* (the registry): a plugin or a graft exists only when all
   its feats are installed. Today the registry refuses, as the shell
   loads, a plugin tying a feat no slice mounts.
@@ -1274,7 +1284,7 @@
 |---|---|---|---|
 | Is | a domain | a heavy joint | a light joint |
 | Holds | its records | its relationship's schema, commands, rules and state | no memory |
-| Direction | — | none: it joins its feats as equals | from an owner to a host |
+| Direction | — | from its anchor to its guests: it reads its feats as equals, and its anchor owns its rows | from an owner to a host |
 | Named | by its record | by its feats, in alphabetical order | owner-host |
 | Exists | once installed | only while all its feats are installed | only while all its feats are installed |
 
@@ -1349,6 +1359,27 @@
 | Migrations | In tree order: core, then feats, then grafts from pairs up ([migrations](#migrations)). |
 | One joint per pair | Where a plugin and a graft would share a name, the graft holds the tie, as `expense-file` does. |
 
+### Anchor and guests
+
+A link is owned by the record that holds it: a Ref by the record that
+stores it, a graft's row by its **anchor**, the record of the feat the
+graft names its anchor, on whose page the link is made and over whose
+circle the power and enabling guards judge its write. Every other
+record it joins is a **guest**. The anchor is one feat for the graft,
+named once in the `feat.toml` that declares it; a graft's code still
+reads its feats as equals, so the anchor changes no import.
+
+| | |
+|---|---|
+| Its circle | The row keeps its anchor record's circle, copied as it is made. A write that moves a record to another circle publishes the move, and every graft anchored on its feat, or binding it, follows it through `on`, in its transaction, folded. A guest it only points at changes no row as it moves. |
+| What it shows | The row reads as its anchor's circle reads. A guest shows as a Ref does, resolved as the viewer: where its reader does not read it, by its role alone, never its id, its kind or its title. The app reads a graft's rows through its invoker view, which shows a guest's key only where its reader reads the guest. |
+| No copy | A graft copies nothing of a guest into its anchor, its rows or its entries: a title or a figure is read as the viewer reads it. What the actor writes in their own words is theirs. |
+| Pointing | A graft that changes nothing of a guest points at it. Its write needs the graft's power over the anchor's circle, and its actor reads each guest: one they do not read is refused as one that does not exist is, with the same reason. Its role is quiet in the guest's Linked from ([references](#references)). |
+| Binding | A graft that guards one of a guest's ops, calls one of its published writes or reacts by changing its state binds it, which `feat-check` reads from its guards, calls and `on`. Its write names each bound guest's circle, `bound`, and needs the graft's power over each, so every circle it binds consents; its row reads where its anchor's circle or a bound one does, and shows in the guest's Linked from. |
+| Removing | The anchor's power removes a link, and a bound guest's power one that binds it. |
+| The log | A link's entry is its anchor's: its payload's `circle` the anchor's, its `bound` the bound guests'. |
+| Both sides | A relation each side keeps, as a task two projects share, is two links, each anchored on its own side and made by its own power. |
+
 ### Grafts in the system
 
 Grafts carry the analytics joins, and the joins that must hold data or
@@ -2520,6 +2551,15 @@
   shows by its title and links to its page, and one they do not shows
   as restricted, by its role alone, never its id, its kind or its
   title.
+- *accepted* (the index at run time; `cella test e2e refs`): **A Ref
+  is stored only by an actor who reads what it points at.** An entry
+  storing a Ref to a record its actor does not read is refused as one
+  to a record that does not exist is, with the same reason.
+- *accepted* (`cella test e2e refs`): **A link's existence is its
+  holder's.** A role is quiet unless its slice declares it binding: a
+  record's Linked from leaves out a record linking to it in a quiet
+  role that its reader does not read, and shows one in a binding role
+  as restricted.
 
 Every record's overview ends its panels with **Linked from**, the
 records whose Refs point at it, each by its collection's icon and
@@ -2627,7 +2667,8 @@
 (`membership-motion`), so a feat's name has no hyphen. Most grafts join two
 feats; a graft may join more where the relationship needs it, but avoid it
 where two-way grafts will do. The feat that extends the others declares it
-in its `feat.toml`. A graft has no pages of its own.
+in its `feat.toml`, and names its anchor there ([anchor and
+guests](#anchor-and-guests)). A graft has no pages of its own.
 
 A graft sits at the lowest node that holds every feat it joins: with
 every feat flat in its app's `feats/`, that is the app's `grafts/`. A
@@ -2944,7 +2985,8 @@
   members approved it is the `motion-returns` graft's, and that the
   year's books are closed `account-returns`'s.
 - An actor holds a power by a mandate covering the record's owning
-  circle: one guard on every action with a power, core's graft
+  circle, and a binding graft's write by one covering each circle its
+  payload names in `bound`: one guard on every action with a power, core's graft
   `circle-person`'s (`circle_person.empowered`), since who may act is
   core's to say ([circles are core](#circles-are-core)); whether a
   scope covers a circle is core's rule (`circle.covers`), and no slice
@@ -3022,10 +3064,12 @@
 parts within its feat, a project's milestones, a meeting's agenda, a
 motion's stances, actions and messages, a document's updates, versions,
 comments and adoptions and a bill's lines, are in its circle: the feat's
-trigger copies it into each as it is made. A graft's row is the root's
-unless its write names a circle; the circle a graft's write names in its
-payload for the guards, that of the feat's record it attaches to, as
-its handler reads it, the row does not keep. No row's circle is read
+trigger copies it into each as it is made. A graft's row is its anchor
+record's circle's, the circle its write names in its payload for the
+guards, as its handler reads it, which the row keeps as it is made and
+follows as the anchor moves; a binding graft's row keeps each bound
+guest's circle beside it, `bound`, and reads where any of them is read
+([anchor and guests](#anchor-and-guests)). No row's circle is read
 live from another feat's record or from an author's seats. A table its migrations fill,
 the same in every scope, such as `motion.cites` or `account.rubric`, is
 a registry and names none: it is commented `'registry: why'`.
```

A proposal against main's `_corpus/doc/architecture.md`, not applied.
Reading follows from it: core's `circle` policy, unchanged for a
pointing graft, gains the `bound` term for a binding one.

## Found on the way

| Where | What | Under D |
|---|---|---|
| main, `meeting-motion` `table` | the handler reads the motion's title inside the write's transaction, which reads the whole, and copies it into the item and the entry (`named`), with no check that the actor reads the motion; the row is the assembly's | refused copy; Ref guard |
| parked, `event_task.legible` (and event-proposal's, event-motion's) | the refusal names the unreadable task's circle | same reason as a missing task |
| parked, event-* triggers | set the row's circle to the event's on insert and update, against main's "the row does not keep" | the rule D writes down |
| parked, event-motion + event-membership-motion | any circle's agenda can gate another circle's motion by its own quorum | binding: power in both |
| main, graft docs | each says "the root's … unless the write that makes it names another", while the guards already judge the attached record's circle | one circle, the anchor's |

## The decision

**Question:** whose circle owns a link between two circles' records,
and who may read and make it?

| Option | Tradeoffs | Prompt |
|---|---|---|
| **Anchored link (my pick)** | one circle per row, analytics and policies unchanged; no copy of guest content; pointing vs binding consent; Linked from turns quiet for pointing links, a change to built behaviour; every graft names an anchor | "Rule D: each graft names its anchor, its row follows the anchor's circle, guests resolve as the viewer and are never copied, binding links need power in each bound circle. Apply the architecture diff in the cross-circle memo, then land meeting-as-event on it." |
| **Every side** | nobody loses a link on their side; leaks keys, titles and confidential acts to the far side; multi-circle rows touch the policy, guards and analytics; moves fan out | "Rule B: a graft row keeps one circle per side and reads from any, the other side Restricted; write the multi-circle policy and guard changes first." |
| **Root, kept** | no change; leaks every link to every member and refuses non-member participants; the parked stream's triggers are reverted | "Keep the root rule: revert the event-* circle triggers and find another fix for the review's findings." |
