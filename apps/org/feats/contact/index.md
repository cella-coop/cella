+++
title = "Contact"
updated = 2026-12-26
+++

The organisations and people the coop deals with: its CRM. Companies
and people share one collection, so a person at a company is a contact
whose `parent` is that company. A contact is a record the coop keeps
for itself; an invoice copies the name and address it bills when it is
issued, so editing a contact never changes an issued invoice.

A client is a contact the coop bills: a role the contact holds, its
`client` field, and not a collection or a kind of its own. A company or
a person is a client while it holds the role, at one stage of the
role's lifecycle, and no client once the role is cleared.

## Entities

| Entity | Fields | Notes |
|---|---|---|
| contact | `id`, `kind`, `person?`, `name?`, `form?`, `email?`, `phone?`, `address?`, `parent?`, `tags[]`, `client?`, `archived`, `body?` | `kind` is `company` or `person`; a person contact names its core person by address, `person`, and a company its own `name`, `email` and `phone`; `client` is the client role's stage, none for a contact that is no client |
| address | `street`, `city`, `region?`, `postal_code`, `country` | `country` is ISO 3166-1 alpha-2 |

A contact of kind `person` is a core person
([person](../../core/feats/person/index.md)), as a member or a worker is:
`contact.contact.person` is a foreign key into `person.person`, the
person's name, email and phone are core's, and the contact keeps what
the coop knows of them as a CRM, their company, tags, address, client
role and notes, its body. Adding a person contact names a person the coop
already knows, or makes one by address in the contact's own
transaction, as an invitation or a hire does; a client who is also a
member is one person, seen three ways. A company is no person and keeps
its own name, email and phone. Each human is one entry in People, a lead, a client's
accountant or a member alike; a person with no account keeps empty
devices, keyring and rights. Removing the contact feat leaves its
people in People, unlinked (corollary 3.3).

