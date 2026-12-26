+++
title = "Where a graft sits"
updated = 2027-01-01
+++

# Where a graft sits

A graft owns a relationship between feats: its model, its junction table
with keys into each, and the handlers that react on either side. It is
named by the feats it joins, hyphenated in alphabetical order
(`membership-motion`), so a feat's name has no hyphen. Most grafts join two
feats; a graft may join more where the relationship needs it, but avoid it
where two-way grafts will do. The feat that extends the others declares it
in its `feat.toml`. A graft has no pages of its own.

A graft sits at the lowest node that holds every feat it joins: with
every feat flat in its app's `feats/`, that is the app's `grafts/`. A
graft joining two of org's feats sits in `apps/org/grafts/`, as
`membership-motion` joins `motion` and `membership`, and as
`employment-membership`, a worker's candidacy for membership, joins
`employment` and `membership`. No graft joins a core feat, which every slice reads already:
`membership-motion` reads the member's name from core's `person`, as it
reads their seats from core's `circle`.

No foreign key crosses a feat boundary. A feat handles an unlinked entity
gracefully: an invoice without a contact is unbilled, not invalid. The graft
adds the link.

A graft may also own commands on the relationship it holds, such as who
holds a seat: its permission is `<graft>:<entity>:<verb>`, served as
`POST /api/<graft>/<verb>`, the same pattern as a feat's.

## Graft order

A graft's order is the number of feats it joins. A graft that joins N
feats may read, in code and in SQL, the feats it joins, the cores below
them, and the grafts of its app that join a proper subset of its feats,
as `employment-membership-motion` reads `person`'s
`employment-membership`. A graft's feats are read from its name, so the
checks and `cella migrate` find its smaller grafts by name wherever they
sit, never by the folder holding them: placement puts each at or below
the larger's node today, and the tree moving them changes no graft's
reach.
Nothing else: no graft of equal or higher order, and no graft that joins a
feat it does not. Of the feats it joins and of its smaller grafts, a
graft, a core graft among them, imports only their contract, what
their package exports but its app, `./models`, `./api` and `./bindings`,
or a library-shaped core feat's `.`: never a slice's `./app`, which
only a shell imports, nor a path past those; `cella check feats`
refuses any other import, as `tree.test.mjs` holds. Relationships compose upward, so a higher graft builds on
lower ones and no lower graft ever depends on one above it. Migrations run
a node's grafts lowest order first, after every node below it, so a lower
graft at a nested node is in before the graft above that reads it.

A relationship that needs another graft's data therefore lives in the
graft that joins all the feats involved. A motion's roll needs seats
and whether each counts, both core's, and the motion, so it is the
motion feat's, and so is everything that counts the roll: no graft
computes it. A lower graft that needs what a
higher one decides declares it through a feat they share: a graft that
cites a motion lists its command in `motion.cites`, and the graft that
counts the roll attaches its guard to every command listed, so neither reads the
other.

## Writes stay home

A feat's rows change only through its own code: its handlers, and its
SQL on its own tables. A graft reads the feats it joins and its
lower-order grafts, and writes only its own schema. It changes a feat
only by calling that feat's published write from its handler, inside
the one `write`, as `invoice-transaction` calls `record()` from
`@cella/org-transaction/api`. It reacts to a feat's write through its
server slice's `on`, inside that write's transaction, and it refuses a feat's command by a guard
on it in `cella.guard`, which the notary runs. It never uses a
trigger on the feat's table for either. What a graft would only copy
from a feat's row it reads by a view in its own schema, as
`document_motion.adoption` reads what each command to adopt names. A nested feat changes its
parent's rows the same way, through the parent's write. No SQL of a
feat or a graft inserts, updates, deletes, merges or truncates a table
outside its own schema, or makes a trigger on one; it writes `cella.*`
only to register ([SQL](sql.md)). A node's core library is held to the
same: its code changes only its own schema's rows, never another core
library's, and it writes `cella.*` only to register. The notary alone
writes the log, and `write` in `@cella/org-db` alone calls it to:
`cella.begin`, `cella.rehearse`, `cella.submit` and `cella.follow`.

