+++
title = "Cross-circle links"
updated = 2026-12-16
+++

# Cross-circle links

> **Superseded** on 15 Dec by the ruling that a graft's permissions come from the records it links, and it reads its feats only through their published queries ([permission propagation](../../_corpus/doc/architecture/grafts.md#permission-propagation)); what follows stays as written.

**Verdict: a link reads through its anchor.** A graft's row is no
record: it keeps no circle of its own, and reads exactly where the
record its key names, its anchor, reads. Core makes that policy, as it
makes every table's today, so nothing is copied and nothing follows a
move. This replaces the first pass's model D, which copied the anchor's
circle into the row and followed it on every move: that copy came from
house style, and the reason behind the style is gone since circles are
core.

The questions, from the operator on 8 Dec: why copy a circle and move it
when the row can reference the anchor by id; what "never read live"
means; and, since circles are core, whether a link's circle is core's to
say.

## How it works today

Circles are core: `apps/org/core/feats/circle`, never a feat of
`feats/` (`_corpus/doc/architecture.md:2340` on main). Who may act and
who may read are core's, and no slice judges either again. Code paths
below are on origin/main under `apps/org/core/` unless they say
otherwise.

```mermaid
flowchart BT
  CORE["core: circles, mandates, the policy 'circle', the Ref index, the notary"] --> FE["feat: meeting (row: circle = coordination)"]
  CORE --> FT["feat: motion (row: circle = ag)"]
  FE --> G["graft: meeting-motion (row: circle = ag, always)"]
  FT --> G
```

| Term | What it is today, on main |
|---|---|
| A row's circle | Every feat and graft table has `circle text NOT NULL DEFAULT circle.assembly()`, a key into `circle.circle` (`architecture.md:3010`). A record's parts copy their record's circle by the feat's trigger. |
| A read | `circle.scoped`, an event trigger, puts every new table under row-level security and gives it the policy `circle`: `circle = ANY ((SELECT circle.reads(…)))`, the circles the reader's mandates for `read` cover (`feats/circle/sql/009-reads.sql:57-84`). The array is asked once per statement, not per row (`architecture.md:4327`). |
| A write | Two core guards judge the circle the payload names: `circle_person.empowered`, the power (`grafts/circle-person/sql/002-authority.sql:386`), and `circle.enabling`, the feature (`feats/circle/sql/014-enabled.sql:111`). For body saves and comments core already reads the circle from the record itself, by the registry `circle_person.owning` (`002-authority.sql:328-367`). |
| A graft | A junction of keys into each feat it joins, no foreign key across (`meeting_motion.tabled`: `circle, item, meeting, motion`). Every graft table on main defaults to the assembly and no handler writes its `circle`. |
| A Ref | A typed pointer, `tasks/t-3`, stored on a record by naming it in an entry's `refs`. Core keeps the index, `cella.ref`, written by the log alone (`notary/sql/021-refs.sql:103`). Only documents' embeds use it today. |
| Restricted | How a Ref shows a record its reader does not read: by its role's words alone, never its id, kind or title (`architecture.md` "References"). |
| The log | Every reader reads each entry's op, actor and date (`notary/sql/004-reader.sql:224`), and the ids of the records it touches (`cella.records`, `:259`). `cella.disclosed` opens a whole payload to any signed-in reader where it commits to no one else's personal value (`:245`). |

Two facts the first pass missed:

- **Lanterne reads almost everything.** It keeps open books, so every
  member reads every circle (`apps/org/fixtures/lanterne/motion.toml:423`), and
  its participants read the assembly too (`:419`), so Inès, in Web and
  no member, reads every root-owned row. The stakes below are a
  closed-books coop's.
- **Ids and links are public by the log.** A graft's entry names both
  ends' ids, which `cella.records` shows every reader, and trust.md
  treats ids as no secret (`_corpus/doc/trust.md:363-365`). A link's
  row policy hides its content and where it shows, not that it exists.

### The rule, and where it came from

`architecture.md:3027`: "No row's circle is read live from another
feat's record or from an author's seats." It came from the scoping
study of 1 Nov (`_corpus/review/2026-11-02/scoping.md`, commit
`11ead6cdd`), landed on 4 Nov (`f9916e5ed`) about records, and was
widened to every row on 25 Nov (`2496a9dad`) with no reason given.

| Half | The study's reason | Holds? |
|---|---|---|
| Never from an author's seats | "It says *who*, not *what for*": Brand's lead could approve whatever Camille spends for Web | Yes: ownership must not follow a person |
| Never from another feat's record | "A live link would put the most common guard in a four-way graft" (`circle-expense-membership-project`), and an expense with no project would have no circle | For a record, yes: its circle is its own fact, and may part from what it was filed under. For a link, no: the four-way graft is gone since circles are core, and a link has no circle of its own to part from |

