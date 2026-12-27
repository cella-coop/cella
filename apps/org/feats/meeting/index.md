+++
title = "Meeting"
updated = 2026-12-26
+++

Circles meeting: when and where, what is on the agenda, and whether the
meeting was held. A meeting belongs to a circle, named by its id with no
foreign key, as a project names its circle; who is expected and who came
are the grafts' (`meeting-membership`, `meeting-membership`), the
motions an agenda tables `meeting-motion`'s, and the minutes, a
document, `document-meeting`'s.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| meeting | `id`, `circle`, `title`, `at`, `place`, `link?`, `scheduled?`, `status`, `settled?`, `minuted?` | `id` is the circle and the day; `at` the scope's wall-clock time |
| item | `id`, `meeting`, `pos`, `title`, `presenter`, `minutes?` | an item of the agenda; `minutes` its length |

## Lifecycle

| Thing | States |
|---|---|
| meeting | scheduled → held, or cancelled; its minutes begun on `minuted` |
| item | on the agenda while the meeting is scheduled; fixed once it is held |

A meeting's statuses are its lifecycle, declared in
`shared/models/status.ts` with `lifecycle` from core's models library
([lifecycles](../../../../_corpus/doc/architecture/record-changes.md#lifecycles)), as
bill's are: scheduled, held and cancelled, and two moves,
`meeting:meeting:hold` from scheduled to held and
`meeting:meeting:cancel` from scheduled to cancelled, each stamping
`settled` with the write's day. Scheduling makes a meeting, scheduled,
its column's `DEFAULT`, and is no move; no status is edited in place.
Its rules, its SQL and its evolve's settling come from it: `cella check
feats` holds its states equal to `meeting.meeting`'s CHECK, its
conformance test holds that CHECK and its trigger's moves to it, and
the UI kit draws it as the `status` kind
([statuses](../../core/libs/ui/index.md#statuses)): scheduled unstarted, held
completed, cancelled cancelled, wherever a meeting's status is shown, a
document's card of it too.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/meeting/schedule` | confluent | each item alone | a fact; a second meeting of a circle on one day is numbered |
| `POST /api/meeting/item.add`, `.move`, `.remove` | confluent | each item alone | an item's place is its own register; fixed by the hold |
| `POST /api/meeting/hold` | ordered | each item alone | held or cancelled, never both; it fixes the agenda and who came |
| `POST /api/meeting/cancel` | ordered | each item alone | as hold |
| `POST /api/meeting/minute` | confluent | each item alone | idempotent: the first day stands |
| `meeting:body:save` | confluent | all or nothing | its body's save, the whole merged snapshot ([body](#body)) |

- **schedule** puts a meeting of a circle, named by its id, at a day and
  time, in a place, online or both; a circle named by anything but the
  id of one there is, its name among them, is refused, `no circle <it>:
  a meeting names its circle by its id`.
- **item.add** appends an item to the agenda; **item.move** moves one to
  an index of the agenda as its mover read it, its position becoming the
  midpoint of its new neighbours', so a move changes only its own row and
  two moves of different items commute; **item.remove** drops one. A
  graft that ties an item to something of its own, as a motion it
  tables, runs `adding` in its own write.
- **hold** and **cancel** settle a scheduled meeting on the verdict date;
  whichever settles first stands. Holding fixes the agenda, and who came,
  which `meeting-membership`'s trigger refuses after it. No meeting is held
  before its day.
- **minute** records the day the minutes were begun; `document-meeting`
  replaces it with the write that also starts the minutes' document.

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: meetings scheduled, items added, moved or
removed, meetings held, cancelled or minuted are each their own, so a
call applies every one it can; a call of body saves stands or falls
whole, as every record's body's does. A call of several is one entry,
signed once; a call of one is the entry it always was. Its api names
the writes by their verbs, `schedule`, `hold`, `cancel`, `minute` and
`saveBody`, and an item's by its verb and the entity, `addItem`,
`moveItem` and `removeItem`. The collection's actions are `plural`
(`@cella/org-db`): a form's post calls its command with one item and
answers its write's outcome, and a post of `items` calls it once with
them all. Its read of meetings by id, `meeting`, takes the ids it reads
and answers each meeting found, in their order, with its agenda, every
agenda read in one query; `agenda` takes the meetings and answers each
one's items, in their order.

Its forms declare their fields beside their readers, in
`server/api/forms.ts` and `body.ts`, and a command's flags, and its
body in the description, are those fields ([rest](../../../../_corpus/doc/architecture/shells.md#rest)): a meeting's
`circle`, `title`, `day` (a date) and `time`, each required, `place`
and `link`; an agenda item's `title`, required, `presenter` and
`minutes` (a number), which meeting-motion's tabling reads by
`forms.added` beside its motion; a move's `item` and `to`, the index
it lands at, each a number and required; a removal's `item`, required;
a body's save, core body's `saved`; and holding, cancelling and
minuting none, their record the meeting. So `cella meeting schedule
--help` lists them, and a flag or a field none declares is refused
before anything is signed.

## Public

The ops other slices guard on, run or react to, marked public in its
slice's `public`, each request fingerprinted in `apps/org/public.json`
so it only expands (`cella check public`): `meeting:item:add`, `meeting:item:move`, `meeting:item:remove` and `meeting:meeting:minute`.

## Powers

| Action | Power or check | Lanterne |
|---|---|---|
| schedule, cancel | `schedule-meeting` | a circle's lead, the manager for any circle |
| item.add, .move, .remove | `discuss`, held in the meeting's circle | the circle's members |
| hold, minute | `keep-minutes` | a circle's secretary or its lead |

`002-powers.sql` registers the powers; the membership feat checks the actor
holds them and `meeting-membership` that they reach the meeting's
circle; the agenda's writes need `discuss`, granted to the circle's members, which
`meeting_membership.sits` holds to a seat in the meeting's circle.

## Invariants

The meeting feat owns:

- a meeting held or cancelled stays so; only its minutes' day may still
  be set, and a cancelled meeting has none;
- the agenda changes only while its meeting is scheduled;
- a meeting is held on or after its day;
- a meeting is of a circle core holds, and a setting of one too, each by
  a foreign key into core's circle table.

What it does not own: who is
expected and whether the meeting is quorate (`meeting-membership`),
who came (`meeting-membership`), what motion an item tables
(`meeting-motion`) and the minutes' text (`document-meeting`).

## Schema

`meeting` (`server/drivers/pg/`): `meeting.meeting` and `meeting.item`, as in the
entities above. `meeting.moves`, its lifecycle's trigger, refuses an
update setting its status or its day settled outside the lifecycle's
moves, `(OLD.status, NEW.status) NOT IN (('scheduled', 'held'),
('scheduled', 'cancelled'))` as core db's `lifecycleSql` writes it, so
holding or cancelling a meeting settled already is refused, even on the
day it was settled; `meeting.stays_settled` keeps what is no move: a
settled meeting's time, circle, title, place and link fixed, and a
cancelled one never minuted;
`meeting.open_agenda` reads the meeting `FOR SHARE` on every change to
its items and refuses one once it is held, so an edit and a concurrent
hold are serialised, as a time entry and its month's approval are. The
triggers raise SQLSTATE `09000`. The app role may select, insert and
update, and delete items; the guards role, `cella_guards`, may select.

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.
`meeting.meeting.circle` is the circle that meets; its agenda items are
in its circle, which `meeting.in_its_circle` copies into each as it is
made. `meeting.setting` is keyed by its circle.

`meeting:meeting:cancel`, `meeting:meeting:hold`, `meeting:meeting:minute`,
`meeting:item:add`, `meeting:item:move` and `meeting:item:remove` judge
their power over the meeting's own circle, read by
`meeting.owning(jsonb)`, the one the body's save registers, never over a
circle their payload names (`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

An item's presenter names a person, so it is personal data of class
`profile`, erased when asked, its subject the item, since no column
names whose it is, by its id as text, `ref`, which a trigger keeps (`server/drivers/pg/005-personal.sql`): a write commits to it
in the log, and the vault keeps it. A meeting's title, place and link,
and an item's title, are the circle's work and enter the log as they
are.

## Folds

Each action folds by `server/drivers/pg/006-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
a meeting scheduled under the id its entry names, of its circle, at its
time, with its title, place and link, on the entry's day; an item added
under its id at the position its entry gives as its text, since a
payload holds no float, with its title, its
minutes, and its presenter as its commitment, the feat's trigger putting it in its meeting's circle;
an item moved to the position its entry gives, and one removed; a
meeting held or cancelled on its entry's day; and its minutes begun on
the entry's day, keeping their first. The feat's triggers judge each
again as it folds. Each of its actions but a body's save makes one
domain event, which `006-folds.sql` registers at its version
(`cella.lets_version`), and `apps/org/events.json` records.

## Evolve

Its evolve (`shared/models/evolve.ts`) makes a meeting from its
schedule, of its circle, at its time, with its title, place and link,
scheduled on the entry's day, and its agenda from each item added, at
the position its entry gives, its title the one its member signed or,
left blank, the one it took (`named`), its presenter as the commitment
the log keeps, in its meeting's circle; a move sets an item's position,
and a remove drops it, keeping its presenter's commitment, which the
log keeps once the row is gone, each only while its meeting is scheduled; a hold
or a cancel settles a scheduled meeting on the entry's day, by its
lifecycle's step (`status.step`); and the
minutes are begun on the entry's day, keeping their first, never for a
cancelled meeting. An erasure of an item's profile data takes its
presenter's commitment. Evolve refuses what the triggers refuse as the
folds run, an agenda changed or a meeting settled once it is settled
and minutes for a cancelled meeting, and a schedule of a meeting there,
an item added twice and an event on a meeting or an item not there,
which the fold would pass over. Its body, which a body's save folds
apart, and how a circle meets, `meeting.setting`, which no command
writes, it leaves out. It replays a log from the meetings and items its
founding carried, each event upcast from the version its entry was
written at, as the notary stamped it (`$v`), to the latest before
evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded holds it equal to `meeting.meeting` and
`meeting.item`, row for row ([replay
equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
Its handlers run it to make each write they append but a body's save;
the folds stay the replay's engine. Its page runs it too (`intended`):
a hold or a cancel shows the meeting held or cancelled on the day at
once, its activity with it, while the write is under way ([immediate
intent](../../../../_corpus/doc/architecture/code.md#immediate-intent)).

## Circles

A meeting names its circle, its owning circle, by a foreign key into
core's circles, so a meeting of no circle is impossible, and the feat
keeps how each circle meets (`003-circle.sql`, and
in the shell `meeting/circles`, `api/circles.ts` and `app/circles.ts`).
Who is expected, the circle's seats, is `meeting-membership`'s, since
whether a seat counts is core's, as membership says what bars one.
Each write with a power on a meeting, its schedule, hold, cancel and
minutes, names the meeting's circle in its payload, which the membership
feat's guard reads a mandate's scope against
([who may act](../../core/grafts/circle-person/index.md#who-may-act)).

- `meeting.setting`, by circle: its `quorum`, the share of its seats a
  meeting needs present, in percent, and `adopts`, whether its minutes
  bind only once adopted by motion. A circle with no row needs half its
  seats and keeps its minutes as written. Its circle is a foreign key into
  core's circles. The app role and the guards role may select; settings are
  seeded, as nothing writes them yet.
- In the shell, on a meeting's page its circle, linked, and its quorum
  and how its minutes bind; on a circle's, its next meeting, its quorum,
  how its minutes bind and its latest meetings.

Lanterne: the assembly needs half its members and adopts its minutes by
motion, at its next session; coordination needs half its seats and
keeps its minutes as written.

## Body

A meeting keeps a body, its free-form discussion, a Loro snapshot of core body's blocks, saved by `meeting:body:save` (`server/drivers/pg/007-body.sql`). A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`meeting.legible`), and `based` refuses one that did not merge the body it replaces.

## Guards

- `meeting.holds`, on `meeting:meeting:hold`: the write held the meeting
  on the verdict date, which is not before its day.
- `meeting.cancels`, on `meeting:meeting:cancel`: the write cancelled it
  on the verdict date.

A hold, cancel or minutes of a meeting not there, and an item added to
one, are refused by their handlers before the payload is built, in
the guards' words: `no meeting <id>. Name a meeting the coop holds.`; an item moved or removed that
the meeting has not, as `<meeting> has no item <n>`; and what the
triggers and the hold's guard would refuse, in their words too, as
[the handlers](#handlers) say.

Each guard's conditions are meeting's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), the
list above in that order, after the rule that the meeting is there; a
hold's and a cancel's rule that the write moved the meeting on its day
is its lifecycle's (`status.after`). Each guard says its rule's
words, its reason and its fix with the values it read, the meeting by
the id the payload names and the day it meets, so a refusal reads the
same in the preview and from the notary: `meeting ag-2026-10-31 meets
on 2026-10-31, and is not held before its day. Hold it on 2026-10-31
or after.` The driver, `server/drivers/pg/rules.ts`, lists each guard
meeting registers, its two with the columns their rules read and its
body's three `sqlOnly`, and `_tests/conformance.test.ts` (`cella test
conformance meeting`) holds each guard's `WHEN`s equal to its rules
compiled and its `THEN`s to their words, and refusing and allowing as
`decide` does, in the same words, over generated states, and its
lifecycle's SQL to it (`lifecycleUnheld`, `lifecycleDisagreeing`)
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

## Handlers

Each handler takes a list of items and runs them as one call (core db's
`call`), atomic as its label declares, each item's write built alone:

- `schedule` (confluent): the id is `<circle>-<day>`, numbered after a
  dash for a second meeting that day.
- `add`, `move`, `remove` (confluent), and `adding`, one item's add,
  which a graft runs in its own write.
- `hold`, `cancel` (ordered): set the status and the day; the second
  is refused.
- `minute` (confluent), and `minuting`, one meeting's, which a graft
  runs in its own write: the first day stands.

Each item's write loads, decides, evolves and appends, as expense's do
([handlers](../../../../_corpus/doc/architecture/code.md#handlers)). A hold,
a cancel, the minutes and an agenda's add, move and remove load the
meeting the command names, with its agenda, and who writes on what
verdict date, and refuse, before evolve, what the triggers and the
hold's guard would refuse, in their words: a meeting not there, `no
meeting <id>. Name a meeting the coop holds.`; an item the agenda has not, `<meeting> has no item <n>`;
an agenda changed once its meeting is settled, `<id> was <status> on
<day>: its agenda is fixed`; a meeting settled twice, `<id> was
<status> on <day>`; minutes for a cancelled meeting, `<id> was
cancelled: it has no minutes`; and a hold before the meeting's day,
`meeting <id> meets on <day>, and is not held before its day. Hold it
on <day> or after.` Then each reads the
command as the domain event its entry will be, on that date and by the
actor, evolves the meeting by meeting's own evolve, judges what evolve
leaves by meeting's rules, and appends what it changed: the meeting
scheduled, held, cancelled or minuted, an item added, moved or removed.
An add reserves its item's number from `meeting.item`'s sequence and
places it after the agenda's last; a move places its item at the
midpoint of its new neighbours' positions, as the agenda was loaded. A
hold or a cancel applies only where the meeting is still scheduled, its
version, so one over a meeting another write settled since changes no
row and is refused, `<id> moved on since it was read`; an item another
write removed since is refused as one the agenda has not. A schedule
has no meeting to load: the load counts the day's meetings of its
circle, and the append inserts the meeting evolve makes from none,
scheduled on the verdict date. A body's save stays a write of its own.
The guards and triggers still judge each write as the notary settles
it, the authority.

The handlers (`server/handlers/meeting.ts`, and the body's save
in `body.ts`) reach the database only through one port, `Meetings`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection to read what a write names and on
the write's transaction for the rest: to count a day's meetings of a
circle, to reserve an item's number, to load a meeting with its agenda
as evolve holds it and append what evolve changed, and to lock and save
its body. Every write naming a meeting or an item loads it as its
reader first, before its transaction, and refuses one they cannot read
in the words it refuses one not there (`no meeting <id>`, `<meeting>
has no item <n>`), so a refusal never tells that a meeting exists; the
write then loads it again inside its transaction, as it changes it. Its
pg driver, `server/drivers/pg/meetings.ts`, holds
their SQL; the api binds each handler to it
(`server/api/writes.ts`), `adding` and `minuting` among them,
so the shell, `meeting-motion` and `document-meeting` running them in
their own writes, and every write a test calls take no port.

## Shell

A meeting is drawn inside any body by its Ref, `meetings/<id>`
(`server/drivers/pg/008-refs.sql`), as core's card, `Meeting · <id>` over its title
linking to its page: the feat's plug into core's embed socket, its
page's `embed`, declares no block of its own
([embeds](../../../../_corpus/doc/architecture/shells.md#embeds)). A meeting's
minutes open on it.

The `meetings` collection, in Governance, opens as a calendar of the
month by the day each meeting meets (the UI core's calendar layout,
`look.on = 'at'`), each entry tinted by its circle, which the legend
names, its card its place and status; the list, table,
gallery and board by status are a click away in the View
card. A new meeting is scheduled from the New form, its circle a select
of the circles its reader reads, by name, posting the circle's id
(`offered`, the collection's `about`). A meeting's page,
its header's crumb its id, has two tabs: **Overview**, laid out as
`body` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)), its
body, then the minutes `document-meeting` draws there in a panel, a
document read as a document is, and under them its Activity: scheduled, minutes begun, held or
cancelled; and **Agenda**, the data central to it, the agenda as the UI
core's `Ordered` list, its items dragged into order (each drop the
`move` write, shown at once by `AgendaState` and put back if refused),
removed and added while the meeting is scheduled, with what the grafts
add under it, the motions it tables and who came. Its circle, day,
place and link are its properties. Holding and cancelling are the
header's writes, each shown at once by its page's `intends`, the
meeting's own evolve; a refusal, as a hold before its day, returns it
to the meeting last read and says why. An item added to the agenda is
numbered by the server, so it shows once it settles, as a create does.

Its pages and blocks draw only the UI core's own components: no raw
element, no `class=`, no `phosphor-svelte` and no `Intl` of its own.
Its status's tone is `models/status.ts`'s lifecycle, read by the kit's
own `kind: 'status'` column and property, never a literal of its own.

## Tests

- Slice tests (`_tests/`): a held meeting's agenda fixed, a
  scheduled one's moving, a settled meeting staying so, a cancelled one
  without minutes, and the hold and cancel guards, no hold before the day;
  a setting's circle and bounds, and a meeting of no circle refused
  (`setting.test.ts`); the folds (`folds.test.ts`); a fixture log
  folded by meeting's folds and replayed by its evolve giving the same
  meetings and items, row for row, each presenter as its commitment,
  evolve refusing what the triggers refuse, a schedule of a meeting
  there and an event on one not, replay starting from what the founding
  carried and an erasure taking a presenter's commitment
  (`evolve.test.ts`); and the handlers loading, evolving and appending,
  each refusal in its trigger's or guard's words and a hold over a
  meeting settled since refused (`handlers.test.ts`); and a hold and a
  cancel shown at once by its evolve, a meeting settled already and an
  item added predicting none (`intended.test.ts`).
- Conformance (`_tests/conformance.test.ts`, `cella test conformance
  meeting`): its guards' `WHEN`s are its rules compiled; its
  lifecycle's CHECK and trigger are written as `lifecycleSql` writes
  them, `meeting.meeting` as installed judges every pair of statuses,
  and one undeclared, as the lifecycle does, and is named apart with
  its trigger dropped, a refusal added or its CHECK dropped; and its
  fixture log, each domain event at every version, replays through
  every upcaster chain into evolve.
- `_e2e/meetings.test.ts`: Lanterne's meetings seeded; Camille schedules
  coordination, its members add and reorder its agenda and table the
  rate card, mark themselves, Malik records others and may not record
  Thomas, who holds no seat there; Malik holds it and begins the minutes,
  which open on the meeting's card, and writes them in the editor.

## Code

Meeting is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the meeting and its agenda, its actions, its circles' setting, its body's save, its evolve, its rules and its tones; `./models` |
| `server/ports/` | interfaces | `Meetings`, what its handlers need of storage |
| `server/handlers/` | handlers | `schedule`, `add`, `move`, `remove`, `hold`, `cancel`, `minute` and the body's save, each taking a list and handed its port, and `adding` and `minuting`, one item's write each |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Meetings` port over `meeting.meeting` and `meeting.item`, its reads of meetings and agendas, its circles' reads, its body's reads, its rules compiled to its guards' SQL and replay equality's comparison of its tables with what evolve made, `against` |
| `server/api/` | api | its slice, its writes bound to the pg driver, its forms, its circles' reads, its body's mount and its analytical contract; `./api` |
| `client/hooks/` | hooks | `AgendaState`, the agenda's order shown at once, and `useAgenda` |
| `client/components/` | components | `Create`, its New form, `Agenda` and `Settle` |
| `client/api/` | bindings | the handle of its `meetings` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `meetingsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `meetings` collection, its card and its page, and its circles' panels, which the shell mounts by spec; `./app` |

## Lanterne

- The general assembly of 20 June 2026, held at the studio: the 2025
  accounts and the surplus (m-2026-006) and the internal rules, version 3
  (m-2026-007); all ten members present; its minutes a block document
  citing both motions.
- Coordination every Monday at 10:00 from 7 September to 19 October,
  held, at the studio and online, over the pipeline, staffing, the rate
  card (m-2026-011) and Inès's admission (m-2026-012); Léa came as a
  guest on 21 September; the 26 October one scheduled.
- The general assembly of 31 October 2026, scheduled, its agenda Inès's
  admission, the 2027 rate card and the minutes of 20 June.
- The working circles' own: Operations on 5 October, Julien alone,
  over September's close and the print buyer's mandate (m-2026-010);
  Brand's review on 15 October and Web on 20 October, held and marked by
  their leads, Web's tabling its accessibility motion (m-2026-017);
  Marketing's of 22 October cancelled, its next on 29 October, and Web's
  next on 3 November, scheduled.

## Queries

The grafts joining meeting read it only through the queries its server api declares, `server/api/queries.ts`, never its tables: views in `server/drivers/pg/009-queries.sql`, each reading as its reader under the tables' own row-level policies, so a graft's read shows a meeting only to whoever reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)). `meeting.calendar` holds each meeting, its circle, its time and where it stands; `meeting.agenda` each item of an agenda, in its order; and `meeting.settings` how each circle meets, its quorum and whether its minutes are adopted. A write that must wait on a meeting's hold, as a mark of attendance does, reads it by `meeting.pinned(id)`, the meeting as `meeting.calendar` shows it, its row read FOR SHARE as its reader, since a row is locked through a view only by a role that may update the view. document-meeting, meeting-membership and meeting-motion read them, their guards as `cella_guards`, who reads the whole, so meeting publishes no guard query.

The grafts joining meeting call the functions it publishes as queries too, each commented `'query: …'` and reading as its caller, a graft's guard as `cella_guards` ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)): `meeting.pinned`, the meeting read FOR SHARE. A function of its own that reads its tables and is not published so, a graft is refused a call of.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `meeting.meetings` and `meeting.items` to the analytics shell: each meeting, its circle and its days, and the items on its agenda with their time. Both are scoped by `circle`, the circle that owns the meeting or the item. Each of its views is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside them, `meeting.readable`, in `server/api/readable.ts`: each meeting its reader reads, its id and its circle, reading as its reader, by which a command that names a meeting loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).