What follows a passed motion is its carried commands, never a trigger.
Each is its owner's published command, run in the close's transaction as
an effect citing the close and the command's number, its actor whoever
closed the motion, and judged by its own guards: `membership-motion` carries out a suspension or an
exclusion through the membership feat's, and the graft that knows what
follows an admission or an exit reacts to it through `on`.
`account-membership` freezes a departed member's capital accounts
through the account feat's `freeze`; `account-membership-transaction`
subscribes a member admitted, their account opened by the account
feat's `holding` and their shares called through `record()`, an effect
the admission requires, and withdraws a departed associate's capital. A member who withdraws by
their own right cites no motion: what follows their withdrawal is
signed by them and is theirs by the same right, so the account feat
publishes its freeze and its capital's withdrawal twice, once citing
the motion that excluded a member and once as the member's own
(`account:own:freeze`, `account:own:withdraw`). A distribution approved citing
the assembly's motion is followed the same way: `returns-transaction`
posts it through `distribute`, and
`account-membership-returns-transaction` credits each associate the
shares their part buys through `employ`, posted through `record()` and
added to what they hold by the membership feat's `crediting`, each an
effect of the approval, its actor whoever signed it. `write` runs the
reactions to each write a reaction makes in the same transaction, five
deep at most, so a close carries an exit and the exit its freeze and
withdrawal, and an approval its posting and the posting its credits,
each an effect citing what it follows (`cella.follow`), and the member
signs only the decision. Each effect runs in a savepoint: a refused one
is rolled back and recorded as forgone, and the close and every other
effect stand ([trust](../trust.md#three-kinds-of-action)). An effect its
cause requires, refused, forgoes its cause with it, each recorded with
its reason, as a refused subscription forgoes the admission it follows
([required effects](../../../apps/org/core/notary/index.md#required-effects)).
The whole commits or none of it does, so nothing is left half done and
nothing waits to be retried. The slice that carries or reacts registers
each op it lets follow another in `cella.follows`, from its migration,
as it registers its guards, and marks it `required` where its cause
stands only with it.

A feat that keeps a register its extenders fill owns it the same way.
The extenders register through a function the feat publishes, and that
function, the feat's own code, writes the row: a graft's migration calls
it and never inserts the row itself. `membership-motion` registers
`admit`, a command a motion can carry, with the command that carries it
out, by `motion.register_carries`, and its admission's command, which
cites the motion that passed, with the power its collective mandate
grants, by `motion.register_cite`. The register is how the feat finds
what its extenders bring, and it knows none of them by name. A guard
that covers every command listed is registered by
`motion.register_cite_guard`, which attaches it to every command listed
so far, and `motion.register_cite` attaches each guard so registered to
the command it lists, whichever migrated first, so no graft puts a
trigger on the register: the motion feat's own, that the motion
passed on its roll and that the motion's circle holds a collective
mandate for the command's power. The journal's line
and entry checks are registered the same way: `account-transaction`
registers that a line's account exists by
`transaction.register_line_check`, and that its entry's period is open
by `transaction.register_entry_check`, judged on the entry's own row,
and the transaction feat's own triggers run every check registered
before each line and each entry is inserted, so no graft puts a
trigger on the journal. `cella check feats` reads each
call's literal command and power as it reads a literal row. A register
holds each function as a `regprocedure`, its name and its arguments'
types, and calls it by its schema-qualified name with each argument
cast to the type it was registered with, so a function overloaded
under its name runs the overload registered and never another: the
journal's line and entry checks, returns' divisions, a payslip posting's
withholdings, the law's legal mandates and the notary's authority are all called so.

`cella check feats` checks this. `tools/sql-check.mjs` collects every
such write and trigger that the owner's migrations leave standing. A
later file that drops the trigger, or drops or replaces the function,
takes it away, and a slice may drop its own trigger on another's table.
It collects a core library's the same way, the notary's aside.
`tools/writes.mjs` reads each feat's, graft's and core library's
TypeScript, its tests aside, as Postgres would: every string and template literal that holds
SQL is parsed with libpg_query, as `sql-check.mjs` parses migrations,
each interpolation standing in as a parameter and literals joined by
`+` read as one, and every statement that writes a table outside its
schema, by `INSERT`, `UPDATE`, `DELETE`, `MERGE`, `TRUNCATE` or
`COPY ... FROM`, or puts a trigger on one, is found whatever its
spelling: in capitals or not, its names quoted or not, inside a
`WITH`. A literal that does not parse whole, as one whose `SET`,
`VALUES` or column list is interpolated, is not passed: it is read
token by token with Postgres's scanner, and a write verb followed by a
qualified target is found there just the same. A write or a trigger
on a table of `cella.*` is found the same way in every package but the
notary's, since a slice and a core library register there from their
migrations alone, and so is a call of `cella.begin`, `cella.rehearse`, `cella.submit` or
`cella.follow` in every package but `@cella/org-db`, read from the
literal's parse tree, or its tokens where it does not parse whole, so
the name in prose or a message is no call. The shell's TypeScript,
`@cella/org`'s `src`, is read the same way: the shell owns no schema
and writes no SQL, so every write and trigger found there is refused,
of a slice's table or of `cella.*`, and so is every call of the
notary's functions; its tests aside, as every package's are, and its
`_e2e` scenarios, which write as a superuser to prove a refusal. A
negative test in `tools/_tests/writes.test.mjs` puts a `cella.submit`
and an `INSERT INTO cella.entry` in the shell's `src` and sees each
refused. The check refuses every such write, trigger and call; there are no exceptions, the last of those
that predated the rule having moved to their owners' registers and
published writes. A write no tool can see is left to review: SQL built
at run time (`EXECUTE`, or a statement whose verb or table is itself
an interpolation or a variable), and a target named without its
schema, which the connection's search path resolves.

## Reading

Reading follows the mandates ([SQL](sql.md)), and every table a slice
makes is held to it by tooling, never by hand:

- **Every table is under row-level security, enabled and forced, as it
  is made.** Core's circles do it (`circle.scoped`): a table that names
  its owning circle takes the policy `circle`; a registry, which names
  none and holds the same rows in every scope, takes `registry`, which
  every reader reads; a graft's link table, which names none and
  declares its ends, takes `ends`, which reads a row where every end
  reads ([link tables](grafts.md#link-tables)); the guards role reads the whole
  of each. A slice never disables nor unforces it.
- **Only a write the notary began, its signature checked, reads as
  writing.** `cella.writing()`, which a write's transaction reads the
  whole state by, is the notary's own begun state: true only inside a
  transaction `cella.begin` opened after checking the write's signature
  and that its nonce was never counted, its device a current key of the
  actor as the keyring holds it then, and only until that transaction
  commits or rolls back, a savepoint rolled back past the begin taking it
  with it. `begin` refuses a device the keyring does not hold, but for an
  op whose slice lists it as enrolling the device that signs it
  (`cella.lets_enrol`), as membership's invitation take-up, which begins
  and reads as its reader to its end, `submit` asking the keyring after
  its state; on an empty log, where the founding enrols its signer's
  device in its own state and nothing is yet written, no keyring is
  asked and a write reads as a write's. It is
  never read from a setting the app's role can set: `cella.writing` is a
  superuser's, which the slice tests set to read as a write's below the
  notary, as they set `cella.unbound` to write below it, and the app's
  role setting it is refused. A dry run, which no one signs, opens with
  `cella.rehearse`, which lets its state be written and rolled back and
  reads as its reader ([trust](../trust.md#one-server)).
- **Every policy a slice makes that reads is of a known pattern.** A
  permissive policy for `SELECT` or `ALL`, but the guards role's, is an
  OR of terms that each open no more than a mandate, the reader's own
  row or a graft's reach does: a write's transaction, `(SELECT
  cella.sees('<feat>'))`, or on a secret ballot `(SELECT
  cella.writing())`; the circles a power its feats name covers,
  `circle = ANY ((SELECT cella.circles('<feat>'))::text[])`, or those
  the reader reads in, `circle.reads('{<feat>}')`; the reader's own row,
  `<column> = cella.reader()` or `cella.reader() IN (<column>, …)`; a
  graft's reach, `cella.reaches('<feat>', <column>)`, or the same reach
  as a set, asked once per query, `<column> = ANY ((SELECT
  cella.reached('<feat>'))::text[])`; or a row of a
  table of its own, `EXISTS (SELECT FROM <its table> t WHERE t.<column>
  = <this table>.<column> …)`, read under that table's policy, as a
  journal entry reads wherever one of its lines does. That subquery
  reads at least one table of the slice's own that is not a registry,
  since every reader reads a registry, and nothing else, and a conjunct
  of its WHERE equates a column of one of them to a column of the row
  the policy guards, qualified by that table's name: an `EXISTS`
  reading no table, as `EXISTS (SELECT 1)`, or one tied to no column of
  the guarded row is true of every row, and reads by no known pattern.
  Each `<feat>` is the slice's own or, a graft's, a feat it joins,
  and an AND reads no more than any of its parts, so it is known where
  one part is. The personal row's pattern ([SQL](sql.md)) is the commonest.
  A table that drops `circle` reads by a policy of its own.
- **A policy that opens rows to every reader is declared,** commented
  `'shared: why'`, as the keyring's is: a device's key checks a
  signature before anyone reads, so `person.device` is every reader's.
- **Core's structure is its members'.** Core's circles, roles,
  mandates, members and tenures and the register of policies
  are under row-level security, enabled and forced, by core's own
  policies: a member of the scope, whom the root circle counts among
  its members on the verdict date, reads every row, and a signed-in non-member reads no
  private structure, not even their own seats, the circles and roles
  those name or the mandates on those roles
  ([circle](../../../apps/org/core/feats/circle/index.md#who-reads-the-structure)),
  and the parts of it the org publishes by a rule of the assembly,
  as open books' values are set: its circles, roles, mandates, seats or
  register, which core copies into its own rows at adoption and its
  policies read by a function, never the rule's wording
  ([what the org publishes](../../../apps/org/core/feats/circle/index.md#what-the-org-publishes)).
  A slice's policy, view or invoker function that reads core reads it
  as its reader; a guard reads it whole, as the guards role, and so
  does a write's transaction. What a reader needs of core before a
  write, as a candidate the assembly they apply to, core gives through
  a function of its own, never by a wider policy, and the authority
  reads the mandates as its owner.
- **A `SECURITY DEFINER` function that returns rows is declared,** or
  reads as its invoker. One that returns a table, a set, a record or a
  composite reads as its owner, past every policy, so its comment says
  who it is for, in the form a view's does: `'audience: shared by
  <columns>: why'`, the columns its rows are grouped by, or `'audience:
  shared: why'`. A declared one keeps the shared-total rules in one of
  two ways. It **sums**: what it returns shows, outside a sum or a
  count, no column that says whose a row is nor one that is personal,
  and groups by none, each column it names one it returns or takes, as
  the federation's figures of a distributed year are the coop's. Or it
  **filters**: a share that needs the whole to divide, or a figure of
  one record, keeps only the rows its reader may read by its query's own
  test, of the known pattern above, as `payslip_returns.division`
  keeps a worker's part for the worker, their circle's readers and a
  write. In a definer function `cella.sees` answers for the owner, a
  superuser, and a table of its own reads past its policy, so its test
  reads `(SELECT circle.whole())` in their place, which asks the
  role the session set, or else its login. A function its caller reaches only by a secret it
  holds, before anyone is signed in, is `'audience: keyed by <argument>:
  why'`, and matches its rows by that argument's digest, as an
  invitation's link does: each arm of its query compares, in its
  `WHERE`, a column of a table it reads with `sha256(<argument>)`, so
  a row answers only the secret whose digest it holds; a digest
  compared with itself, with another expression or with another
  argument's matches no row by its own and returns them all. Each
  relation whose columns an arm shows is the one whose column it
  compares with the digest, or is joined to that one by an equality
  of their columns in its `WHERE` or its `ON`: a relation read beside
  the keyed one and joined to it by nothing, as a second copy of the
  same table in a cross join, answers every row it holds to whoever
  holds one secret. A comparison or an equality keys and joins only
  the relations whose rows it narrows: a `WHERE` its own query's,
  never the arm's from inside a scalar subquery, and a left or right
  join's `ON` only its nullable side's, never the side it keeps whole.
  An equality joins as many rows as share the keyed row's value, so
  whoever holds the secret reads every row it reaches by that column,
  as all of a circle's rows by `circle`: the check holds that every
  relation shown is joined, and review holds that the column joining it
  reaches only what the secret grants. What an arm keys and shows is a
  table it reads itself, never a subquery in its `FROM`, a `WITH` query or a view,
  which may mix its rows before the digest is compared, by a cross
  join, a sum or a window inside it; and a scalar subquery it shows
  reads only tables tied the same way, by its own `WHERE`, to the
  keyed one. A definer function that returns a scalar, as
  a capital account's `holds` does, says no more than whether and takes
  no declaration; a guard is never a definer ([trust](../trust.md#guards)).
- **A function that runs as its owner and declares its audience is the
  app's to call.** A `SECURITY DEFINER` function commented `audience: …`
  reads past every row-level policy and shares what its comment declares
  with whoever calls it, and Postgres lets PUBLIC call any function:
  where it is made, its migration revokes `EXECUTE` from `PUBLIC` and
  grants it to `cella_app`, and to whatever else calls it, `cella_guards`
  where a guard does, a guard's or a view's call checked as its caller.
  `sql-check` holds a `REVOKE` or a `GRANT` to the overload it names,
  each argument's type read as Postgres resolves it, whatever its
  spelling; naming no arguments at all, it names the sole function of
  that name, and Postgres itself refuses it where more than one overload
  exists.

`cella check feats` refuses each statically: `tools/sql-check.mjs`
reads every policy a slice's migrations leave standing, and refuses a
table that disables or unforces row-level security, one that drops
`circle` for no policy of its own, and a policy of no known pattern not
declared shared; and a definer function that returns rows and is not
declared, one declared shared that neither sums nor filters, and one
declared keyed that compares no column of its rows with its argument's
digest, or that shows a column of a relation its digest's comparison
does not key, by itself or by an equality joining it to the keyed one
in a test that narrows its rows, or that keys or shows one that is a
query and not a table (its negative tests read a cross join of the
keyed table with itself, in the arm, in a subquery, a `WITH` query and
a view, and in a scalar subquery it shows, and one keyed only by a
scalar subquery's tie or an outer join's `ON`); and
a view a slice's migrations leave reading as its owner that is not
declared shared, or one declared shared that neither sums by the
columns it names, and by none that says whose a row is, nor filters
its rows by its reader's test (`unshared`). What a declared share
shows, a view's or a definer function's, the check reads through the
query that makes it: a `*` shows every column of what it reads, and a
column of a `WITH` query or of a subquery in its `FROM` shows the
columns that query shows, down to the tables they come from, so a
column that says whose a row is or is personal is refused behind a
`*` or a `WITH` as it is where it is named.
`cella migrate` reads the database it migrated and
fails a run that leaves a slice's table, or core's circles' or register's, not enabled and forced, or with
no policy the app role reads it by (`circle.unsecured`). And `cella test
e2e denial` reads every feat and graft, and core's structure, as no one, generated for each
with no file of its own ([tests](sql.md#tests)): what the check reads in the
SQL, it proves on rows.

Forcing binds a table's owner only when the owner is no superuser:
Postgres exempts a superuser from every row-level policy, forced or not,
and the migrations run as the cluster's superuser, which owns every
table, view and function they make. So a view that reads as its owner
and a `SECURITY DEFINER` function read every row, past these policies:
they are the owner-rights paths, each declared or reading as its reader
([trust](../trust.md#current-limits)).

What no tool checks, and review does: that a declared share's why is
true, a definer function's as a view's; that the powers a feat names in `cella.reading`, which its
policies ask through `cella.circles`, are the ones that should read its
rows; that a graft's `cella.reach` opens no more than it says, and that
its `keys` give the keys its `fn` answers true for, as
`account_transaction.holds` reads `held` so they cannot differ; SQL built
at run time; and a server that reads past the port, since the host sets
the reader ([trust](../trust.md#current-limits)).

A graft reads the feats it joins only through their published queries,
views or functions, which read as their reader, never their tables,
itself or through a function of the feat's that reads them, in its
migrations and in the SQL its server TypeScript sends alike, and a
guard that must
judge the whole reads a feat's guard query, which only `cella_guards`
may read (*enforced*, with no exception,
[permission propagation](grafts.md#permission-propagation)), so a graft's query shows each end only
to whoever reads it.