## The question

```mermaid
flowchart LR
  E["meeting item, Coordination"] --- L(("link")) --- T["task t-5, Web"]
```

A link joins records of two circles. Where does it show, who may make
it, and what happens when either end moves?

| Term | Meaning |
|---|---|
| Anchor | The record the link is an attribute of: the one its row's key names (`project_task.filing`'s task, `meeting_motion.tabled`'s item) |
| Guest | Every other record the link names |
| Pointing | A link that changes nothing of its guest |
| Binding | A link a guard on the guest's op reads, or whose `on` changes the guest |

## The candidates

```mermaid
flowchart BT
  A["anchor: meeting item"] -->|"a: copied at insert, followed on move"| RA["row.circle"]
  A -->|"b: looked up by id, as the viewer"| RB["row.item"]
  A -->|"c: a Ref stored on the anchor"| RC["cella.ref"]
```

| | Model | Reads where |
|---|---|---|
| a | Copy and follow (first pass, D) | the anchor's circle reads; the row copies it at insert, and an `on` per graft follows each move |
| b | Through the anchor | the anchor reads: `EXISTS (SELECT FROM <anchor table> a WHERE a.id = <key>)`, under the anchor's own policies |
| c | A Ref | from the anchor, as (b); from the guest, in its Linked from, as Restricted |
| d | Every end | every record it joins reads: what the graft drivers' inner joins already give the app today |

## Across the examples

A closed-books coop shaped as Lanterne. E3 and E4 run on main; E1 and
E2 on the parked event stream.

```mermaid
flowchart BT
  L["E2: Care's event raises Web's t-12"] --> AB["a, b: Care's readers"]
  L --> C["c: and Web's, as Restricted"]
  L --> D["d: only Care's who read Web"]
```

| | E1: Coordination's event raises Web's t-5 | E2: Care's event raises Web's t-12, on a member's workload | E3: Coordination tables the assembly's m-7, closed that day | E4: Brand's t-40 filed under Web's `clairval-site` |
|---|---|---|---|---|
| main | every assembly reader reads the row; analytics show it as the assembly's | Care's act shows in the assembly's reports | the item copies m-7's title into Coordination's agenda and the entry (`named`), unchecked; parked: Coordination's turnout can refuse m-7's close | the row is the assembly's; the filing is judged over Brand alone |
| a | Coordination's readers; t-5 Restricted to those not in Web | Care's readers only | Coordination's readers; quorum: binds m-7 | Brand's readers; a move of t-40 rewrites the row |
| b | as (a) | as (a) | as (a) | as (a); a move rewrites nothing |
| c | as (b); t-5's Linked from shows "Restricted · raises it" to Web | Yusuf and Thomas (Web, not Care) learn some unreadable record raised t-12 | m-7 shows "Restricted · tabled at" to members not in Coordination | `clairval-site` shows a Restricted filing |
| d | readers of both only: Coordination's other leads lose their own agenda's link | Léa, Amina, Inès | readers of both | readers of both |

| | a: copy | b: through | c: Ref | d: every end |
|---|---|---|---|---|
| Make, remove | power over the anchor's circle | power over the anchor's circle | the anchor's own write | power in every end's circle |
| A move | every anchored graft follows, folded | nothing | nothing | nothing |
| The log | the entry, then a follow per graft per move | the entry | the entry's `refs` | the entry |
| Page of 10 (Postgres 17, scratch) | 0.08 ms | 0.07 ms, a key probe per row | an index probe | a probe per end |
| 200 000 rows | 19.9 ms | 20.1 ms, one hash of readable anchors | — | — |
| Policy | core's `circle`, unchanged | one new core-made shape, `anchor` | none | a new shape per end |
| Analytics, lens | the row's column | the view joins the anchor | the index has no contract: the join is lost | joins every end |
| Fits | every graft, with follow code | every graft | links of keys alone, no guard | no one: it hides a circle's own links |

Scratch measure: 20 000 anchors, 200 000 links, a tenth readable,
`EXPLAIN ANALYZE` as a role under forced row-level security. Erasure is
alike in all four: a link holds keys alone.

(a) and (b) read the same rows; they differ in what they store. (b)
stores nothing it can derive, costs the same, and moves for free; it is
also exact where the anchor reads by a policy of its own, as a personal
record does, where (a) reads by circle. (c) is (b) plus the guest's
Linked from; it fits a pair of keys, not a link that holds state or a
guard.

