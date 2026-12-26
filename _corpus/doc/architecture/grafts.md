+++
title = "Grafts"
updated = 2027-01-01
+++

# Grafts

A graft is a slice that joins specific feats and owns the data of
their relationship. It exists only while all of them are installed.
The checks that hold it are under [Grafting](axioms.md#ii-grafting), each
labelled; where grafts sit in today's tree is [where a graft
sits](graft-placement.md).

| | feat | graft | plugin |
|---|---|---|---|
| Is | a domain | a heavy joint | a light joint |
| Holds | its records | its relationship's schema, commands, rules and state | no memory |
| Direction | — | none: it joins its feats as equals | from an owner to a host |
| Named | by its record | by its feats, in alphabetical order | owner-host |
| Exists | once installed | only while all its feats are installed | only while all its feats are installed |

## Graft or plugin

Ask what you would delete it with: if removing the relationship
removes data, it is a graft.

| | |
|---|---|
| Data | A link, a total or a status that belongs to the pair: a graft. |
| Atomic writes | Two feats that must change together in one write: a graft, but where a requirement joins them and the tie holds no memory: a plugin along that edge runs in its host's transaction, and its refusal refuses the host's write ([when a plugin acts](plugins.md#when-a-plugin-acts)). |
| Shows or reacts | Binding a plug into a socket, or calling the owner's api on a domain event: a plugin. |
| Promotion | A plugin that must remember becomes a graft, in its own commit: Lakos's escalation, made checkable as far as the no-memory checks refuse the plugin that remembers; the commit is review's. |

A plugin sits in `plugins/<owner>-<host>/` beside `grafts/`, at the
lowest node holding both its feats, as a graft does: with every feat
flat in its app's `feats/`, that is the app's `plugins/`. Its name is
its two feats, owner first, so both directions between two feats may
exist as two plugins, each kept by its owner's side; where a plugin
would share a graft's name, the graft holds the tie. Its packages, `ts/`
and `rs/`, depend only on its app's core, and on no feat and no graft;
of its owner and host it imports only its two generated barrels, which
core's `registry/` holds ([rules](plugins.md#rules)), and only a shell depends on
it. It owns no schema, so it is no slice. No feat declares it: it
binds into what the host offers, and the host never names it, so `cella
check pruned`, which type-checks each feat on core alone, leaves every
plugin out with the grafts.

It holds no memory, and the checks refuse what would give it one:
`sql-check` refuses SQL anywhere in `plugins/`; `feat-check` refuses a
command declared there, by a `models/commands.ts` or an import of the
labels (its commands), a `handlers/` layer (its handlers), and a
`drivers/` layer, a `models/status.ts` or module-level mutable state
(its state); and `writes` refuses any write its TypeScript makes, as it
does the shell's.

## Anatomy

A graft has the layers of any slice ([where code
lives](code.md)), and imports only what it joins.

| | |
|---|---|
| Its feats | Their public models, commands, domain events, sockets and plugs. |
| Smaller grafts | Those joining a proper subset of its feats, never one of equal or higher order. |
| Core | Its libs, its feats and its grafts. |
| Its schema | Holds the junction. No foreign key crosses a feat: both sides are kept by id. |

`expense-file` claims an expense from a receipt in one write, a command
of its own, so it is a graft, and a graft does all a plugin does. Its
client's api fills expense's Receipts socket and shows an expense's
card through a typed handle the shell renders. On the server it
imports expense's model and calls its public api, never its handlers
or its driver. A graft's own decide step is run by the feat's handler,
calling it through a socket ([open](open.md), decided by default).

```ts
// grafts/expense-file/client/api/plugs/receipts.ts
// Receipts.svelte shows the files; its hook renders an expense's card through the shell.
export const plugs = [plug(receipts, Receipts)]
```

## Permission propagation

A graft's permissions come from the records it links, by **permission
propagation**. A link grants nothing of its own: who may read it and
who may make it follow from the records at its ends, each judged by its
own feat's row-level policies and powers, in its own circle.

In its canonical terms, the rule is information flow's. A record's
label is who may read it; a link's label is the join of its records'
labels, so its readers are the intersection of theirs, and a row
reached two ways reads where either way does: readers intersect along
a path and unite across paths (Denning, the lattice model of secure
information flow, 1976; Myers and Liskov, the decentralized label model, 1997; the
security semiring of Green, Karvounarakis and Tannen, provenance
semirings, 2007, and of Foster, Green and Tannen, annotated XML, 2008).
A command's power is its integrity dual (Biba, 1977): reading a link
needs read access on every end, and making one needs power over every
circle it binds.

Readability is per record, power per circle. A record reads, by
default, where its circle's mandates let it, and a policy widens or
narrows that record by record: open books opens a circle's accounts to
its members
([open books](../../../apps/org/core/feats/circle/index.md#open-books)),
a graft's reach, `cella.reach`, opens the rows it names to whoever it
names, and a personal record reads to its own person alone
([reading](graft-placement.md#reading)). Power is never a record's: a command's is held
over a circle, by a mandate on a role seated in it ([commands](commands.md)).

| | |
|---|---|
| A query | Needs read access on every end it shows. A link reads where every end reads; it shows to whoever reads one of its ends, an end they cannot read as Restricted, by its role alone, as a Ref resolves ([references](feats.md#references)). A graft's query reads its link through core's `circle.linked`, the link's rows any end of which its reader reads, and each end through its feat's published query, as its reader; a count over a link counts what its list shows ([reading](../../../apps/org/core/feats/circle/index.md#reading)). |
| A command | Needs power over every circle it changes or binds: the circle of each record it writes and of each record its link binds, each by the power its feat names. A command on a record that exists is judged over the circle that record sits in, read from the record itself by the owning resolver its slice registers for the op (`circle_person.register_owning`), which `cella check flows` holds every op with a power registers but those `tools/owned.mjs` lists, never over a circle its payload names: a payload naming another circle, however it was signed, is judged over the record's own circle all the same and refused where the actor holds no power there, naming that circle. Only a command making a record is judged over the circle its payload names, where the record will sit, and one whose record is a circle, or is keyed by the circle it names, as a member's month of time is, over that circle; an op its feat registers the root's by design (`circle.rootward`) is judged over the root, whatever circle its payload names. A graft registers each end its command binds with the power that end's feat names, and the kind of record there (`circle_person.register_binding`); core's guard on every command judges the actor's power over each circle in turn and refuses at the first they lack, naming it and what would fix it ([who may act](../../../apps/org/core/grafts/circle-person/index.md#who-may-act)). It loads what it decides on as its reader, outside the write's transaction, and a record its reader cannot read is refused as a missing one is, in the same words, so a refusal never tells that a record exists ([handlers](code.md#handlers)). An end is bound too under a mandate scoped `held`, on a role whose tenure is held for that very record: the project member role's mandate lets a member held for project A file onto A, and onto no other project of A's circle ([seats](../../../apps/org/core/feats/circle/index.md#seats)). |
| A move | A link binding a record that moves to another circle stands. Nothing is copied or moved with it: each read of it is judged again as its reader, against the circle the record holds now. |
| Its reads | A graft's SQL, in its migrations and in what its server TypeScript sends, its drivers and its api alike, reads a feat it joins only through that feat's published queries, the views the feat declares among its calls in its server api and the functions it publishes as queries, each reading as its reader ([queries in SQL](package.md#queries-in-sql)), never its tables. A function of the feat's a graft calls is a read of its tables where it reads one, itself or through the feat's functions it calls, past its published queries, unless the feat publishes it: one that writes the feat's tables itself is its published write, which a graft calls as [writes stay home](graft-placement.md#writes-stay-home) says, while one that reads them and calls a write of the feat's still reads them, and one that reads none of them is no read; a name with several overloads is a read where any of them reads and writes none, since which one a call resolves to is Postgres's; and SQL a function runs by `EXECUTE` is read as the literal it is, while SQL it builds at run time, which no check reads, is a read of the feat's tables. A relation its TypeScript names by a template's span reads as the string its file binds that span's value to by `const`, in the nearest scope naming it, a choice of strings as each of them and an object literal's property as its string, and a function it calls so is read the same way; a relation or a function it builds at run time from anything else, which no check reads, is refused, but in a schema no feat it joins owns. So a graft's query reads each end as its reader does. |
| Its guards | A guard that must judge the whole, past what any reader reads, reads the feat's guard query: an unfiltered view the feat publishes beside its published queries, which its migration grants to `cella_guards` alone. |

What a command binds is derived, never declared: a link binds an end
where a guard on its op reads it. An op's ends are the feats whose
relations its guards read, each guard's body followed through the
functions it calls by a qualified name, every overload of each, and
through the views it reads, but the op's own slice and the circles and
the people, which every guard reads to judge authority and no graft
joins, and, of an op a motion carries out, the motion feat. An op
`motion.register_cite` lists is one a motion carries out, and its
guards read that motion, by `motion.carried`, `motion.mandated` and
`motion.operated` and by the guards of the graft citing it, as its
authority, as the grafts' unpowered ops below read theirs: the motion is
what lets the op, and no record it binds, so those reads are passed
over in its ends, and each other end its guards read it registers as
any op does. A feat's op is no exception: admitting a member, seating
a role or installing a feat by the assembly's motion binds no end of
that motion's circle. A feat's op a motion carries out that holds no
power of its own reads that motion as its whole authority, as the
grafts' unpowered ops do, and is listed apart with them, with why:
subscribing a member's capital on the motion admitting them,
withdrawing it and freezing their account on the motion excluding them,
and approving and distributing a year's returns and employing their
parts on the motion approving the distribution. An op the close
carries out, of a kind in `motion.carries` that `cella.follows` lets
follow `motion:motion:close`, settles only as an effect of the cited
motion's own close: `motion.carried` reads `cella.cause()` and refuses
a write whose cause is not that close, and carries each of the
motion's actions once, refusing one more of an op than the motion holds
actions it carries out, naming the entry that carried the last, so the
motion's authority is spent where it is decided and never replayed
([guards](../../../apps/org/feats/motion/index.md#guards)). An op no motion carries out that reads a motion,
as putting one does, binds it. A bare name reaches only the catalog: a
slice makes a function only in its own schema and sets no search path but the catalog's, as
`sql-check` holds. A guard on an op is one registered on it as a
literal row, or one motion's register functions attach to it: a guard
registered by `motion.register_ask_guard` is on `motion:motion:propose`
and every op `motion.register_put` lists, and one registered by
`motion.register_cite_guard` on every op `motion.register_cite` lists,
whichever came first. Core's guard on every command reads each end a
graft registers its op binds through the function it registers
(`circle_person.register_binding`), so that function is a guard on the
op too, and what it reads the op binds. `cella flows` writes the ends
to `apps/org/flows.json`: each op a guard binds an end of, each end it
binds and the guards that read it.
The ends a command binds, which the command row judges power over, are
`flows.json`'s, so a guard that comes to read another end binds it.
`cella check flows` (`tools/flows.mjs --check`), run by `cella check`,
refuses a `flows.json` that differs from what the guards read, naming
the op and the end it gained or lost, or the guards that read it now.
It refuses too an op whose registered ends differ from those it binds.
Each registration counts for its own end alone: the feat its payload
member names, where it names one its graft joins, or else the one such
feat its function reads. An end registered by a function that reads no
record of a feat its graft joins, by one that reads no record of the
feat its member names, or by one whose member names no feat while it
reads two, is one the op registers and does not bind, so a function
registered for the expense that reads the project too registers the
expense and not the project. An op a graft guards, a feat's as the
graft's own, registers a power for or registers an end of, whose guards
read any feat a graft guarding it joins that it registers no end of,
binds an end it does not register: expense-file's guard on expense's
capture reads the receipt's file, so a capture carrying a receipt
registers the file by `upload-file`, as an attach does. The feats' ops
a graft guards that register no end yet are listed in
`tools/guarded.mjs`, a list that only shrinks: the check refuses one
listed that registers an end, that a graft registers a power for, or
that no graft guards, and one that is a graft's own op, so no graft
command goes unregistered silently. The grafts' ops that hold no power
of their own, and the feats' ops a motion carries out that hold none,
are listed apart there, `unpowered`, each with why: core's
guard on the power attaches only to an op with a power
(`circle_person.empowered`), so an end one registered would never be
judged, and its authority is the motion it carries out, the vote a
motion's procedure gives, or the log's first entry, each judged by its
own guards, the motion they read being that authority and no record it
binds. They are the support mandate's grant and end, which a motion
carries out, the founding, and account's and returns' ops a motion carries out. The
check refuses one listed apart that is a feat's op no motion carries
out, that holds a power, that registers an end, or that no graft
guards. Its record's own feat is no exception: the op
registers it as an end too, by the power the op asks over its record,
read from the record and not only from its payload, so the check
need not tell which feat is the record's own, and a graft cannot leave
the end that matters unregistered by registering the other in its place,
as an expense-project op registering the expense and not the project
would. Only the membership and employment feats may go unregistered,
where its graft declares the op names a member
(`circle_person.register_unbound`): a member and a worker are a
person's standing in the org, and a person is no end, so a timesheet
entry read against its member's roster row and its worker's employment
binds neither. Each graft whose guards on the op read one declares it,
and one graft's declaration never stands for another's, so a graft
naming no member cannot leave a membership or an employment another
reads unjudged. Each refusal names the op and the end.

A query is *enforced* where a graft's query reads its link through
`circle.linked` (`cella test slice project-task`): project-task's
`tasks` and `count` show a project's reader a task they cannot read as
a Restricted row and count it, and the work grafts' reads, contact-invoice,
contact-project, expense-file, expense-project, invoice-project,
membership-project, membership-task and project-timesheet, show a
reader of either end the other as Restricted, each held by its slice
test (`cella test slice <graft>`), and so do the governance grafts'
reads, document-meeting, document-membership, meeting-membership and
meeting-motion, each held by its slice test too; membership-motion's
link has one end, its motion, so its table already reads to whoever
reads that end. The posting grafts' reads, bill-transaction,
expense-transaction, invoice-transaction, payslip-transaction and
returns-transaction, show a reader of the record an entry posts who
cannot read the books that entry as Restricted, with no id, day,
account or amount, and from the entry's side each extends a journal
entry's page with what it posts, so a reader of the books who cannot
read the bill, the claim, the invoice, the payslip or the return an
entry posts reads it there as Restricted, with no id, title, party or
amount, each held by its slice test, a reader of each end alone and
of both. `circle.linked` reads a link to a
reader of any end, and only a link (`cella test slice project-task`;
`cella test e2e denial`, which reads every link through it as a reader
in no circle and finds no row). Every link table has a generated denial
case, which no graft opts into or out of (`cella test e2e denial`): on
a row of it, a reader of exactly one end reads no row of the table, sees
the link through `circle.linked` and its other end, which shows them
no row, only as Restricted, and a reader of every end reads it whole
([tests](sql.md#tests)). Whom the shell offers as a record's
reader, whom a mention of it may name, is whom row-level security lets
read it, held by conformance's `unread` over generated seats
([conformance](record-changes.md#conformance)). No tool yet refuses a graft's query
over a link that reads its table; each graft's slice test holds its
own. A move is *enforced*: no command moves a record a link names to
another circle, each record's circle set as it is made, and a link
table keeps no copy of an end's circle, which `sql-check` (`links`)
refuses, so a read judges the circle its end holds now (`cella test
slice project-task`: a task moved to another circle, written as a fold
would write it, stays filed under its project, Restricted to a reader
of its old circle alone and whole to a reader of its new one, and
`circle.linked` reads its filing to the new circle's reader and no
longer to the old's). Each link table's generated denial case moves the
records it names as a fold would write them, and the link stands, the
table and `circle.linked` read again against the circle each record
holds now (`cella test e2e denial`). A command that comes to move such
a record moves only the record, and its links stand.
A command's binding is *enforced*, by `cella check flows`. A command is
*enforced* for every op that registers the ends it binds
(`circle_person.empowered` at run time; `cella test slice` of each
graft that registers one): project-task's filing, and task's creation
where it names a project, whose actor holds `edit-task` over its task's
circle and not `manage-project` over its project's, are refused, naming
the project's circle; so is contact-project's link whose actor holds
`manage-project` over its project's circle and not `edit-contact` over
its contact's, naming the contact's circle; and so are expense-project's
rebill and invoice-project's link whose actor holds `charge-project`
neither over the project's circle nor by a mandate scoped `held` on a
tenure held for that project, naming the project's circle, so a
project member files onto their own project and no other of its circle,
and finance, holding it over the org, onto any; so is contact-invoice's
link whose actor holds `issue-invoice` over its invoice's circle and not
`edit-contact` over its contact's, naming the contact's circle.
expense-file's attach, and
expense's capture carrying a receipt, bind the receipt they store by
`upload-file`, granted as the founding says (in Lanterne, to the
members of every circle), over the file's circle, and
account-transaction's carry binds each account it
opens in the chart by `carry-books`, the power the chart reads by, over
the account's circle: a payload member naming a list binds each record
it names, in its order, and an empty list binds none. The ends it
judges are those each graft registers
(`circle_person.register_binding`), and `cella check flows` holds them
`flows.json`'s: an op that registers an end it does not bind, or binds
one it does not register, its record's own among them, a feat's op a
graft guards as a graft's own, is refused, naming the op and the end,
but the feats' ops `tools/guarded.mjs` lists, a list that only
shrinks, and the grafts' ops it lists apart as holding no power of their
own, each with why. A member is
no end, as a person is: a graft's op naming a member of the org judges
no power over the member's circle, only the power its own record's feat
names, over the record's own circle. Placing members on a project and sharing
its budget, membership-project's `membership-project:project:place` and
`membership-project:project:share`, and assigning a task,
membership-task's `membership-task:task:assign`, bind no record past
their own but a member, so each registers no end, and its graft
declares so, each payload member naming a member
(`circle_person.register_unbound`). So do marking a text read,
document-membership's `document-membership:version:read`, marking and
recording attendance, meeting-membership's
`meeting-membership:attendance:mark` and
`meeting-membership:attendance:record`, and opening a candidacy,
employment-membership's `employment-membership:candidacy:open`: each
writes a record of its own, the reading, the mark or the candidacy, in
the circle of the version, the meeting or the contract it is of, judged
there by the op's own power, `mark-read`, `mark-attendance`,
`keep-minutes` or `apply-membership`, and its other end is the member
or the worker it is for. `sql-check` (`bindings`) refuses every graft's
op with a power that registers no end and is not declared to bind only
a member, with no exception. That a declared member names a member of
the org no tool sees. A command's load as its reader is built in core's write
path and every slice's handlers, feats', core feats' and grafts' alike.
A graft's reads and its guards' are *enforced*: `sql-check`
(`joined`) refuses every relation a graft's SQL names of a feat it
joins, in a view, a policy or a function's body, that is neither a
query the feat declares in its server api (`view: '<feat>.<view>'`) nor
its guard query, naming the queries the feat declares, its contract's
views among them, and its guard query where it has one, with no
exception. A guard query is
a view in the feat's own schema commented `'guard query: <what it
reads>'`; it reads as its owner, past every row-level policy, one
made `WITH (security_invoker = true)` refused, so a graft reads it only
in the body of a function it registers as a guard;
a guard query `cella_guards` is granted no SELECT on, by its name or by a
schema's all made after it, or one revoked since, is refused, and so is
a grant of it to any other role. Transaction's and account's are the
first: `transaction.journal_entries`, `transaction.journal_lines` and
`account.whole_chart`, which the posting grafts' guards read to judge an
entry's lines, the cash accounts and the legal reserve. Elsewhere a
guard reading a published query runs as `cella_guards`, which every
feat's row-level policies let read the whole, as motion's grafts' guards
read motion's queries, so a guard query is needed only where a published
query keeps fewer rows than its tables' policies. A graft whose write
must wait on a feat's row, as an attendance mark waits on its meeting's
hold, locks it through a function the feat publishes, reading as its
reader and returning the row as its published query shows it, since
Postgres locks a row through a view only for a role that may update the
view, which no graft is granted. A graft's analytical contract reads as
its owner, and Postgres reads a reader's query nested in a view as
whoever reads the outer view, there `cella_analytics`, so a contract's
view reads a feat it joins through the feat's own contract, whose views
are among the queries the feat declares and `cella_analytics` reads,
and never its tables, which `joined` refuses there as anywhere: as
account-transaction's `movements` sums `transaction.postings` by
`account.held` ([analytical contracts](sql.md#analytical-contracts)). A
graft's contributions read the feat's contributions, each person's part
of what it lets out, which only the port reads, as project-timesheet's
read `timesheet.entries_contributions`. A page shows a graft's total of
members' figures through the port as its reader, as a project's page
shows `expense_project.spent` and `project_timesheet.burn`, never through
a view that reads as its owner, and so does a total of no one's figures,
as `invoice_project.invoiced`, which every reader reads whole. What a
reader reads by right, not as a total, as a worker's share of the
surplus before an approval, a graft releases through a `SECURITY
DEFINER` function declared shared that filters ([reading](graft-placement.md#reading)),
reading the feat's published query as its owner, as payslip-returns'
`work_shares` reads `returns.drafted`. No graft reads a table of a feat
it joins, and no list excepts one ([layers and state](getting-there.md#layers-and-state)).
A core graft names the tables of the core feats it joins to
put them under the circles' row-level policies ([core
grafts](feats.md#core-grafts)), and the rule is a graft's of feats.

### Link tables

A graft's table is one of three kinds, and its migration says which. A
**link table**, whose rows link records of the feats it joins and are
no records of their own, as `contact_project.commission` links a
project to the contact it is for, names no circle and declares its
ends instead, commented `'link: <column> = <schema>.<table>.<key>,
…'`: each end a column of its row, and the table and key of the record
it names in a feat the graft joins. It takes core's policy ends:
`circle.scoped` makes the policy `ends` as the comment is made, an AND
of one `EXISTS` per end, each reading the end's table as its reader,
under that end's own row-level policies, so a row reads where every end
reads, and an end left null reads where the others do. A write's
transaction reads the whole, and so does the guards role. A **record of
its own**, whose rows are records the graft keeps, as a ballot or a
capital line, names its owning circle as a feat's does, under core's
policy `circle` or a policy of its own, and is commented `'record:
why'`. A **registry** names none and is commented `'registry: why'`
([ownership](#permission-propagation)).

*Enforced*: `sql-check` (`links`) refuses a graft's table that is none
of the three, a link table that names a circle or keeps a copy of one, a
column of any name keyed into `circle.circle`, made with the table or
added after, one that carries a reading policy of its own, an end that names no column of its row or no
table of a feat the graft joins, and a link declared in a feat's or a
core's SQL; and `circle.scoped` refuses, as the comment is made, a link
declared on a table that names a circle or keeps a copy of one. No link table keeps its
circle, and none is excepted: every graft's table is a link reading
where its ends read, a record of its own or a registry.

## Order

Grafts compose upward: pairs, triples and the quad, each using only
what sits below it among its own feats.

| | |
|---|---|
| Pairs, triples, the quad | How many feats a graft joins, its order. Prefer pairs, and use more only when a concept needs them all. |
| Migrations | In tree order: core, then feats, then grafts from pairs up ([migrations](sql.md#migrations)). |
| One joint per pair | Where a plugin and a graft would share a name, the graft holds the tie, as `expense-file` does. |

## Grafts in the system

Grafts carry the analytics joins, and the joins that must hold data or
change atomically.

| | |
|---|---|
| Bridges | A graft's junction is the bridge a dashboard crosses to reach another feat's dimension, named by its role, like "charged to" ([analytical contracts](sql.md#analytical-contracts)). |
| Posting | `bill-transaction`, `expense-transaction`, `invoice-transaction` and `payslip-transaction` post to the books as grafts, their guards, binding and link the notary's to hold ([posting](plugins.md#posting)); `capital-transaction` is a graft too, holding members' subscriptions, draws and repayment schedules, and so is `surplus-transaction`, holding the year's distribution and the legal reserve. |
| Held ties | `expense-file` holds its "claim as expense" tie, with its one-write claim from a receipt. `event-motion` keeps decisions at an event and its quorum, while `motion-event`, a plugin, puts an item to a vote. |

## A worked example

`expense-project` files an expense under a project, to bill it on to
the project's client. The last filing wins. Its junction, `rebill`,
holds an expense and its project, both by id; its view, `spent`, says
what each project spent.

```sql
-- grafts/expense-project/server/drivers/pg/schema.sql
CREATE TABLE expense_project.rebill (
  circle text NOT NULL DEFAULT circle.assembly() REFERENCES circle.circle,
  expense text PRIMARY KEY, -- by id, with no foreign key into expense
  project text NOT NULL     -- nor into project
);
```

```ts
// grafts/expense-project/shared/models/rebill.ts
// File an expense under a project. The last filing wins.
export const rebill = command('rebill',
  v.object({ expense: v.string(), project: v.string() }))

// grafts/expense-project/client/api/plugs/index.ts
// The project an expense is filed under, on the expense's page.
export const plugs = [plug(panels, Project)]
```