`parent` names another contact in this collection. `form` is the contact's
legal form (`SCIC SA`, `association`, `commune`), which decides its rate
at Lanterne and, at rung 3, its e-invoicing route. A company's name,
email and phone, and every contact's address, are registered as
personal data, of class `contact`, by its id (`003-personal.sql`):
every write commits to them in the log and keeps them in the vault, and
erasing a person redacts them. A contact's notes are its body, and
personal too, since what is written there is about the person or party
it is: its `body` is registered of class `contact` by its id
(`006-body.sql`), so a save's entry keeps its commitment alone, its
snapshot sealed in the vault under the contact, and erasing a person
redacts their notes with the rest ([personal
bodies](../../core/libs/body/index.md#personal-bodies)).

## The client role

The lifecycle is the client role's: a contact that is no client has
none.

| Stage | Meaning |
|---|---|
| lead | a prospect, not yet billed |
| active | billed in the last year, or under contract |
| inactive | no work for a year |

The feat's own `update` sets the role, moves it between stages and
clears it, its `client` field one register like the others, so a
contact becomes a client, or stops being one, without leaving the
collection. Only a client is billed: `contact-invoice` links an invoice,
and `contact-project` a project, to a contact holding the role, and
refuses any other. Clearing the role leaves the links already made.

Every contact, client or not, is archived rather than deleted:
archiving hides it from lists and keeps it for the books, and a
contact is never deleted while an invoice names it. A person's contact
details are erased on request, the core person's with them, which archives the contact and leaves the
company and the invoices intact.

## Commands

| Action | Label | Atomic | Why |
|---|---|---|---|
| `POST /api/contact/add` | confluent | each item alone | the last writer wins; each contact added stands alone, as an import's lines do |
| `POST /api/contact/update` | confluent | the caller's choice | the last writer wins |
| `POST /api/contact/archive` | confluent | each item alone | the last writer wins; archiving one contact touches no other |
| `POST /api/contact/erase` | ordered | each item alone | erasure wins over every update, whichever arrives first; each erasure is one person's right |
| `contact:body:save`, its notes | confluent | all or nothing | each save carries the whole merged snapshot, so the later receipt holds every edit before it |

Every command takes a list of items and answers one shape, `Called`
([plural calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)):
what applied, the items' values in the call's order; what was refused,
each item by its place with its reason and fix; and the one entry that
logged the call. Its label in `shared/models/commands.ts` declares
`atomic`, as the table says: an add, an archive or an erasure of
several contacts applies each one its handler and guards let stand, an
update of several is all or nothing unless its caller asks each item
alone, and a body's save is all or nothing, one body at a time. A call
of several is one entry, signed once; a call of one is the entry it
always was.

Each form on a contact's page declares its fields beside its reader,
in `server/api/index.ts` and `body.ts`, and a command's flags, and its
body in the description, are those fields
([rest](../../../../_corpus/doc/architecture/shells.md#rest)): the client
role's `client`, one of lead, active and inactive, a page's left empty
or a body's left out setting none; a body's save core body's
`snapshot`, required, `base` and each `contributor`; and an archive
none, its record the contact. So `cella contact update --help` lists
them, and a flag or a field none declares is refused before anything
is signed.

Each field is its own register, so two members updating different fields
of one contact both keep their change, and two updating the same field
resolve to the later receipt. Nothing a contact write changes is read by an
ordered write's guard, so none of them waits. A write over a
contact not there is refused by its handler before its payload is
built, in its guard's words: `no contact <id>. Name a contact the coop
holds.`

## Powers

| Action | Power | Lanterne |
|---|---|---|
| add, update | `edit-contact` | every member, through the `member` role's mandate |
| archive | `edit-contact` | every member, through the `member` role's mandate |
| erase | `erase-personal-data` | the manager |
| `contact:body:save`, its notes | `discuss` | every seat, in every circle |

`002-powers.sql` registers the power in `cella.power`, and the
membership feat checks it as any other: a power every member holds is
granted through a mandate on a role every member is seated in, never
allowed by omission, so a non-member's or a suspended member's device is
refused.

## Invariants

- a contact's `parent` is a company, never itself, never a person;
- a contact's `client` is a stage of the client role, or none;
- a person contact names a core person and keeps no name, email or
  phone of its own; a company names none and keeps its own name;
- a person's personal data, their contact's notes among it, is committed
  to the log, never written into it.

What it does not own: which invoices bill a contact (`contact-invoice`),
which projects it commissioned (`contact-project`).

## What it does not know

Contact knows no invoices, projects or payments. What a contact owes is read
through the `contact-invoice` graft. Duplicates, two members adding the
same company, are merged by hand.

## Schema

`contact` (`server/drivers/pg/`): `contact.contact`, with the fields above, the
address as JSON and `client` the role's stage or NULL; `person` a
foreign key into `person.person`, checked at the end of the transaction,
since a fold applies the contact's own state before core person enters
them. A trigger refuses a parent that is not a company (SQLSTATE
`09000`), and another, `contact.person_is_core`, a person naming no
person or keeping a name, email or phone of their own, which are
core's, and a company naming a person or no name; a check refuses a
contact its own parent, and another a `client` that is no stage. The
view `contact.named` reads every contact with its name, email and phone,
a person's from core under core's row-level policy, a company's its
own: the collection and the grafts joining the contacts read it. The
app role may select, insert and update; the guards role,
`cella_guards`, may select.

`contact.erases`, on `contact:contact:erase`: the contact is a person, and
the write erased their contact data, and their core person's contact
details, and nothing else.

Its conditions are contact's rules, declared once as data in
`shared/models/rules.ts` ([guards from
rules](../../../../_corpus/doc/architecture/record-changes.md#guards-from-rules)), in
that order: the contact is there, it is a person, and the erasure is of
its contact data and of its core person's contact details, each its
subject and then what it erased. What it erased is JSON the guard
compares as `jsonb`, which the builder has no term for, one JSON having
many texts: those two rules are `sqlOnly`, their `WHEN`s SQL's. The driver,
`server/drivers/pg/rules.ts`, lists each guard contact registers, this
one with the columns its rules read and its body's three `sqlOnly`, and
`_tests/conformance.test.ts` (`cella test conformance contact`)
holds the guard's `WHEN`s equal to its rules compiled and its `THEN`s
to their words, and refusing and allowing as `decide` does, in the
same words, over generated states. Each rule says its reason and its
fix, a `sqlOnly` rule's among them, so a refusal reads the same in the
preview and from the notary: `mill is a company, and its data is not
personal. Erase a person's contact data alone.` It names a contact by
its id only as a company, since a person's id may spell their name
([conformance](../../../../_corpus/doc/architecture/record-changes.md#conformance)).

Every record names its owning circle, `circle`, a foreign key into
core's circles ([owning
circle](../../../../_corpus/doc/architecture/sql.md)): the root's, the
assembly's, unless the write that makes it names another.

`contact:contact:archive`, `contact:contact:update` and
`contact:contact:erase` judge their power over the contact's own
circle, read by `contact.owning(jsonb)`, the one the body's save
registers, never over a circle their payload names
(`circle_person.register_owning`, [permission
propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Folds

Each action folds by `server/drivers/pg/005-folds.sql` ([folds](../../../../_corpus/doc/architecture/commands.md#folds)):
an add, the contact under the id its entry names, a person contact by
the address its `values` name, whom core person's fold enters after it
by the commitments its `entered` carries (`person.fold_contact`), so an
add's entry carries the version of core's person's `entered` beside
its own `added`, both registered in `005-folds.sql`; an
update and an archive, its fields, each set to the value its entry
keeps of the fields it names and every other left as it was, a
personal one as its commitment, written `redacted`, as JSON in the
address. An erasure archives the person, and the erasures its entry
keeps, folded after it (`cella.fold_erasures`), drop the commitments to
their contact data and their core person's contact details and redact
them, as the notary did.

Its evolve (`shared/models/evolve.ts`) makes a contact from its
domain events as its folds do: added under its id, of the kind, person
and name its entry keeps, `company` where it names no kind, with the
fields it names; updated and archived, the fields its entry names set
and every other left as it was; erased, archived; each personal value
as the commitment the log keeps, every commitment an entry made kept
beside the one its column holds, as the fold keeps them, and an erasure
of the contact's `contact` data taking them. It refuses what
`contact.person_is_core` refuses, a person keeping a name, email or
phone of their own or a company with no name, and an add of a contact
there or an event on one not there. `step` makes the same contact
unjudged, and `breaks` says why one it leaves would be refused, in the
triggers' words, which a handler judges before it appends. Its body,
which a body's save folds apart, and its circle, the assembly's, it
leaves out. It replays a log
from the contacts its founding carried, each event upcast from the
version its entry was written at, as the notary stamped it (`$v`), to
the latest before evolve sees it ([domain events over
time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)),
and every e2e scenario folded
holds it equal to `contact.contact`, row for row, each commitment as the
fold applied it
([replay equality](../../../../_corpus/doc/architecture/getting-there.md#replay-equality)).
`_tests/evolve.test.ts` (`cella test slice contact`) folds a
fixture log by these folds and replays it by evolve, and finds the same
contacts; `_tests/against.test.ts` holds that the comparison
names a contact the replay misses, one it holds alone and a changed
column.

## Handlers

`add`, `update` and `archive` (confluent) set the given fields from a
fixed list of columns: `update` sets or clears the client role as any
other field, and `archive` sets `archived`. `add` of a person runs core
person's `entering` in its transaction, which brings in a person new to
the scope with the name, email and phone it gives, and its payload then
carries them as `entered`, each committed to as core's; a person the
scope knows keeps theirs, and the payload carries none. At rung 1 the
server applies writes in receipt order, so the last write to a field
wins it, field by field. The log keeps the contact's id, the names of
the fields a write changed and their values, each personal one as a
salted commitment. `erase` (ordered) archives a person and submits two
erasures of class `contact`, the contact's own as `erasure` and their
core person's as `details`, which the notary carries out as it settles:
their values and salts deleted from the vault, their fields redacted,
any later value for them refused. Their name, of class `profile`, is
core person's to erase.

`add`, `update`, `archive`, `erase` and the body's `saveBody` each
take a list: a command maps each item to the write its command made of
one and runs them as one call (core db's `call`), the atomic its label
declares, `update` the caller's too: item by item, each in its own
savepoint, so a second add of one id in a call is refused as an add
over an id the coop holds is, and a second write over one contact,
loaded before the first moved it, as an append over a moved contact. Each item (`server/handlers/contact.ts`) loads, decides,
evolves and appends, as expense's do ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)).
An update, an archive and an erasure load the contact the command names
as its reader, before the write's transaction, and one not there, or one
they cannot read, is refused there in the same words, `no contact <id>.
Name a contact the coop holds.`;
the write reads who writes and the verdict date inside it. An add reads
whether the coop holds its id inside its transaction, which sees every
contact, since an id must be free of all of them, and is refused there. Decide reads the command as the domain
event its entry will be, each personal value the commitment the notary
makes as it settles, evolves the contact by contact's own evolve
(`shared/models/evolve.ts`), and judges what it leaves: a
contact breaking what `contact.person_is_core` and its CHECK hold is
refused in their words, a person given a name, email or phone, a
person naming no person, a company with no name or naming a person, a
contact its own parent; and an erasure by contact's rules
(`shared/models/rules.ts`), a company's in the rule's words.
The append writes what evolve left, each field but a personal one where
evolve changed it, and each personal value the write gives as it gives
it, the vault keeping it; a contact's version is its every column but
its body, as it was loaded, so an append over a contact another write
moved since changes no row and is refused. An add inserts the contact
evolve makes from none. The triggers and the guards still judge the
write as the notary settles it, the authority. A body's save
(`server/handlers/body.ts`) stays the body's: it loads the contact as
its saver first, one they cannot read refused as one not there.

The handlers reach the database only through one port, `Contacts`
(`server/ports/`, [ports and
drivers](../../../../_corpus/doc/architecture/package.md#ports-and-drivers-laid-out)),
opened on the reader's connection for a load and on the write's
transaction for the rest: to load a contact as evolve holds it with its
version, read who writes and the verdict date, append what evolve left, read its circle, and lock
and save its body. Its pg driver, `server/drivers/pg/contacts.ts`,
holds their SQL; the api binds each handler to it
(`server/api/writes.ts`), so the shell, the importer, the
`contact-invoice` graft's test and every write a test calls take no
port. Its query by id, `contact(db, ids)`, takes the ids it reads and
returns their contacts, one the reader cannot read or that is not there
left out; `contacts(db)` returns every one not archived.

`_tests/contact.test.ts` (`cella test slice contact`): each handler
writes the contact evolve leaves, which its entry folds back to,
refuses a write its triggers or rules refuse before it writes anything,
and refuses an append over a contact another write moved since it was
loaded; a call of several is one entry, signed once, applying each item
the handler lets stand where it is not atomic and none where it is,
its refusals by place with their reasons, and a call where nothing
applied is no entry. `add` runs core person's `entering` on the transaction, as core
person's published write.

## Shell

The `contacts` collection, archived ones left out, each with its client
stage, blank for a contact that is no client. Its `Clients` view, beside
`All`, keeps the contacts holding the role, a condition on `client` the
address keeps (`/contacts?v=clients`). A contact's page, its
header's crumb its id, its kind and form among its properties, shows its
role and sets it (`update`, the `client` field alone, a stage or none),
and Archive is the header's write (`archive`), which hides it from the
collection; an archived contact reads `archived` among its properties
and offers Archive no more. Both show their result at once, predicted
by its evolve (`intended`, [immediate
intent](../../core/libs/ui/index.md#immediate-intent)) until the write's
answer reads the contact again: Set role, the stage its form names, or
none for its empty choice; Archive, the contact archived. Refused, the
contact returns as read and the page's outcome gives the guard's
reason. Its personal values, which evolve holds as commitments, and its
body and threads stay the page's, which neither write changes.
`_tests/intended.test.ts` (`cella test slice contact`) holds
that setting the role shows the stage its form names and clearing it
none, all else as read, that archiving shows the contact archived, that
a stage no role has is predicted by none, and that the add, the erase
and a body's save are predicted by none; in Chromium, Firefox and
WebKit (`_e2e/contacted.test.ts`, the shell's, `cella test e2e
contacted`) Hugo sets the role of a company he added and presses
Archive while its posts are held back, and the contact reads a lead and
archived at once, before anything reaches the log; let through, both
settle with no mark. With the assembly's members' mandate for `edit-contact`
scoped to Web's records while a second Set role is held, his write is
refused, and the contact returns to the stage last read, the outcome
giving the guard's reason. Its actions are `plural` (`@cella/org-db`): a
form's post calls its command with one item and answers its write's
outcome, and a post of `items`, over REST or by `send`, calls it once
with them all, answering 200 where any applied and 422 where none did,
each refused item by its place with its reason ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)).
Its notes are its body, one place for them: there is no note field
beside it, and no Save button, since core body's editor saves at a
pause and on leaving, by `contact:body:save`. A person
contact's page
reads their name, email and phone from core and links their entry in
People among its related. Its page is laid out as `panels` ([record page
layout](../../../../_corpus/doc/architecture/the-shell.md#record-page-layout)): it
opens on its Client role, a panel, then its Notes, its body. The two tabs after the first, which this feat chooses, list
collections scoped to it: the projects it commissioned, in Projects
(`contact-project`), and the invoices that bill it, in Invoices
(`contact-invoice`).

## Import

Contacts from another tool's list, a CSV with the columns `name` and, if
it has them, `kind`, `form`, `email`, `phone` and `tags`: the
importer `contacts`, each line a `contact:contact:add` as the importing
member, a call of one, which makes a contact that is no client. A contact the coop
holds already, by its name, is refused. A person among them is a core
person known by their email as their address, so a person's line with
no email is refused; it is labelled by their line, never their name
([import](../import/index.md)).

## Code

Contact is laid out ([where code lives](../../../../_corpus/doc/architecture/code.md)):
its folders are its layers. Its package sits at its own folder, its
`package.json` beside this doc and its `feat.toml`, its code in
`client/`, `server/` and `shared/`, each file in its layer, its
`_tests/` beside them, and no `core/` and no `src/`.

| Folder | Layer | Holds |
|---|---|---|
| `shared/models/` | models | the contact, its kinds and the client role's stages, its domain events and their evolve, what its page's writes intend by it, its actions, its body's save and its rules; `./models` |
| `server/ports/` | interfaces | `Contacts`, what its handlers need of storage |
| `server/handlers/` | handlers | `add`, `update`, `archive` and `erase`, and the body's save, each handed its port |
| `server/drivers/pg/` | drivers | all of its SQL, its migrations and its analytical contract; the `Contacts` port over `contact.contact`, its reads of contacts, its body's reads, its rules compiled to its guards' SQL, and its folded contacts compared for replay equality |
| `server/api/` | api | its slice, its writes bound to the pg driver, its importer, its body's mount, its published query and its analytical contract; `./api` |
| `client/components/` | components | `Client`, a contact's client role, and `Archive`, the header's write |
| `client/api/` | bindings | the handle of its `contacts` collection, in `collections.ts`, by which other slices extend or list it and its views mount it, and its page's tabs, `contactsTabs`, by which a block names the tab it sits in; `./bindings` |
| `client/api/views/` | app | its views by core's specs, the `contacts` collection, its dashboard of clients and its page, which the shell mounts by spec; `./app` |

## Lanterne

Nine contacts: the eight organisations Lanterne works for, mostly coops,
associations and small local firms, each an active client, and Margaux
Roux, a person whose `parent` is Les Halles, who runs its online shop
and is no client, since Lanterne bills Les Halles and not her. She is a
core person (`person.toml`), in People with no chip; what Lanterne knows
of her, its notes on her, is her contact's body. Each contact's notes
are its body, which the seed writes from `contact.toml`, carried by the
founding as every personal value is, its commitment in the log and its
snapshot in the vault, so no contact's notes are in Lanterne's log:

| Contact | Form | Work |
|---|---|---|
| Les Halles Paysannes | SCIC SA | brand refresh and an online shop in four milestones |
| Ville de Clairval | commune | the town website to RGAA accessibility, won by tender |
| Nuvola Énergie | SCIC SAS | a monthly marketing retainer |
| Compagnie Mauve Horizon | association | season posters and brochure; three months overdue |
| Vélo Solidaire | association | brand identity at the solidarity rate |
| Maison Ferrand | SARL | packaging for a range of six |
| Fondation Terres Vives | fondation | annual report and microsite |
| Atelier Ondine | SAS | an online shop, fixed price |

Associations pay the solidarity rate under the internal rules, so a
contact's form matters to the rate card.

## Queries

Its published query ([queries in SQL](../../../../_corpus/doc/architecture/package.md#queries-in-sql)), `contact.named`, a view of `server/drivers/pg/001-contact.sql`, reads each contact by the name and details it goes by, core person's for a person contact, its kind, its client stage and whether it is archived, as its reader reads it, under the row-level policies of its table and of core's people. A graft joining the contact feat reads it only through it, never its table ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)): contact-project and contact-invoice do. It is declared among its calls, in `server/api/queries.ts`, its circle, id, kind, name, client role and archiving, its name personal, and the web shell serves it as any query.

## Analytics

Its [analytical contract](../../../../_corpus/doc/architecture/sql.md#analytical-contracts), `server/drivers/pg/analytics.sql`, publishes `contact.contacts` to the analytics shell: each contact, by kind, client stage and whether it is archived. A company's name is shared; a person contact is shared by the address core person knows them by, whose name is core's, and no contact details are shared. It is scoped by `circle`, the circle that owns the contact. Its view is declared a published query, in `server/api/contract.ts`, which the web shell serves through the port as the analytics shell reads it.

It declares one [query](../../../../_corpus/doc/architecture/package.md#queries-in-sql) of its own beside it, `contact.readable`, in `server/api/readable.ts`: each contact its reader reads, its id and its circle, reading as its reader, by which a command that names a contact loads it as its reader ([handlers](../../../../_corpus/doc/architecture/code.md#handlers)), and a graft joining it reads it ([permission propagation](../../../../_corpus/doc/architecture/grafts.md#permission-propagation)).

## Body

A contact keeps a body, its notes, the one place for its free-form text, a Loro snapshot of core body's blocks, saved by `contact:body:save` (`server/drivers/pg/006-body.sql`). It is personal, registered in `cella.personal` beside the column, so its save hands the snapshot to `cella.body_logged` and its fold sets it by `cella.body_folded`: the entry keeps its commitment alone, and a fold leaves the body null under it ([personal bodies](../../core/libs/body/index.md#personal-bodies)); once a person contact is erased, their notes read as erased and a later save of them is refused. A save needs `discuss` in the record's circle and that the saver reads the record, by the terms of its row-level policy rather than the whole state a write's transaction sees (`contact.legible`), and `based` refuses one that did not merge the body it replaces.