## The pick: through the anchor

```mermaid
flowchart BT
  C["core: circle.anchored makes the policy 'anchor'; circle_person.owning reads the anchor's circle"] --> G["graft row: anchor key, guest keys, no circle"]
  G --> R["reads exactly where its anchor reads"]
  G --> W["written with power over the anchor's circle, the guest read by the actor"]
```

| Rule | |
|---|---|
| Anchor | the record the row's key names; a compound key names it in `feat.toml` |
| Reading | core makes the policy `anchor` from the graft's migration naming the anchor's table and key; the row keeps no circle |
| Making | power over the anchor's circle, read from the anchor by `circle_person.owning`; the actor reads every guest, and an unread one is refused as a missing one is |
| Guests | resolved as the viewer, title or Restricted; nothing of a guest copied into the row, the anchor or the entry |
| Binding | needs power over the guest's circle, unless what reads it counts only links anchored there: a motion's quorum counts only events of its own circle |
| A record's circle | its own, set as it is made, never read live from another feat's record or from its author's seats |
| Refs | already read through their anchor; Linked from stays as built, since the log shows the link anyway |
| A graft's records | a ballot or a capital line keeps its own circle, as a feat's record does |

The answers, plainly:

1. **Copy then move?** No. Reference by id. The copy was house style,
   and the style's reason was about records.
2. **"Never read live"?** Two rules in one sentence. A record's circle
   is never read from another record nor from its author: keep it, with
   its reasons written down. A link is no record, and reads through its
   anchor, live.
3. **Circles are core?** Yes, so a link's reading is core's. One
   declaration per graft; core makes the policy, as `circle.scoped`
   does, and core's guards read the anchor's circle.

## Where the first pass was wrong

```mermaid
flowchart LR
  F["first pass: copy the circle, a bound list, Linked from quiet"] --> N["now: look the anchor up, scope the one guard, Linked from as built"]
```

| Claim | Why it was wrong |
|---|---|
| Copy the anchor's circle, follow it through `on` | house style with no argument; costs a follow per graft per move, for reads (b) gives for nothing |
| A `bound` list of circles, read from any | heavier than the one case needs; the quorum guard counts only the motion's own circle instead |
| Linked from turns quiet | hides what the log shows every reader; a change to built behaviour for nothing |
| Leak tables of keys and existence | ignored open books and that the log shows every reader the ids an entry touches |
| A non-member worker is refused the root's rows | wrong in Lanterne: its participants read the assembly (`motion.toml:419`) |
| Each graft names its anchor in `feat.toml` | the row's key names it already |

The laptop's concession was right that reference works and moves free.
It was wrong that a graft may write the policy itself: sql-check's known
patterns allow `EXISTS` over a slice's own table only
(`architecture.md:2829`), so it needs a core-made shape, which "circles
are core" asks for anyway. And splitting the rule as "wrong for grafts,
which exist to read their feats" misses why: not that grafts may read
feats, but that a link has no owner of its own.

## Found on the way

| Where (origin/main unless parked) | What |
|---|---|
| `apps/org/grafts/meeting-motion/ts/src/handlers/table.ts:18-26` | reads the motion's title in the write's transaction, which reads the whole, copies it into Coordination's item and the entry's `named`, with no check that the actor reads the motion; `cella.disclosed` then opens `named` to any signed-in reader |
| `apps/org/grafts/meeting-motion/sql/analytics.sql` | `tablings` is `scoped by circle` over a column that is always `ag`: every tabling shows in the assembly's reports |
| parked `apps/org/grafts/event-membership-motion/sql/001-event-membership-motion.sql:19-34` | `quorate` gates a motion's close by any event's quorum that tables it that day, whatever the event's circle |
| parked `apps/org/grafts/event-task/sql/001-event-task.sql:47` | `legible`'s refusal names the unread task's circle and the actor's address |
| parked `…/event-task/sql/001-event-task.sql:33` | copies the event's circle into the row, against main's "the row does not keep" |
| `apps/org/core/notary/sql/004-reader.sql:245` vs `_corpus/doc/trust.md:366` | trust.md opens an entry "to the person every commitment in it is about"; the code opens one with no commitments to every signed-in reader, and to a holder of its power over any circle |

## The architecture diff

Against main's `_corpus/doc/architecture.md`, made with `diff -u` on a
copy; not applied.

```diff
--- a/_corpus/doc/architecture.md
+++ b/_corpus/doc/architecture.md
@@ -264,6 +264,16 @@
   contract, never a slice's `./app`.
 - *enforced* (`feat-check`): core grafts join core feats ([core
   grafts](#core-grafts)).
+- *accepted* (`sql-check`, `cella test e2e denial`): **A link reads
+  through its anchor.** A graft's row that links records names no
+  circle of its own: it reads exactly where its anchor, the record its
+  key names, reads, by the policy core makes, `anchor`; nothing of a
+  guest is copied into it, its anchor or its entry
+  ([anchors](#anchors)).
+- *accepted* (the guards): a link's write is judged over its anchor's
+  circle, read from the anchor; a link that binds a guest needs power
+  over the guest's circle, unless what reads it counts only links
+  anchored in the guest's own circle ([anchors](#anchors)).
 - *accepted* (the registry): a plugin or a graft exists only when all
   its feats are installed. Today the registry refuses, as the shell
   loads, a plugin tying a feat no slice mounts.
@@ -296,9 +306,10 @@
   the same transaction as the write that triggered it. Today every
   effect runs after that write commits, its calls each a write of its
   own.
-- *proposed* (`sql-check`): a motion decided at an event is refused
-  where the event is below its circle's quorum; holding an event never
-  needs one.
+- *proposed* (`sql-check`): a motion decided at an event of its own
+  circle is refused where the event is below that circle's quorum; an
+  event of another circle, where it is only discussed, gates nothing,
+  and holding an event never needs one.
 - *proposed* (review): a plugin that needs memory is promoted to a
   graft, in its own commit.
 - *proposed* (`cella test`): each graft and plugin is tested with
@@ -1274,7 +1285,7 @@
 |---|---|---|---|
 | Is | a domain | a heavy joint | a light joint |
 | Holds | its records | its relationship's schema, commands, rules and state | no memory |
-| Direction | — | none: it joins its feats as equals | from an owner to a host |
+| Direction | — | none in code: it joins its feats as equals; its rows read through their anchor ([anchors](#anchors)) | from an owner to a host |
 | Named | by its record | by its feats, in alphabetical order | owner-host |
 | Exists | once installed | only while all its feats are installed | only while all its feats are installed |
 
@@ -1349,6 +1360,24 @@
 | Migrations | In tree order: core, then feats, then grafts from pairs up ([migrations](#migrations)). |
 | One joint per pair | Where a plugin and a graft would share a name, the graft holds the tie, as `expense-file` does. |
 
+### Anchors
+
+A graft's row is a **link**, a fact about records of the feats it
+joins and no record of its own. The record its key names is its
+**anchor**, the one the link is an attribute of: a filing's task, an
+agenda item's meeting, a billing's invoice. Every other record it names
+is a **guest**. A graft whose key is compound names its anchor in the
+`feat.toml` that declares it.
+
+| | |
+|---|---|
+| Reading | The row reads exactly where its anchor reads. Core makes its policy, `anchor`, as the graft's migration names the anchor's table and the row's key into it (`circle.anchored`): `EXISTS (SELECT FROM <anchor table> a WHERE a.id = <key>)`, read under the anchor's own policies. The row keeps no circle, so a move of its anchor or of a guest changes no row, and a fold replays nothing for it. |
+| Guests | A guest shows as a Ref does, resolved as the viewer: by its title where they read it, as restricted where they do not ([references](#references)). Nothing of a guest is copied into the row, the anchor or the entry. |
+| Making | A link's write needs the graft's power over the anchor's circle, which the guards read from the anchor (`circle_person.owning`), never from the payload; and its actor reads each guest, one they do not read refused as one that does not exist is, with the same reason. |
+| Binding | A link binds a guest where a guard on the guest's op reads it or its `on` changes the guest. Making it needs power over the guest's circle too, unless what reads it counts only links anchored in the guest's own circle, as a motion's quorum counts only events of its own. A link that binds nothing points. |
+| Views | A view or a select that shows a link's `circle`, an analytical contract's or the lens's, reads its anchor's. |
+| Records | A graft table whose rows are records of its own, a ballot or a capital line, names its owning circle as a feat's does ([SQL](#sql)). |
+
 ### Grafts in the system
 
 Grafts carry the analytics joins, and the joins that must hold data or
@@ -2520,6 +2549,10 @@
   shows by its title and links to its page, and one they do not shows
   as restricted, by its role alone, never its id, its kind or its
   title.
+- *accepted* (the index at run time; `cella test e2e refs`): **A Ref
+  is stored only by an actor who reads what it points at.** An entry
+  storing a Ref to a record its actor does not read is refused as one
+  to a record that does not exist is, with the same reason.
 
 Every record's overview ends its panels with **Linked from**, the
 records whose Refs point at it, each by its collection's icon and
@@ -2811,7 +2844,9 @@
 
 - **Every table is under row-level security, enabled and forced, as it
   is made.** Core's circles do it (`circle.scoped`): a table that names
-  its owning circle takes the policy `circle`; a registry, which names
+  its owning circle takes the policy `circle`; a graft's link table,
+  which names none, takes `anchor`, as its migration names its anchor
+  (`circle.anchored`, [anchors](#anchors)); a registry, which names
   none and holds the same rows in every scope, takes `registry`, which
   every reader reads; the guards role reads the whole of each. A slice
   never disables nor unforces it.
@@ -2954,9 +2989,8 @@
   circle's (`circle.enabling`), since what a circle enables is core's
   to say as who may act is; it judges each feat the op concerns, a
   graft's every one it joins, in the circle its payload names, which
-  every such write names, its record's, a graft's the circle of the
-  feat's record it attaches to, which is also the circle the power
-  guard judges it over; it refuses a write naming none unless its feat
+  every such write names, its record's, a link's its anchor's, read from
+  the anchor, which is also the circle the power guard judges it over; it refuses a write naming none unless its feat
   registers its op the root's by design (`circle.rootward`), and
   refuses neither core's writes nor the motion feat's own
   ([features](../../apps/org/core/feats/circle/index.md#features)).
@@ -3007,8 +3041,9 @@
 | a feat's schema | its own schema; the schemas of the feats it nests in; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |
 | a graft's schema | its own schema; the schemas of the feats it joins and of the feats they nest in; the schemas of its lower-order grafts, found by name; `cella.*`; core's circles, `circle.*`; core's people, `person.*`; the policy register but its wording; core's grafts, `circle_policy.*`; the catalog |
 
-Every record names its **owning circle**: each table of a feat or a graft
-has a `circle` column, text, never null, a foreign key into core's
+Every record names its **owning circle**: each table of a feat, and each
+of a graft but a link's, which reads through its anchor
+([anchors](#anchors)), has a `circle` column, text, never null, a foreign key into core's
 circle table, `circle text NOT NULL DEFAULT circle.assembly() REFERENCES
 circle.circle`. Data is scoped by circle, as in an ERP: a record that is
 a circle's work names that circle, as a project names the circle that
@@ -3022,14 +3057,16 @@
 parts within its feat, a project's milestones, a meeting's agenda, a
 motion's stances, actions and messages, a document's updates, versions,
 comments and adoptions and a bill's lines, are in its circle: the feat's
-trigger copies it into each as it is made. A graft's row is the root's
-unless its write names a circle; the circle a graft's write names in its
-payload for the guards, that of the feat's record it attaches to, as
-its handler reads it, the row does not keep. No row's circle is read
-live from another feat's record or from an author's seats. A table its migrations fill,
+trigger copies it into each as it is made. A record's circle is its own,
+set as it is made: never read live from another feat's record, since
+where a record belongs may part from what it was filed under, as an
+expense filed under Web's project starts in Web and may move; nor from
+its author's seats, since ownership says what a record is for, never
+who made it. A link is no record: it reads through its anchor, live
+([anchors](#anchors)). A table its migrations fill,
 the same in every scope, such as `motion.cites` or `account.rubric`, is
 a registry and names none: it is commented `'registry: why'`.
-`feat-check` refuses a table that is neither.
+`feat-check` refuses a table that is none of these.
 
 A graft's schema holds the junction, with keys into each feat's tables; no
 foreign key crosses a feat, and the keys out of a schema are a
```

What lands with it: core's `circle.anchored`, sql-check's `anchor`
shape, `circle_person.owning` rows for every link op, every link table's
`circle` dropped in place (no scope is live), meeting-motion's copy
removed, the parked quorum guard scoped to its motion's circle.

## The decision

**Question:** where does a link between two circles' records live, and
who reads it?

| Option | Tradeoffs | Prompt |
|---|---|---|
| **Through the anchor (my pick)** | stores nothing it can derive; moves free; reads exact; same measured cost; one new core-made policy shape; views join the anchor for `circle` | "Links read through their anchor: apply the cross-circle memo's architecture diff, then build `circle.anchored` and drop every link table's circle." |
| **Copy and follow** | core's one policy unchanged; every graft keeps a trigger and an `on` per movable anchor, folded; drift where one is missed | "Links copy their anchor's circle and follow its moves: keep the event stream's triggers and add a follow to every graft." |
| **Root, kept** | no change; every link shows as the assembly's, and meeting-motion's copy stays | "Keep the root rule and fix only meeting-motion's copy." |
