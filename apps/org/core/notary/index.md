+++
title = "Notary"
updated = 2027-01-01
+++

The `cella` Postgres extension (pgrx, Postgres 18): the notary and the guard primitives as SQL, in schema `cella`. Every item is a thin wrapper over `cella-guards` (`core/libs/guards/rs`) with no logic of its own, and the whole SQL surface is declared in one file, `rs/src/surface.rs`, whose header lists it; `rs/src/notary.rs` is the SPI plumbing `submit` and `verify_log` need.

The notary is the scope's office for every action, and a layer under every feat rather than a feat: it holds no collection and has no actions of its own. It signs a receipt when an actor's attempt arrives, runs the guards that attach to it, then signs a numbered verdict, and appends after it, in the same transaction, the effects that decision carries, each an entry citing it ([below](#effects)); it never decides an outcome, which is computed from the signed votes and can be computed again by anyone holding the log. Moving a scope's notary is moving its database to another host, a rung-6 concern ([ratchet](../../../../_corpus/doc/ratchet.md#moving-a-notary)); peers, other scopes' notaries, arrive with federation at rung 5.

## Surface

| SQL | What |
|---|---|
| `cella.amount` | positive minor units of the currency its document carries, its text that count (`1250`), with `=`, `<>`, `<`, `<=`, `>`, `>=`, `+`, a btree class and a cast from `bigint`; no cast to `numeric`, which needs a currency |
| `cella.amount(bigint)`, `cella.minor(amount)`, `cella.allocate(amount, bigint[])` | construct, unwrap to its minor units (`cella.cents` before 0.14.0, renamed in place), split exactly by weights |
| `cella.currency`, `cella.exponent(currency)` | the currencies, `(code, exponent)`: each ISO 4217 code and its count of minor digits, 2 for EUR, 0 for ISK, 3 for KWD, readable by all and changed only by a new version; and a code's exponent, refused for a code the table does not hold, from 0.14.0 |
| `cella.parse(typed, currency)`, `cella.decimal(minor, currency)`, `cella.to_numeric(amount, currency)` | a decimal string as signed minor units at its currency's exponent, `12.50` in EUR `1250`, a decimal past it refused (SQLSTATE `22000`), never rounded; minor units back as that decimal; and an amount's exact value in major units, each over `cella.parse_minor(typed, places)` and `cella.decimal_minor(minor, places)` (`cella_guards::parse_minor`, `decimal`), from 0.14.0 |
| `cella.digest(text)`, `cella.digest(bytea)` | the plain BLAKE3 of the text's UTF-8 bytes or of the bytes, as `b3sum` computes it; immutable, so a generated column may hold it |
| `cella.lthash(text)`, `cella.lthash_add(a, b)`, `cella.lthash_times(a, k)`, `cella.lthash_zero()`, `cella.lthash_sum(bytea)` | the multiset hash the fold keeps of each state table, LtHash16 (`cella_guards::multiset`): an element's hash, its BLAKE3 output under a key of its own extended to 2048 bytes, 1024 lanes of 16 bits; the lane-wise sum of two modulo 2^16, a null the empty multiset; a hash times a count, `-1` its inverse; the empty multiset's; and the aggregate summing a column of them. Immutable, from 0.12.0 ([architecture](../../../../_corpus/doc/architecture/commands.md#folds)) |
| `cella.document_canonical(bytea)`, `cella.document_hash(bytea)`, `cella.document_text(bytea)` | a Loro snapshot's canonical JSON, its BLAKE3 and its plain text (`cella_guards::document`); immutable, so a document version's generated columns hold them; a snapshot with no canonical form raises SQLSTATE `22000` |
| `cella.consent(member, stance, receipt)`, `cella.majority(…)`, `cella.share(member, stance, receipt, num, den)` | aggregates; each member's highest-receipt stance counts, so they take no `ORDER BY`; `share` passes when at least `num` in every `den` of the stances for and against are for |
| `cella.verdict_date()` | the transaction's verdict date, fixed at first use and recorded by `submit` |
| `cella.receipt()` | the transaction's receipt number: one write, one receipt, taken at first use from a sequence; a rolled-back write leaves a gap here, never in the log |
| `cella.begin(op, actor, signed)` | opens a write, after `BEGIN` and before its state, once it has checked `signed`, the envelope `submit` takes: the member's signature over the scope, the action, the actor, the device, the salted request's digest and the nonce, that no receipt of the device holds the nonce, and that the keyring holds the device as a current key of the actor, but on an empty log and for an op `cella.enrols` lists, which begins reading as its reader; the transaction may write the registered state tables, reads as a write's (`cella.writing()`), and commits only with the verdict `submit` appends for the same action, actor, device, nonce and signature ([below](#bound)); one per transaction |
| `cella.rehearse(op, actor, device)` | opens a dry run's write, as `begin` does but unsigned: its state may be written, items opened and judged, and it reads as its reader, never as a write's; `submit` settles none, so it ends rolled back ([below](#bound)) |
| `cella.begin_as_scope(op, request)` | opens the scope's own write, the one kind no person signs: refused, naming the op, for an op `cella.scope_acts` does not list; otherwise signs `request` as the scope with the key in office, its actor the scope's address (`cella.scope`) and its device the key's public half, under its own tag ([signatures](../../../../_corpus/doc/signatures.md#an-action-the-scope-signs)), with a salt and a nonce drawn from Postgres's strong random source, begins the write with it as `begin` does, and returns the envelope `submit` takes ([the scope's own action](#the-scopes-own-action)) |
| `cella.submit(op, payload, actor, signed)` | settles a call of one: refused in a write where `cella.item` opened an item, which only the call's `submit` settles ([below](#calls)); checks that the transaction began this write, the member's signature, that the payload restates the request, the device and the nonce, runs the action's guards, signs the receipt and appends a numbered, signed entry; returns `(verdict, state, reason)` |
| `cella.item(place)` | opens the item at `place` in the call this transaction began, first in the item's own savepoint and before its state: every row the trigger counts until the item is judged is that item's; refused where no write was begun or its call was submitted, where `place` is not the next in the call's order, where the savepoint already opened an item or another item is open, or at the call's own level ([below](#calls)) |
| `cella.judge(payload)` | judges the item its savepoint opened by `cella.item`, last in that savepoint and after its state: takes the head's lock, commits the item's personal values under the call's receipt and runs the op's guards on it, as `submit` does; a refusal raises SQLSTATE `09000`, and an item judged in a savepoint rolled back is judged no longer ([below](#calls)) |
| `cella.submit(op, items, refused, actor, signed, atomic)` | settles a call of several items as one entry, signed once: `items` its payloads in the call's order, `refused` those its handler rolled back, each `{item, reason, fix}`, and `signed.request` the call's requests, one per item; checks what `submit` checks of a call of one, each item restating its request, and that the items applied are those `judge` accepted, in order; returns `(verdict, state, reason)` ([below](#calls)) |
| `cella.follow(op, payload, cause)` | appends an effect: an entry with no signature of its own, on the authority of entry `cause`, which this transaction appended and whose op `cella.follows` lets `op` follow, its payload naming no `$cause`, which no request signs; runs the op's guards as `submit` does; returns `(verdict, state, reason)` ([below](#effects)) |
| `cella.begin_import(key, source, slices)` | opens an import, after `BEGIN` and before its state: `cella.open_import` opens the batch the key's mandate covers and retires the key; until it commits, the transaction may write the registered state tables of the batch's slices alone, and commits only with its batch; returns the import's id ([imports](#imports)) |
| `cella.submit_import(batch)` | appends the import's batch in one go or refuses it whole: each entry `{op, payload, signed}` signed by the import key, its actor the grantee, checked for its shape and its provenance and judged by no guard, a receipt and an entry each; returns `(verdict, state, reason)` per entry, in the batch's order ([imports](#imports)) |
| `cella.forgo(op, cause, why)` | records an effect its guards refused, or one forgone with a required effect refused, after its savepoint rolled back: an entry citing `cause`, an entry this transaction appended, settled or forgone, recorded forgone, its logged payload `{"reason": why}`; returns `(verdict, 'forgone', why)` |
| `cella.cause()` | the number of the entry the effect `follow` is judging cites; NULL outside it |
| `cella.action()`, `cella.actor()`, `cella.device()` | the action `submit` or `follow` is judging, its id, its actor and their device, for guards to read; NULL outside it, and the device NULL for an effect, whose actor is its decision's |
| `cella.by_scope()` | whether the write being judged is the scope's own: its actor the scope's address and its op one `cella.scope_acts` lists, which the notary accepts only signed by the key in office; false outside a write, and for an effect whatever its decision, for guards to read ([the scope's own action](#the-scopes-own-action)) |
| `cella.signed(n, request)` | whether a request is what receipt `n`'s member signed: salted with the salt the receipt keeps, its digest is the one their signature names; NULL for no such receipt or one from before 0.3.0; the owner's |
| `cella.verify_log()` | rechecks the chain, every receipt, every signature, the member's and the notary's, each under the key in office at its entry as `cella.signer` keeps it, and the head, and every signed head by the signatures whose algorithms it knows; it never reads the key file, so a log verifies after its key is rotated or lost. It reads the log ten thousand entries at a time, each page in an SPI connection of its own, its rows read in a child of SPI's context, so the values pgrx copies out of them land in SPI's, which the connection frees before the next page; read in SPI's own, they would land in the transaction's and stay to the end of the call. So it holds one page whatever the log's length: whole, a million-entry log verifies in the memory its last ten thousand entries take |
| `cella.verify_log(after)` | the same over the entries after entry `after`, the end of a write, chained from that entry's hash as it stands; each receipt keeps the entry that names it (`cella.receipt.entry`), which `submit` writes with it under the head's lock, so every receipt keeping an entry after `after` must be one an entry it walked names, read up the receipts' index of the entries they keep, and a receipt no entry names keeps none, which the index of those finds wherever its number falls, before the checkpoint's receipts or after them; a write numbers its receipt before it locks the head, so an entry may name a lower number than the one before it, which verifies. It reads no entry and no receipt before entry `after`'s, so it costs what follows `after`, not the log's length. Where a checkpoint the fold recorded is trusted, a verification starts there, never from the first entry ([folds](../../../../_corpus/doc/architecture/commands.md#folds)) |
| `cella.notary_key()` | the public key of `cella.key_file`, which signs the next entry |
| `cella.head`, `cella.log`, `cella.receipt`, `cella.receipt_seq` | the log, its head row and its signed receipts |
| `cella.signer` | every key the notary has signed with: its id, its public key, `algorithm`, the algorithm it signs in, named as it is registered and never read off its length (`ed25519`, the key in office's for now), and `since`, the first entry it signed; each receipt and entry names its signer by `key` |
| `cella.signer_key`, `cella.signed_head` | the keys a signer holds beside its own Ed25519 key, `(signer, alg, public)`, its ML-DSA-65 key among them, each kept the first time it signs a head; and the signed heads, `(n, alg, key, sig)`: every `cella.head_every` entries the chain's hash at entry `n`, signed by the key in office in each algorithm it holds, a row per signature named by its algorithm, beside the log and outside every entry's hash ([signed heads](#signed-heads)) |
| `cella.guard`, `cella.guard_text`, `cella.keyring`, `cella.power`, `cella.follows` | the registries: guards per action and their texts, the keyring, the power each action needs, and which op may follow which as its effect, `(cause, op, owner, required, since)`, each row registered by the feat or graft that carries or reacts through `cella.lets_follow(cause, op, owner, required)`, a superuser's, from its migration, or, for a plugin along a requirement edge, which holds no SQL, by `cella migrate`, owned by the plugin, letting each of its owner's public ops follow each of its host's, `required` saying the cause stands only with the effect from entry `since` on, the first after the row was registered or its requirement changed ([below](#required-effects)) |
| `cella.enrols`, `cella.lets_enrol(op)` | the ops whose write enrols the device that signs it, `(op, owner)`, each registered by its slice from its migration, a superuser's, as membership registers `membership:member:accept`: `begin` opens such a write with a device the keyring does not hold yet, reading as its reader to its end, and refuses any other op's ([submit](#submit)) |
| `cella.scope_acts`, `cella.lets_scope_act(op)` | the ops the scope signs itself, `(op, owner)`, each registered by its slice from its migration, a superuser's, as the motion feat registers `motion:motion:close`: `begin` and `submit` accept the scope's key on such an op alone and refuse it on any other, naming it ([the scope's own action](#the-scopes-own-action)) |
| `cella.state`, `cella.notarise(tab)`, `cella.notarised()` | the registered state tables, `(schema, tab)`; registering one, a superuser's, which installs on it the notary's trigger; and the trigger, which refuses a row no begun transaction writes ([below](#bound)) |
| `cella.span`, `cella.spans(op, n)` | the registry of the one function naming the slices an entry may write, `(fn, owner)`, a superuser's to register; and the org core's, which it registers: the schemas entry `n` of `op` spans, read from its folds ([below](#span)) |
| `cella.retention`, `cella.personal` | the retention classes, each with its clock in years, whether the law keeps it (restricted) and its basis; and the columns holding personal data, `(schema, tab, col, class, subject, owner)`, each registered by the feat or graft owning the table, `subject` naming the column that says whose it is. A trigger refuses a column that does not exist or that erasure could not redact: NOT NULL and neither text nor JSON |
| `vault.key`, `vault.secret`, `vault.erased`, `vault.swept` | the vault ([below](#the-vault)); only the owner reads it, but `vault.erased`, which everyone may read |
| `cella.opened(n)` | entry `n`'s logged payload with its commitments opened: the value, `restricted` or `redacted`; the owner's, which the app reaches through `cella.disclosed` |
| `cella.vault_sweep()` | erases the restricted data whose clock has run out on the verdict date; a superuser's, run by `cella vault sweep` |
| `cella.vault_rewrap()` | seals every vault key under the wrap key of `cella.vault_key_file`, moving each that opens only under `cella.vault_key_previous` and naming its new wrap key, and returns how many moved; a superuser's, run by `cella vault rewrap` |
| `cella.vault_reerase(erasures jsonb)` | carries out again each erasure of a list, as `cella backup` writes it, that the vault holds no tombstone for: deletes the subject's keys and sealed values of each erasable class, restricts each restricted one, redacts their columns and writes the tombstone, with the erasure's date and no log number, since the entry that made it is past the restored head; returns how many it carried out, and run again carries out none. A superuser's, run by `cella restore` before the database opens to the app ([operations](../../../../_corpus/doc/operations.md#backups)) |
| `cella.redacting()` | whether the notary is redacting right now: the one change a record that never changes takes, which a feat's trigger keeping a row fixed lets through, and a fold replaying a write's redaction (`cella.fold_redacting`); no role can set it but by that superuser's setting |
| `cella.redact(subject, class)` | the owner's: sets a subject's registered columns of a class to `redacted` (text), `"redacted"` (JSON) or NULL |

The org core's SQL beside the extension (`sql/`) adds the app's role, the
guards' and the analytics', who reads ([below](#reads)), the folds, a body's personal mode ([personal bodies](../libs/body/index.md#personal-bodies)) and a document's line arithmetic, so the extension ships no new version for them. It is the one core SQL that makes `cella.*` and reads the clock ([architecture](../../../../_corpus/doc/architecture/sql.md)):

| SQL | What |
|---|---|
| `cella.reader()`, `cella.writing()` | the person this transaction reads for, from `cella.actor`, which the server sets from the session; and whether it is a write's: true only in a transaction `cella.begin` opened after checking its signature, its device a current key of the actor, read from the notary's own begun state, until it commits or rolls back, a savepoint rolled back past the begin undoing it, or where a superuser set `cella.writing` ([settings](#settings)); a rehearsal reads as its reader |
| `cella.authority`, `cella.reading`, `cella.reach` | the registries of who reads: the functions saying whether a member holds a power on a day, which owning circles its mandates cover, and, where it gives one, the circles an op's payload changes or binds, `(op, payload) → TABLE (circle text, power text)`, each with the power asked over it, the owning circle of the record it concerns first, as the power's guard resolves them, core's circle-person graft's; the powers that read a feat's rows, `(what, key, power, owner)`; a graft's functions opening a joined feat's rows to more readers, `(what, fn, keys, owner)`: `fn` one key at a time, `(key, reader) → boolean`, and `keys`, where the graft gives it, the same answer as a set, `(reader) → text[]`; a reach registered in another shape is refused as it is registered |
| `cella.may(power[, about])`, `cella.covered(power)` | whether the reader holds the power on the verdict date, as the authority says, by a mandate whose scope covers the circle `about`, or by any mandate where it names none; and the owning circles their mandates for it cover that day |
| `cella.circles(what)`, `cella.sees(what)`, `cella.reaches(what, key)`, `cella.reached(what)` | the owning circles whose rows of `what` the reader reads, by the powers that read them; whether they see every row: a write's transaction, or a current role past row-level security (a superuser's tools, or a function running as its owner to sum the whole); whether they reach one row by its key: a power for that key, or a graft's function; and every key they reach, as a set, which a policy asks once per query in place of `reaches` row by row, and which is refused for a `what` one of whose reaches gives no `keys`, never answered short |
| `cella.owning(op, item)` | the circles an op's item changes or binds, each with the power asked over it, resolved as the power's guard resolved them when the write was made, by the authority's `owning`: first the owning circle of the record it concerns, read from the record where the op's slice registered how, as a comment's from its task, otherwise the circle the item names, and the root's where it names none, by the op's power; then the circle of each record its link binds, by the power that record's feat names; a circle null where its record is not there to read. Where no authority gives `owning`, one row: the circle the item names, null where it names none, by the op's power |
| `cella.disclosed(n)` | entry `n` opened, for the reader who wrote it, whom all its commitments are about where it makes one, or who holds, for each of its applied items (`cella.items`), each power `cella.owning` gives over its circle, resolved before the power is asked; null for anyone else, so an entry that commits to no one opens to its writer and its power's holders alone, a mandate scoped to one circle opens that circle's entries and no other's, and an entry an item of which concerns a record whose circle cannot be resolved opens to no holder, only to its writer and the people its commitments are about |
| `cella.jurisdiction`, `cella.base()`, `cella.fiscal_year(day)` | the org's jurisdiction record (`sql/022-jurisdiction.sql`), one row: its country, its state or province by ISO 3166-2 code within it, its locality, its base currency, a code of `cella.currency`, the month and day its fiscal year starts and the mode it rounds money by, readable by all and written once, when its database is made, by `cella migrate` from the record `cella registry` makes of `app.toml` in `jurisdiction.json` ([architecture](../../../../_corpus/doc/architecture/locales.md#the-jurisdiction-record)); the base currency, which every document carries by default, refused where no record is written; and the fiscal year a day falls in, as a range of days. Both read the record as their owner |
| `cella.jurisdiction_data`, `cella.jurisdiction_data(slice)` | each installed slice's data for the org's jurisdiction (`sql/022-jurisdiction.sql`), one row per slice, a JSON object in the shape its models declare, readable by all and written by every run of `cella migrate` from what `cella registry` makes of the slices' `models/jurisdictions/<code>.ts` in `jurisdiction-data.json` ([architecture](../../../../_corpus/doc/architecture/locales.md#jurisdictions-in-the-feats)); and a slice's row, refused where the build holds none for it |
| `cella.flag`, `cella.flagged(feat, name)`, `cella.flags()`, `cella.turn(feat, name, on)` | the scope's change flags (`sql/026-flags.sql`), one row per flag a feat's `feat.toml` declares, readable by all, written off by every run of `cella migrate`, which drops a flag no feat declares any longer ([architecture](../../../../_corpus/doc/architecture/flags.md)); whether the scope turned one on, refused for a flag the build does not declare; each declared flag, `<feat>.<name>`, and whether it is on, as one JSON object for the shell; and turning one on or off, the database owner's alone, refused for an undeclared flag. No entry carries a flag |
| `cella.accepted`, `cella.accepting(alg)`, `cella.accept(alg, until)`, `cella.refuse(alg)` | the algorithms the scope accepts for enrolling a key and signing a new write (`sql/030-accepted.sql`), `(alg, until)`, `ed25519` and `p256` with no last day as a scope is made, readable by all; why an algorithm is not accepted on the verdict date, `cella.verdict_date()`, with the fix and the algorithms that are, or NULL where it is, which the keyring and `person.device`'s enrolment read; accepting one, through a last day or with none, and taking one off the list, the database owner's alone, each refused where it would leave the scope accepting none. No entry carries the list, and an entry in the log stays valid whatever it later says ([signatures](../../../../_corpus/doc/signatures.md#the-algorithms-a-scope-accepts)) |
| `cella.round(x, mode)`, `cella.rounding_modes()`, `cella.rounding()` | a numeric to a whole number by a named mode, `half-away-from-zero`, `half-even`, `toward-zero` or `away-from-zero`, another refused; the modes; and the org's, its jurisdiction record's, read as its owner, which every rounding of money names ([architecture](../../../../_corpus/doc/architecture/locales.md#money)) |
| `cella.line_amount(quantity, unit_price)`, `cella.line_vat(amount, rate)` | a document's line arithmetic, which every feat that bills or is billed calls, and the vat library prices a write's lines by ([vat](../libs/vat/index.md)): a line's amount in minor units, its quantity times its unit price rounded to the minor unit by the org's rounding mode; and the VAT on an amount at a rate in percent (`5.50`), rounded to the minor unit, so a document's VAT by rate adds up to its lines' |
| `cella.named(ns)` | the records each of the entries `ns` is about, `(n, key, id, tab, col)`, by the name its form holds each under, each with the table a record of that name is a row of: every plain text or number under its op's thing, a row of its slice's table of that name, or under a slice its op names, a row of that feat's own table, `invoice` for `invoice:invoice:send` a row of `invoice.invoice`; and that table's key, its primary key of one column, `address` for a person; both null where the slice keeps no such table; never a commitment nor any other of the form's values. It runs as its owner, since the form is the owner's, and tells its caller every id, so it is the app's alone, which returns none to a reader: `cella.records` keeps those its reader reads, and the wake reads them all to tell each record's open pages ([presence](../../../../_corpus/doc/architecture/the-shell.md#presence)) |
| `cella.readable(tab, col, ids)` | which of `ids` the reader reads in the table `tab` by its key `col`: one read of the table as the reader, its row-level policies deciding, so what they ask of the reader is asked once however many ids; none where the reader's role may not read the table |
| `cella.records(ns)`, `cella.records(n)` | the records each of the entries `ns` is about that its reader reads, `(n, records)`, by the name its form holds each under, as `cella.named(ns)` gives them: `{"invoice": "F-2026-004"}` for `invoice:invoice:send`, `{"role": …, "circle": …}` for `circle:role:seat`. Each id is looked up in its table as the reader by `cella.readable`, its record's own row-level policies deciding, as a Ref resolves through its collection's read, each table read once for every id the entries name in it, so Activity's list costs one read per kind of record its log names, never one per entry; an id they cannot read, or whose name no table keeps, is left out, its name kept with null, `{"invoice": null}`, so Activity says the entry is about a record its reader cannot read, from its op alone, and reads nothing else of the form; an entry about no record has no row. `cella.records(n)` gives one entry's, `{}` where it is about none |
| `cella.about(op, form)`, `log_about` | the ids `cella.named` gives, as text, each item's of a call of several, a function of an entry's op and form alone, and the log's GIN index of them, the extension's, which finds the entries about a record without reading the log |
| `cella.carries(form)`, `log_carries` | the ids, as text, of the rows an entry carries as the state before the log under `carried`, as the founding does, and org core's GIN index of them on the log, which finds the founding as the origin entry of each record it carried in without reading its form, the whole state it carries ([imports](#imports)) |
| `cella.made(ids)` | each id's first and latest settled entries about it, `(id, created, created_by, updated, updated_by, authored, imported_by, imported)`, their dates, an imported entry's its effective date ([imports](#imports)), and actors, but where the first is imported: its created_by is then the record's original author wherever its provenance knows or infers one, `authored` saying `known` or `inferred` (`cella.authorship(form)`), and the importer, the entry's actor, only where it claims none, `authored` saying `unknown`; `imported_by` and `imported` name the importer and the day it imported the record, beside the author and never in place of a known one, and all three are null for a record a write made; an author kept as a personal value's commitment is named by no read of the log, so its created_by is null, `authored` still saying how it is known; each distinct id, once however often it is asked, looked up in `log_about` and `log_carries` by itself, its first and latest the earliest and the latest by date of the settled entries the indexes find, the higher numbered the later where two share a day, so its cost grows with the ids and the entries about them, never with the log; a forgone effect counts for neither, and an id no entry names has no row; a record the founding carried in has the founding as its first entry (`cella.carries`), before every other entry about it whatever their dates, since the state it carries stood before the log, an import whose author and date are unknown, dated by its log date and never read for its form, so its created is the founding's date, its created_by and its imported_by the founding's actor, and `authored` says `unknown`: every record has an origin entry, and none is matched by its table. An id is a record's whatever its kind, so two records of different kinds sharing an id share their first and latest entries, a carried one's as a written one's. It runs as its owner and answers every id it is asked, so it would tell its caller that an entry names an id they cannot read: it is the app's alone, and the app asks it only of records its reader reads, the core read's of the rows the reader's row-level policies let it read, and a record's page's, returned only once its own read found the record ([db](../libs/db/index.md)) |
| `cella.importer`, `cella.import` | the import's registry, the one function that says which batch mandate names an import key, `(fn regprocedure, owner)`, the circles' `circle.batch_for(bytea)`; and every import the notary opened, `(id, key, mandate, actor, source, slices, opened)`, one per key, readable by everyone ([imports](#imports)) |
| `cella.open_import(key, source, slices)` | opens the batch an import key's mandate covers and retires the key: refuses a key no batch mandate standing on the verdict date names, a source other than its own, a slice it does not name, and a key an import already spent; returns the import's id; only `cella_app` may execute it ([imports](#imports)) |
| `cella.fold`, `cella.lets_fold(op, version, fn, owner)`, `cella.folds_of(op, n)` | the folds: each slice's fold of an action by version, `(op, owner, version, fn, since)`, registered by the slice from its migration, a superuser's, `since` the first entry after it; and the folds entry `n` of `op` runs, each owner's version in force at `n`, the action's own slice's first, then core's and the feats', then the grafts' by how many feats they join ([architecture](../../../../_corpus/doc/architecture/commands.md#folds)) |
| `cella.items(form)` | the applied items of an entry's logged payload, in the call's order: a call of several's under `$call`, a refused one (`$refused`) left out, or the payload itself for a call of one, but the versions the notary stamped on it (`$v`). Immutable; the folds, the reference index and a replay read an entry by it ([calls](#calls)) |
| `cella.fold_log(upto)`, `cella.fold_head`, `cella.checkpoint` | a procedure, a superuser's, that applies the log copied into a database by its folds from the entry after the fold's head through `upto`, one write per transaction, committed with the head, `cella.clock` set to each entry's date, each applied item of an entry (`cella.items`) by its op's folds in the call's order, the founding's carried rows before its folds and an entry's erasures after all its items'; how far it has applied the log; and the checkpoints `cella fold` records, `(n, hash, state)` |
| `cella.carry()`, `cella.fold_carried(n, carried)` | the state the founding carries, read inside its write and granted to the app: every registered state table's rows by its name, without their generated columns, a decimal or a JSON value as its text, each personal value marked `$personal`, and each sequence's value; and its application before the founding's folds, a superuser's, as a replica loads a snapshot, each table's rows in place of the migrations', each personal value by its commitment; a row carried in a shape before its table's, a column missing or an amount not in minor units, refused, naming the entry, since until launch a log is rebuilt by `cella db reset`, never upgraded |
| `cella.commitment`, `cella.commits(field, subject, n, logged)`, `cella.fold_erasures(n, form)` | the commitments a fold applied, `(field, subject, n, commitment)`; a personal value as a fold writes it, its commitment kept there and its column answered `redacted`, or null for a null, refusing a value the log keeps plain; and an entry's erasures as the notary carried them out, each class erased losing its commitments and its columns redacted by `cella.redact`. A superuser's |
| `cella.state_rows(schemas)`, `cella.committed(field, subject, value)`, `cella.generated(schema, tab)`, `cella.folded()` | the rows of the schemas' state tables in the canonical order the state hash reads, each table by name and its rows as JSON text sorted bytewise, without their generated columns, a personal text column null where its value is, before the vault or a fold's commitments are read, so one a later write cleared reads null in the scope and in its fold, and any other personal column as `cella.committed` gives it; a personal column's value as the log holds it, the newest commitment the vault keeps for its field and subject, or in a folded scope the newest `cella.commitment` keeps, one entry's greatest first, or the value where neither keeps one; a table's generated columns; and each slice's schema, whether it is folded and its actions with no fold, the actions its log holds read up the log's index of them (`log_op`), a probe each, so it costs the actions' count, never the log's length. The owner's, as the vault is |
| `cella.table_hash`, `cella.slot`, `cella.keep_hashes()`, `cella.rehash()`, `cella.state_hash(schemas)`, `cella.kept_hash(schemas)` | the multiset hash a fold keeps of each state table as it writes, `(tab, hash)`, and each personal field's count of a subject's rows, `(field, subject, count)`, by which a new commitment moves every one of those rows' terms at once; the triggers `cella fold` makes on every state table and on the commitments it applies, which keep them only with `cella.folding` on, as `cella.fold_log` sets it, each table's hash from scratch where none is kept; every hash and count from scratch, where a fold begins and once the founding's carried rows are in; and the state hash of the schemas' tables, the BLAKE3 of a line for each by name, its name, a tab and its hash in hex, from every row read, or unnamed of the folded slices, and from the kept hashes alone, reading no row, as a checkpoint takes it. A superuser's ([architecture](../../../../_corpus/doc/architecture/commands.md#folds)) |
| `cella_analytics` | the role the analytics shell reads as: it logs in, its transactions are read-only, and it is granted nothing here; `cella migrate` grants it the views the slices publish in their analytical contracts, and the functions of their own schemas those views call, and nothing else ([trust](../../../../_corpus/doc/trust.md#the-analytics-role)) |

## Submit

A handler opens a transaction, begins its write with `cella.begin(op, actor, signed)`, writes its state, calls `cella.submit` last and commits. `signed` is `{ request, device, salt, nonce, sig }`, bytes in hex, and `alg`, `p256` for a P-256 device and Ed25519 where it names none: what the member asked for, the salt its digest is taken with, and their device's signature on it ([signatures](../../../../_corpus/doc/signatures.md)). `begin` checks the signature and refuses a nonce already counted and a device the keyring does not hold, as steps 2, 6 and 5 below do, before any state, without the head's lock, so a transaction the app's role opens with no member's signature for it never reads as a write's; `submit` checks each again, under the lock where its step says. Two writes sign with a device the keyring does not hold as they begin, and enrol it in their own state, which `submit`'s keyring then finds: the founding, on an empty log, where `begin` asks no keyring and the write reads as a write's, nothing being written yet; and a write of an op its slice lists in `cella.enrols` by `cella.lets_enrol(op)` from its migration, as membership lists the invitation's take-up, which `begin` opens reading as its reader to its end. `submit`:

1. checks that the transaction began this write, by the same action, actor, device, nonce and signature, and refuses one not begun, begun as another or rehearsed;
2. checks that the device's key is a key of the algorithm `signed` names, 32 bytes of Ed25519 or a P-256 point compressed in 33, and refuses another, naming the algorithm; then the signature over the scope (`cella.scope`), the action, the actor, the device, the salted request's digest and the nonce, in that algorithm, never by the key's length, a P-256 signature only with its `s` low ([a device's algorithm](../../../../_corpus/doc/signatures.md#a-devices-algorithm));
3. checks that the payload restates the request where it says the same thing: each top-level field of the request that the payload holds with a value of the same JSON kind has the same value there, a personal value compared by the value it marks (`cella_guards::sign::restates`), so the server cannot log that the member asked for what they did not sign; a value of another kind under the same name, such as the id of the file stored for the file sent, is the server's own and restates nothing; and a payload naming the entry a plugin's write follows, `$cause`, names the one the signed request does, never one the request does not name;
4. locks the head row, which the first write makes;
5. asks the keyring, the one function registered in `cella.keyring` (the `person` feat's), whether the device is a current key of the actor, enrolled in the algorithm the write is signed in; for the scope's own write, its actor the scope's address, it asks no keyring, and refuses it but where its device is the key in office and its op one `cella.scope_acts` lists, naming the op ([below](#the-scopes-own-action));
6. refuses a nonce a receipt of the same device already holds;
7. takes the payload out of personal data ([the vault](#the-vault)): each marked value committed to and sealed, each marked erasure carried out, giving the payload as the log keeps it;
8. runs every guard registered for the action in `cella.guard (op, fn regprocedure, owner)`, ordered by owner, on that logged payload, with `cella.action()`, `cella.actor()` and `cella.device()` set;
9. signs the receipt, keeping the request's salt and the algorithm the device signed in beside it, its hash prefixing the device's key and the signature each with its length, and appends the entry naming it, with the logged payload, both with the key of `cella.key_file` and naming it by its id in `cella.signer`: the first time a key signs, it is registered there as in office from that entry, and a key a later one replaced is refused, so a retired key never signs again. Where the entry's number is a multiple of `cella.head_every`, it signs the head there too ([below](#signed-heads)).

A guard is a `STABLE` function `(payload jsonb) → text` that sees the transaction's own writes and returns `NULL` to accept or a reason to refuse; a volatile guard or one of another shape is an error. The keyring is a `STABLE` function `(actor text, device bytea, alg text) → text` of the same kind, `alg` the algorithm the write is signed in. Both run as `cella_guards`.

The keyring, the nonce and the guards read the state as it stands once the head's lock is held, never as the write's statement found it. `core/libs/db`'s `write` opens its transaction with a plain `BEGIN`, so a write runs at the isolation the database is configured with, Postgres's default `READ COMMITTED` unless a host sets another; neither it nor `submit` sets one. At `READ COMMITTED`, `submit` runs steps 5 to 8 as several statements of its own through SPI, the keyring's call, the nonce's read, the vault's reads and writes and each guard's call, writable since the lock's `INSERT` and `SELECT … FOR UPDATE` gave the transaction an id, so each opens a snapshot taken after the lock is granted rather than the one `submit`'s caller began with. Two writes that one guard serialises, two takings of one seat or two adoptions of one motion, are judged one after the other: the second waits on the head's lock until the first commits, then its guards see the first's state beside its own, and refuse as they would had it come alone after. At `REPEATABLE READ` or `SERIALIZABLE`, the second's lock instead fails with a serialization failure (`40001`) once the first has moved the head, and `write` runs the transaction again whole, up to three times in all. `cella test notary` holds the `READ COMMITTED` case with two sessions, each setting and reading back its isolation, for both contentions: the log's first head, which the first write's `INSERT` makes, and a head a committed verdict already made; in both the second waits on the first's transaction in the lock's `INSERT … ON CONFLICT DO NOTHING` ([tests](#tests)).

On a refusal, at any step, `submit` raises SQLSTATE `09000` (`triggered_action_exception`) with the reason as the message, so the transaction cannot commit: the state and the verdict roll back together, the verdict number is not used and the nonce is not spent. Feats' triggers raise the same code, so a handler maps `09000` to `Refused`. The rows `submit` returns are therefore always `settled`.

Each receipt holds its number, the action, the actor, the device, the nonce, the request's digest, the member's signature, the payload's digest and the time it arrived, hashed with BLAKE3 and signed. Beside them, outside the hash, it keeps the salt of the request, which the digest it hashes is taken with: given the salt, `cella.signed(n, request)` says whether a request is what the member signed, so what a member signed can be checked against the payload later wherever the payload restates it. The salt is the owner's alone, since anyone else could confirm a guess of the request with it, and so is `signed`; a receipt taken before 0.3.0 kept none. Outside its hash too, it keeps the number of the entry that names it, which that entry's hash covers by naming the receipt, so a receipt no entry names keeps none. Each entry holds its number, op, actor, verdict date, the digest of the logged payload, its receipt's number and hash, or for an effect its cause's number and hash and whether it settled or was forgone, and each deciding guard's owner, signature and text digest; the text itself goes to `cella.guard_text`. Entries are hashed over the previous hash and signed with Ed25519. Beside them, `cella.log.form` keeps the logged payload, personal values replaced by commitments, which the folds read ([architecture](../../../../_corpus/doc/architecture/commands.md#folds)); `verify_log` checks that it hashes to the entry's digest.

### Signed heads

Every `cella.head_every` entries, 1,000 unset, the notary signs the chain's head: as it appends an entry whose number is a multiple of it, an effect's as a decision's, in the same transaction, it signs that entry's hash with the key in office, once in each algorithm the key holds, Ed25519 and ML-DSA-65, over the digest [signatures](../../../../_corpus/doc/signatures.md#a-signed-head) gives, and keeps each signature as a row of `cella.signed_head` named by its algorithm and its signer. The key's ML-DSA-65 half comes from a seed of its own in `cella.key_file`, drawn apart from the Ed25519 seed and derived from nothing, so the key file holds both and rotating it rotates both; the first time a signer signs a head, its key in each algorithm beside its own is kept in `cella.signer_key`, and a key file holding another for that signer refuses the write. A write that rolls back takes its head with it. The heads sit beside the log, outside every entry's hash: a head signed later, or in an algorithm added later, changes no entry, and a log from before 0.20.0 holds no head until it reaches the next multiple. `verify_log` checks each head as its walk reaches its entry, by every signature in an algorithm the notary knows, under the key its signer holds in it, over the chain's hash there, and a signature that does not verify breaks the log, naming its algorithm; a signature in an algorithm it knows no name for it leaves to a checker that does. `cella fold` streams the heads with the entries ([the CLI](../shells/cli/index.md)).

The notary signs and checks ML-DSA-65 with aws-lc-rs (1.20), behind `cella-guards`' `ml-dsa` feature, on by default: AWS-LC, built from source into the extension with its symbols prefixed, so none clash with the OpenSSL Postgres loads; the flake's `cella-pg` sets `AWS_LC_SYS_USE_SYSTEM=0` so the sandbox never links a system AWS-LC. It is chosen over libcrux-ml-dsa, whose arithmetic is formally verified but which is at 0.0.13, and over fips204, which `core/libs/crypto` pins at 0.4.6 and which states no audit: it is in the tree already, under rustls; its ML-DSA is stable from 1.18; and AWS-LC's FIPS module, which holds FIPS 140-3 certificates, is one build feature away, though whether ML-DSA is on them is not yet checked. A build of `cella-guards` without the feature, as an auditor's in WASM would be, checks the Ed25519 heads alone.

### The scope's own action

One kind of entry no person signs: the close of a motion at its deadline, which the scope signs itself, with the key in office that signs its receipts, its entries and its chain's heads ([trust](../../../../_corpus/doc/trust.md#keys-and-addresses)). A slice lists each op the scope signs in `cella.scope_acts` by `cella.lets_scope_act(op)` from its migration, as the motion feat lists `motion:motion:close`, its only entry. The server opens such a write with `cella.begin_as_scope(op, request)` in place of `begin`: it refuses an op the registry does not list, naming it, before anything is signed; otherwise it signs the request as the scope, its actor the scope's address and its device the key's public half, under the tag `cella org 2026-12 write scope` ([signatures](../../../../_corpus/doc/signatures.md#an-action-the-scope-signs)), with a salt and a nonce of its own drawn from Postgres's strong random source, begins the write with that envelope as `begin` does, and returns it. The handler writes its state and calls `submit`, or the call's `submit`, with the scope's address as the actor and the envelope, as for any write, and each item of a call is judged as any.

`begin` and `submit` take the scope's write as any other but for the keyring: an actor equal to `cella.scope` is never a person's, so its device is checked against the key of `cella.key_file`, never asked of the keyring, and its op against `cella.scope_acts`. A write as the scope from any other device, a member's key claiming the scope's address among them, is refused, saying the scope signs only with its key in office; one of an op the registry does not list is refused, naming the op and saying the scope signs only the actions a slice lists. The guards run on it as on any write, `cella.actor()` the scope's address and `cella.device()` the key, and `cella.by_scope()` true, which a guard reads to hold the scope's write by the terms of what it acts on, never by a mandate: the motion feat's hold its close only on a motion whose deadline has passed ([the motion feat](../../feats/motion/index.md#guards)), and core's guard on a power holds it, the registry having let the scope's key sign that op alone ([circle-person](../grafts/circle-person/index.md#who-may-act)). An effect the scope's close carries acts for the scope, its decision's actor, as every effect does for its own, and `by_scope()` is false while it is judged, so no guard holds an effect by it. Its receipt keeps the key as its device and `ed25519` as its algorithm, and `verify_log` checks the scope's signature on the request, then that its device is the public half of the key `cella.signer` holds in office at its entry, breaking the log where it is another's.

## Calls

A call of several items is one entry, signed once ([plural
calls](../../../../_corpus/doc/architecture/record-changes.md#plural-calls)). The
handler begins the write with `cella.begin`, then item by item opens a
savepoint, names the item it holds with `cella.item(place)` first,
writes the item's state and calls `cella.judge(payload)` last: it takes the head's lock, which the item's savepoint hands to the
call once released, commits the item's personal values under the
call's one receipt and runs every guard registered for the op on the
item, with `cella.action()`, `cella.actor()` and `cella.device()` set,
as `submit` runs them. A refusal, the guard's or a feat's trigger's,
raises `09000`: the handler rolls back to the item's savepoint, which
undoes its state, its commitments and its judgment, and keeps the item
refused with the reason and what would fix it. The notary checks that
rollback rather than trusting it, and binds each write to one item
rather than to whatever savepoint it ran in: one savepoint holds one
item, which `cella.item` opens, in the call's order, before any of its
state, and which `cella.judge` closes. The trigger counts each row a
write changes against the item open in it and refuses a write while no
item is open, at the call's own level or after its item was judged;
`cella.item` refuses a second item in a savepoint that already opened
one, or while another item is open, and `judge`, refused at the call's own level, claims only the rows
of the item its savepoint opened, never another's. A released savepoint
hands its item and rows to its parent, and a rolled-back one takes its
item, its rows and their count with it. So two items never share a
savepoint: where a refused item's savepoint is kept, the next item
opened or judged in it is refused, and no judgment claims the refused
item's rows.
It then calls `cella.submit(op, items, refused, actor, signed, atomic)`
once, which:

1. checks the write was begun and the member's one signature, as for a
   call of one, over the call's requests together, `signed.request` a
   list holding one request per item, and that each item restates its
   own;
2. refuses the call whole where it is atomic and any item was refused,
   or where every item was, naming each refused item by its place and
   reason, so the transaction rolls back and no number is used;
3. checks that the items applied, every item `refused` does not name,
   are those `judge` accepted in this write, in the call's order, and no
   others, and refuses the call whole where a row stands that no
   accepted item claims, naming its table and the item's place, so a
   refused item's state never commits beside an entry that names it
   refused;
4. under the head's lock, asks the keyring and refuses a nonce counted
   before, as `submit` does;
5. signs the one receipt and appends the one entry naming it, its logged
   payload `{"$call": [...]}`: each applied item as `judge` logged it,
   and each refused one `{"$refused": {"reason": …, "fix": …}}` in its
   place, never its payload, whose personal values never reach the
   vault; its guards, the op's, as they judged each item.

A call of one is `submit(op, payload, actor, signed)`, its entry's
logged payload its item, as every entry before 0.15.0 is; it is
refused in a write where `cella.item` opened an item, judged or not, so
it never signs a payload of its own beside state `judge` claimed for an
item; `cella.about`
names the records of each item of a call. Effects follow a call's entry
as they follow any decision's: once a call of several items is
submitted, a row its transaction changes is an effect's, written in the
effect's own savepoint and claimed by its `follow`, and the transaction
is refused at commit where a row written after the verdict stands that
no `follow` claimed, in an item's savepoint kept open or at the call's
own level, so no state commits that the call's entry does not hold. An
effect's savepoint is one opened after the verdict, which Postgres
numbers above the verdict's own, and holds one effect: `follow` is
refused at the call's own level, in the savepoint the verdict was
appended in or any opened before it, and in a savepoint where an
earlier effect followed, so it claims only the rows written in its own,
never a row the call wrote after its verdict nor another effect's.

## Effects

A decision is the one write in its transaction a member signed: what it
carries and what reacts to it are its effects, written in the same
transaction after its `submit`, each an entry of its own with no
signature of its own. A handler writes an effect's state and calls
`cella.follow(op, payload, cause)` last, as it calls `submit` for a
decision. `follow`:

1. checks that `cause` is an entry this transaction appended, the
   decision's or an earlier effect's; the transaction holds the head's
   lock from the decision's `submit`, so a write's entries are
   consecutive in the log;
2. checks that `cella.follows` lets `op` follow `cause`'s op, and that
   `cause` is fewer than five effects from its decision;
3. takes the payload out of personal data, its commitments kept under
   the decision's receipt, which `cella.disclosed` reads for an effect,
   and runs every guard registered for `op`, as
   `submit` does, with `cella.cause()` set, the actor that of the
   decision, and no device;
4. signs and appends an entry naming its cause by number and hash in
   place of a receipt, hashed under a domain of its own
   ([signatures](../../../../_corpus/doc/signatures.md)), so an effect
   never reads as a decision.

An effect citing no entry, an entry of another transaction, or a cause
its op may not follow is refused, as a refused guard is, with SQLSTATE
`09000`. The handler runs each effect in a savepoint: on a refusal it
rolls back to it and calls `cella.forgo(op, cause, why)`, which
appends an entry recording the effect refused, its logged payload the
guard's reason, and runs no guard; the decision and the other effects stand. A write's transaction
commits whole or not at all: a decision never commits without its
effects, each settled or forgone.

### Required effects

An effect may be required by its cause: a `cella.follows` row marked
`required` says the cause stands only with the effect, as an admission
stands only with the subscription of the capital the statutes ask. A
required effect refused forgoes its cause with it: the handler rolls
back to the cause's savepoint, which holds every effect after it, and
forgoes the cause and each of those effects, each with its reason, the
cause's naming the required effect refused and why; a forgone cause
that is itself required forgoes its own cause the same way. A row binds
from entry `since`, the first after `cella.lets_follow` registered it or
changed whether it is required, so a requirement registered later never
breaks a write logged before it. The
decision and its other effects stand. A decision whose own required
effect is refused is refused whole, as by a guard. At commit the notary
refuses a write holding a settled entry without a settled effect for
each op its `required` rows name, so no state commits inconsistent.

A forgone entry's reason is in the log, so it names the action by its
op and its cause and gives the values its guard read and what would
have let it settle, the statutes' minimum and the shares asked, or the
closed month and the open one, and never a person.

An auditor holding the log checks an effect without trusting the
server: its cause is an earlier entry of the same write, a settled one,
and it names what the effect does: the close of a motion that passed,
which anyone computes again from its signed votes, and the action's
number, which the motion's proposing entry names; or the write a
reaction follows, under a `cella.follows` row letting the effect's op
follow it. `verify_log` checks that every effect's cause is an entry
of its own write, settled for a settled effect, fewer than five effects
from its decision, under a `cella.follows` row letting its op follow
its cause's, its actor its decision's, so no effect acts for anyone
but the member who signed, and that no settled entry lacks a settled
effect a row requires of it. An effect whose actor is not its
decision's breaks the log at that entry, as one whose cause hash is
altered does.

## References

Org's core keeps the reference index beside the notary
(`sql/021-refs.sql`), one row per Ref a record stores
([architecture](../../../../_corpus/doc/architecture/feats.md#references)):

| SQL | What |
|---|---|
| `cella.ref_kind`, `cella.lets_refer(kind, owner)` | the kinds of record a Ref may name or be stored on, each a collection by the name its address takes, `tasks`, and the slice keeping it, declared by that slice from its migration, a superuser's; declared again by that slice nothing changes, and by another it is refused |
| `cella.ref_role`, `cella.lets_ref(kind, role, label, owner[, carried])` | the roles a record of a kind stores Refs in, each with the words the record a Ref points at shows the one storing it by in its Linked from, "embeds it", and, where its slice names one, `carried`, an IMMUTABLE function `(carried jsonb) RETURNS jsonb` in its own schema, in `LANGUAGE sql` with a `BEGIN ATOMIC` body, bound as it is created so its own body runs no dynamic SQL and what it calls is fixed when it is made, since the log's trigger runs it as its superuser owner, that reads the Refs in it of the records a founding carries in from the rows it carries, declared by the slice storing them from its migration, a superuser's, the only slice whose writes store Refs in it; declared again by that slice its words and its reading are restated, and by another it is refused; a reading that is no such function is refused |
| `cella.carried_refs(carried)` | the Refs of the records a founding carries in, read from what `cella.carry` gives by each role's `carried`, as an entry's `refs` states them, for the founding's own entry to state; a reading answering anything but a list of its own kind's and role's Refs raises SQLSTATE `09000` naming it; the app's, which founds |
| `cella.ref` | one row per stored Ref, `(from_kind, from_id, role, to_kind, to_id, entry)`, `entry` the one that first stored it, indexed by what it points at; no role reads it but its owner's |
| `cella.refs()`, `cella.restate_refs(n, op, refs[, derived])` | the log's trigger and what it runs: a settled entry whose logged payload, or an applied item of its call (`cella.items`), carries `refs`, a list of `{ "from": "<kind>/<id>", "role": "<role>", "to": ["<kind>/<id>", …] }`, each the whole set of that record's Refs in that role, restates them as it is appended, by `submit`, by `follow` or copied into a fold's database, dropping those it no longer lists and adding those it does, each kept with the entry that first stored it. A Ref of no `<kind>/<id>` shape, from a kind and role no slice declares, or to a kind none keeps, raises SQLSTATE `09000` naming it and the declaration that would allow it, so the write is refused; so does one in a role declared by a slice whose write the entry does not carry: the op's own, one registering a fold of it (`cella.folds_of`), as a graft extending the op does, or a slice one of them joins, as a graft running a feat's published write in its own; but the founding, the log's first entry carrying rows, may store in such a role exactly the `{ from, role, to }` its carried rows hold as their slices read them, which the trigger derives again from the rows it carries (`cella.carried_refs`), `derived`, and nothing else |
| `cella.linking(kind, id)` | the Refs to one record, newest first, each by the record storing it, its role, the role's words and its entry; the app's, which the web shell asks only of a record its reader has read, resolving each record it names as the reader |

The trigger, `refs` on `cella.log`, is org core's, outside the
extension: an upgrade script that recreates `cella.log` drops it, so it
recreates the trigger too.

A record carried in by the founding enters the index with the founding:
its entry states, beside the rows it carries, their Refs as `refs`,
read from those rows (`cella.carried_refs`), so the Linked from they
give shows from the start
([references](../../../../_corpus/doc/architecture/feats.md#references)).

The index is no state table: the log alone writes it, so a fold makes it
again entry for entry, and no fold registers it.

## Sockets

Org's core keeps the sockets beside the notary too
(`sql/024-sockets.sql`): a core feat's command that writes onto a record
of any feat, as blob's attaches to one, allowed by the record's own
feat, its host, which plugs the socket for a kind of its records
([attachments](../../../../_corpus/doc/architecture/plugins.md#attachments)). The
core feat offering it, the feats plugging it and circle-person's guard,
which judges the power, each reach it without reaching the others.

| SQL | What |
|---|---|
| `cella.socket`, `cella.lets_socket(socket, op, owner)` | a socket a core feat offers every record, `attachments`, and the one command of its own writing through it, declared by that feat from its migration, a superuser's; declared again by it nothing changes, and by another it is refused |
| `cella.plug`, `cella.lets_plug(socket, kind, power, holder, owner)` | a socket plugged for a kind of record by the feat keeping it: the power of its own whoever writes through the socket holds over the record, and `holder`, a STABLE function `(id text) RETURNS jsonb` in `LANGUAGE sql` with a `BEGIN ATOMIC` body giving the record's owning circle and the person it concerns, `{ "circle": …, "subject": … }`, or null for no such record; a superuser's, called by the core feat's own registration, as blob's `blob.lets_attach`; plugged again by that feat its power and holder are restated, by another it is refused, and a holder that is no such function is refused |
| `cella.host(op, record)` | what the host of a record says of a write through a socket, by the record's Ref: the socket the op writes through, the record's kind, the power its host names, its owning circle and the person it concerns, as its holder finds them; null where the op is no socket's or the kind plugs none, its circle null where there is no such record; it runs as its caller, a guard or a write's transaction |

A socket's command declares the check `host` in its label, and
circle-person's guard, `circle_person.hosted`, attaches to every
socket's command: the actor holds the power `cella.host` names over the
record's circle by a mandate, or by one scoped to its holder over a
record of their own, the person it concerns
([circle-person](../grafts/circle-person/index.md)).

## Imports

An org's records from before cella, the members of a spreadsheet or the
books of another tool, come into its log by an import, an act of the
org as any other write is: a motion grants an import key a one-off
mandate scoped to its batch, the batch is appended in one go under that
key, and the key is retired.

1. **The grant.** A mandate policy for the power `import` that marks a
   key is a batch mandate: `The {circle: operations} circle holds
   {power: import}, to import {source: members.xlsx} into {slices:
   membership, contact} once, by the key {key: 3b6a…}`. Its grantee,
   the circle or the role the import is run for, holds it for one
   batch, from the source it names, into the slices it names, signed by
   the key it names, the public half of an Ed25519 key the importer made
   for that batch alone, in hex. Its motion is put and carried as any
   mandate's is, by a circle that holds `adopt-policy` and a mandate for
   `import` to issue it under, the assembly's a root
   ([mandates](../feats/circle/index.md#mandates)), and its adoption copies the
   key, the source and the slices into `circle.batch` beside its
   mandate. A mandate for `import` marking no key covers no batch: it is
   the power a circle grants batch mandates under.
2. **The batch.** `cella.open_import(key, source, slices)` opens the
   batch a key's mandate covers. It asks the importer, the one function
   registered in `cella.importer` (the circles', `circle.batch_for`),
   for the batch mandate standing on the verdict date that names the
   key, and refuses a key none names, a source other than the one it
   names and a slice it does not; it records the import in
   `cella.import`, which keeps one per key, so the key is retired as its
   batch opens and a second batch under it is refused, naming the import
   that spent it. A mandate revoked or run out before its batch opens
   opens none. `cella.begin_import(key, source, slices)` calls it, after
   `BEGIN` and before the batch's state, and opens the transaction as a
   write whose actor is the mandate's grantee and whose device is the
   import key: until it commits, it may write the registered state tables
   of the slices the batch writes, by their schemas, and the notary's
   trigger refuses a row of any other; it commits only with its batch.
   `cella.submit_import(batch)` appends the batch in one go, under one
   lock of the head, or refuses it whole: each entry `{op, payload,
   signed}`, its request signed by the import key as a device signs a
   write and restated by its payload, takes a receipt of its own and an
   entry naming it, signed by the notary, its payload naming its import
   and its source under `import`, `{"id": 4, "source": "members.xlsx"}`,
   which no payload carries itself. A batch is appended once: a second
   `submit_import` in its transaction is refused, as a `submit` beside
   it is.
   Each payload carries its **provenance** under `provenance`: `at`,
   where in its source the record was, the sheet or the row, where it is
   known, and `fields`, each field by its name, or every field it does
   not name under `*`, with its claimed `author` and its original
   `date`, each `"unknown"`, `{"known": …}` or `{"inferred": …, "from":
   …}`, saying what it was inferred from, as a file's modified date. A
   date is `YYYY-MM-DD`; an author is text or a personal value's marker,
   so a name from a spreadsheet is kept as its commitment and vaulted as
   every write's personal value is. A field the provenance says nothing
   of is refused, never taken as the importer's: unknown is recorded as
   unknown, never filled with the importer's name
   (`cella_guards::import`).
3. **Who answers for it.** An imported entry's actor is its batch
   mandate's grantee, the circle or the role that ran the import, the
   key acting for them: the actor answers for having put the record into
   the log, never for having made it. A record's created by is its
   original author wherever the entry knows or infers one, marked so,
   and the importer only where the original is missing; the importer is
   always recorded as who brought it in, never in place of a known
   author. The record's author is the one its provenance claims as
   known, or, where it knows none, the one it infers, the claim for
   every field (`*`) read before those of the fields it names, in their
   names' order (`cella.authorship(form)`). `cella.made` gives it, how
   it is known and the importer beside it, so a record's page reads
   "created by lea, 14 Sept 2021 · imported by operations", or, where
   the import claims no author, "imported by operations, 27 Nov 2026 ·
   original author unknown" ([the drawer](../libs/ui/index.md)).
4. **Dates.** Imported entries keep log order, appended after every
   entry before them, and each carries an **effective date** beside its
   log date, the day it was imported: the earliest original date its
   provenance claims as known, or, where it knows none, the earliest it
   infers, or, where it claims neither, its log date. The notary gives it
   under `import`, `{"id": 4, "source": "members.xlsx", "effective":
   "2021-09-14"}`, and refuses a batch with an entry claiming a date
   after the day it is imported (`cella_guards::import::effective`). A
   fold reads it as its entry's date, and `cella.verdict_date()` reads it
   while the entry folds, so an imported record folds as it stood on its
   own day; `cella.made` dates an imported entry by it and orders a
   record's entries by it, the log number breaking a tie, while the log's
   own order stays as it was appended.
5. **Shape, not rules.** An imported entry is checked for its shape:
   its op a command `cella.power` registers, of a slice the batch
   writes, its signature, its provenance, and the rows its batch writes
   by their tables' types and keys, its ids unique and its references to
   records the scope holds or its batch brings. The rows are bound to the
   entries that sign them: each entry's payload carries every row it
   writes under `writes`, each table's `{"table": "membership.member",
   "rows": [{…}]}`, every column of each row by its name, a personal
   value as its marker, signed with the rest of its request and kept in
   its entry; its id is its table's primary key, or every column of a
   table with none, and its provenance names none of it
   (`cella_guards::import::writes`). The notary's trigger keeps each row
   the transaction writes, as the statement left it, and `submit_import`
   compares what it wrote with what the batch's payloads carry, each
   value read by its column's type, before it appends any of it, so a
   row the transaction wrote that no entry carries, an entry's row it
   did not write or wrote with other values, an id two entries carry, a
   row the scope held before the batch changed, any row deleted, or a
   reference to a record neither the scope nor the batch holds refuses
   the batch whole, naming the entry and the row. Postgres holds an
   immediate key at its statement, and the notary each key Postgres
   defers to commit, reading the record it names as the importer does.
   Once `submit_import` has appended its batch, its transaction writes
   nothing more: the notary's trigger refuses a row any statement
   inserts, updates or deletes after it, in a slice the batch writes or
   any other, naming the import, so what commits is the state the
   comparison read (`cella_guards::import::sealed`).
   No import key can leave state its signed entries do not say. It is never judged again
   by the guards of today's rules, and its entry lists none: what an org
   did before cella, it decided under its own rules then. Nor does an
   effect follow it, or a required effect hold it.

The state a founding carries is the special case of an import whose
author and date are unknown, so every record has an origin entry, a
write's or an import's, and `cella.made` has no carried case. The
founding's entry is about every row it carries under `carried`, each by
its id (`cella.carries`), and `cella.authorship` reads an entry carrying
that state as an import claiming no author and no date: a carried
record was created by the founding's actor, who brought it in, its
original author unknown, on the founding's day, the day it was
imported. Its importer is the founder who signed the founding for its
root, as a batch's is its mandate's grantee; no import key and no batch
mandate stand behind it, since the founding motion its founders decided
is the act that carries it in, and the log's first entry still declares
`first`.

The importer is a `STABLE` function `(key bytea) → (mandate bigint,
actor text, source text, slices text[])`, registered by the migration of
the feat that holds mandates. `open_import` is `SECURITY DEFINER` with a
pinned `search_path`, since only the extension's owner writes
`cella.import`, so it calls the importer as that owner, a function only
a migration registers, never as `cella_guards`
([trust](../../../../_corpus/doc/trust.md#one-server)).

## Bound

A write's state lands only inside a transaction `cella.begin` opened and `cella.submit` settled, its effects' state with it. `begin(op, actor, signed)` opens it, once per transaction, before any state and only once it has checked the signature, the nonce and the device ([submit](#submit)): a second is refused, and `submit` refuses a write not begun or begun as another op, actor, device, nonce or signature. Until the transaction ends, it may write the registered state tables, and it reads as a write's: `cella.writing()` is true, so every row-level policy that opens to a write opens to it. `rehearse(op, actor, device)` opens a dry run's write the same way but unsigned: it may write the registered state tables and open and judge items, `cella.writing()` stays false, so it reads as its reader, and `submit` refuses it, so it commits nothing. at commit (and at `PREPARE TRANSACTION`) it is refused unless its verdict was appended, so a handler that skips `submit` commits nothing. Both follow savepoints: one rolled back past the begin undoes it, and one rolled back past the verdict undoes the verdict, so the commit is refused; a released one hands both to its parent.

`cella.state (schema, tab)` lists the registered state tables. `cella.notarise(tab)`, a superuser's, registers one and installs on it the notary's trigger, `cella.notarised()`: a constraint trigger after every inserted, updated or deleted row, and one before a truncate, each refusing with SQLSTATE `09000` unless the transaction is begun, the notary is redacting ([the vault](#the-vault)), which `vault_sweep` does outside any write, or `cella.unbound` is set. A partition takes its row trigger from its table. The org core registers every table a feat or a graft makes, as it is made, by an event trigger (`sql/007-notarised.sql`): every table outside `cella`, `vault`, `migration`, `public`, the catalog and the temporary schemas. A table is named in `cella.state`, not referenced, so a dump keeps the list, and restores the triggers with its tables.

`cella.unbound`, which only a superuser may set, lets a session write state outside a write: the migrations set it for each file, as they change the schema and its registries, and `cella test slice` sets it on a slice's database, whose tests write the rows they need below the notary. A host's superuser can always set it, or drop the trigger; the app's role cannot ([trust](../../../../_corpus/doc/trust.md#current-limits)).

## Span

A write commits only rows of the slices its entries span. The trigger counts every row a begun write changes by its table, and at commit (and at `PREPARE TRANSACTION`), after the checks [above](#bound), the notary asks the span, the one function registered in `cella.span`, which slices each entry the transaction appended may write, and refuses with SQLSTATE `09000` a row any other state table gained, lost or changed, naming the write's op, the table, how many rows and the slices its entries span. The slices are those of every entry, the decision's, each item of its call and each effect's, so an effect's rows stand beside its decision's; a write that changed no state row asks nothing. With no span registered, a write that changed a state row commits nothing, as one with no keyring signs nothing. A row the notary redacts or a session writes unbound is never counted ([above](#bound)), so a migration and erasure write any slice.

The span is a function `(op text, n bigint) RETURNS text[]`, stable and not `SECURITY DEFINER`, which the notary calls as the transaction's own user and whose answer it trusts; the extension knows no slice. The org core registers its own, `cella.spans(op, n)` (`sql/027-span.sql`), which reads the slices from the folds, as each fold writes only its own slice's schema and another's only by the fold that slice publishes of the write its handler called ([folds](../../../../_corpus/doc/architecture/commands.md#folds)): the schemas of entry `n`'s folds, each owner's version in force at `n` (`cella.folds_of`), and of every volatile SQL or PL/pgSQL function they call by its schema-qualified name, and those call in turn, but `cella`'s, `vault`'s and the catalog's. A stable or immutable function a fold calls, a read, adds no slice. The log's first entry, the founding, carries every slice's state, so it spans every schema `cella.state` lists. A fold's call built at run time (`EXECUTE`), or named without its schema, is none it reads, as no tool reads one ([writes stay home](../../../../_corpus/doc/architecture/graft-placement.md#writes-stay-home)); since every e2e scenario's log folds into a fresh database row for row, a handler writing a slice its folds do not span is a fold that rebuilds less than it wrote, and fails the scenario either way.

## The vault

Personal data never enters the log. A handler marks each personal value a payload carries, `{"$personal": {"field": "schema.table.column", "subject": …, "value": …}}`, for a field registered in `cella.personal`. A plugin's write names the entry it follows at its payload's top level, `"$cause": n`, a whole number, which `submit` keeps in `cella.log.form` as it is, so the entry's digest and hash cover it and every reader of the form sees what the write was created from; a `$cause` of another shape, or below the top level, is refused, as is every other object key starting with `$`. `submit` replaces it with `{"$commit": hex}`, the BLAKE3 commitment, under its own domain, to a fresh 256-bit salt and the value, and stores in `vault.secret` the commitment, the receipt, the subject, the class, the year, the field, the salt and the value sealed with XChaCha20-Poly1305 under the subject's key for the class and the verdict's year (`vault.key`, made on first use from Postgres's strong random source and itself sealed under the wrap key derived from the vault's own key file, `cella.vault_key_file`, never from the notary's seed, and naming that wrap key by its id, `vault.key.wrap`, the BLAKE3 of the wrap key under its own domain, never the key). The same value written twice commits differently.

A payload marks an erasure as `{"$erase": {"subject": …, "classes": […]}}`, every class when none is named; `submit` carries it out under the head's lock and logs `{"$erasure": {"subject", "erased", "restricted"}}`. For an erasable class (`profile`, `contact`) it deletes the subject's keys and sealed values, so its commitments no longer open, and redacts the class's registered columns in the read models (`cella.redact`). A restricted class (`payroll`, `expense-receipt`, `books`), which the law keeps, loses only the keys whose clock has run out and is marked restricted; `cella.vault_sweep()` erases it in full once its clock, counted from the erasure's year, runs out. Either way a tombstone in `vault.erased` refuses any later value of the subject's class: erasure wins. A tombstone names the erasure's entry by its number, but for one `cella.vault_reerase` carried out again after a restore, which names none. A key's clock runs `years` full years past the end of its year: books from 2025, kept ten years, may be destroyed from 1 January 2036.

`cella.opened(n)` reads an entry's logged payload back with its commitments opened, checking each against its salt: the value, `restricted` while the law keeps it, `redacted` once erased. The log verifies the same before and after an erasure, since erasure deletes what a commitment opens to, never the commitment.

`cella.power (op, power, amount, owner)` names the power each action needs and the payload field holding its amount in minor units, registered by the action's feat; the extension holds no guard over it: the membership feat attaches one to every action listed.

`cella.event_version (op, event, version, owner)` names the version of each domain event an op makes, registered from a slice's migration by `cella.lets_version(op, event, version)`, by the feat whose fold makes the event of the op's entry or the graft whose fold does, its owner the op's feat; registering again sets the version for the entries after it, and only a superuser registers, as PUBLIC may not call it. When it appends an entry, a call's, a call of several's or an effect's, the notary stamps its logged payload with the versions its op's rows name, as `$v`, `{event: version}`; only the notary writes one, as the vault refuses a payload's own `$v`, a key it reserves; an op with none registered, as core's, and a forgone effect, which makes no event, are stamped with none. The stamp is under the payload's digest, so a version once written never changes and `verify_log` holds it; `cella.items` leaves `$v` out of the item it yields of a call of one, so the folds and the reference index read the payload as it was sent, and a replay reads the versions beside it ([domain events over time](../../../../_corpus/doc/architecture/record-changes.md#domain-events-over-time)). An entry before 0.16.0 holds no `$v`.

The log tables and the registries are readable by everyone, but the log's `form` and a receipt's `salt`, and writable by no role but the extension's owner and the migrations; `submit`, `receipt`, `verify_log` and `notary_key` are `SECURITY DEFINER` with a pinned `search_path`. Only `cella_app` may execute `begin`, `submit` and `receipt`.

## Reads

The app's role reads every table but where a feat keeps row-level
security, and its policies ask the functions above
([architecture](../../../../_corpus/doc/architecture/sql.md),
[trust](../../../../_corpus/doc/trust.md#one-server)). `cella.log.form`
is the owner's alone: every other column of the log stays everyone's;
the ids of the records an entry is about are a reader's through
`cella.records(n)` only where they read the record, an entry about one
they cannot read naming its kind alone, as its op does; the app reads
them all through `cella.named(ns)`, to wake each record's open pages,
and their first and latest entries through `cella.made(ids)`, for
records its reader reads, and returns neither to a reader; and the vault opens to the app only through `cella.disclosed(n)`:
to an entry's writer, to a holder of the power its action needs over
the owning circle of the record its write concerns, and to the person
every commitment in it is about, where it makes at least one. The
circle is resolved before the power is asked, by `cella.owning`, as the
power's guard resolved it when the write was made: a comment's or a
body's save, whose write names no circle, is read over its record's
circle, its task's or its invoice's, a write naming a circle over that
one, and a rootward write, a file's upload or an entry's post, over the
root's. A holder's mandate opens the entries its scope covers, as it
opens the records: one scoped to Web opens Web's entries for its op and
never another circle's, one marking no scope every circle's, and a call
of several items opens only to a holder whose mandates cover the circle
of every item's record, and a graft's link only to one who holds, over
each record it binds, the power that record's feat names. An entry whose record's circle cannot be
resolved, its record gone, opens to no holder, only to its writer and
the people its commitments are about. An entry that commits to no one, a motion's close or a table
naming a motion's title, opens to its writer and its power's holders
alone, never to every reader signed in; what a slice shows its record's
readers of a write it keeps in its own rows, read under their row-level
policies, as motion's forgone reasons and membership-motion's replaced
values are.
`may`, `covered`, `owning`, `reaches` and `reached` call the functions their registries name, so each
is a `STABLE` function of the shape it is registered for. Each is called
by the schema and name its function has, its arguments cast to the types
it was registered with, so a function overloaded under its name runs the
overload registered.

## The guards role

Guards never run with the owner's rights. `submit` runs each guard as `cella_guards`, a role that cannot log in, is no superuser, bypasses no row security and owns nothing; each feat and graft grants it `USAGE` and `SELECT` on its own schema, and a table keeping row-level security gives it a policy reading every row, and nothing more. `SET ROLE` is refused inside a security-definer function, so `submit` switches the way Postgres itself does for one: it sets the user id to `cella_guards` in a security-restricted operation around each guard call (`SetUserIdAndSecContext`) and restores it on return, on unwind and, through the transaction's abort, on any error. The keyring runs the same way. A guard therefore cannot write a table, take a receipt, call `submit`, read `cella.key_file` or the key file itself; `submit` refuses a guard declared `SECURITY DEFINER`, and the role is refused if it is a superuser or bypasses row security.

## Settings

- `cella.key_file` (`postgresql.conf` only): the scope's key file, 64 bytes: its Ed25519 seed, then the seed of its ML-DSA-65 key, which signs its heads, each drawn on its own so neither derives from the other. A file of 32, an Ed25519 seed alone as one made before signed heads holds, is refused, naming `cella key extend`; `cella migrate`, which every deploy runs, extends it first, keeping its Ed25519 seed and so its signer. `cella db start` generates a dev key in `.data/notary.key`, and extends one made before; it is never committed. Pointing it at a new key rotates the notary's key: the next entry registers it as the next signer ([operations](../../../../_corpus/doc/operations.md#keys)).
- `cella.vault_key_file` (`postgresql.conf` only): a file holding the vault's own 32 random bytes, from which the wrap key sealing every vault key is derived; kept apart from the notary's seed, so either rotates alone. `cella db start` generates a dev one in `.data/vault.key`.
- `cella.vault_key_previous` (`postgresql.conf` only): the vault key file before a rotation, read only to open a vault key still sealed under it until `cella.vault_rewrap()` has moved it; unset once it has. A vault key opens only under the key file whose id it names, and one naming neither file is refused with that id, so a restore that lacks a key says which.
- `cella.vault_keys_kept` (`postgresql.conf` only): the vault key files of earlier rotations, comma-separated, kept until no restore point older than their rotation is kept; the notary opens nothing under them, and `cella backup` carries each ([operations](../../../../_corpus/doc/operations.md#keys)).
- `cella.clock` (superuser only): a fixed verdict date, `YYYY-MM-DD`, for fixtures and tests. Unset, the date is the clock's day in the scope's timezone, read once per transaction.
- `cella.timezone` (superuser only): the scope's timezone, an IANA zone such as `Europe/Paris`, whose day is the verdict date, so a cutoff or a period's close falls on the org's day and not on UTC's, an hour or two apart around midnight. Unset, UTC. `cella seed` sets it on the database from the fixture's `scope.toml`; the shell reads its today from `cella.verdict_date()` too.
- `cella.unbound` (superuser only): a session may write the registered state tables outside a write; set by the migrations and on a slice test's database ([above](#bound)). Off by default.
- `cella.writing` (superuser only): the session reads as a write's, `cella.writing()` true, outside a write; set by a slice test to read a policy as a write's transaction does, below the notary, as `cella.unbound` lets it write below it. The app's role setting it is refused, so only a write `begin` opened, its signature checked, reads as a write's from the app. Off by default.
- `cella.head_every` (superuser only): how many entries apart the notary signs the chain's head, at every entry whose number is a multiple of it; 1,000 unset, at least 1. Set on the database; changed, the heads after fall on its new multiples and those before stand ([signed heads](#signed-heads)).
- `cella.fold_redacting` (superuser only): the fold is redacting, so `cella.redacting()` is true; `cella.fold_erasures` sets it around the redaction it replays, as the write it folds redacted, and sets it off after. Off by default.
- `cella.scope` (superuser only): the scope's address, such as `lanterne.example`, which every write signature names. Set in `postgresql.conf` or on the database; `cella seed` sets it on the database from the fixture's `scope.toml`. The org's name and the mentions its invoices print are no setting: they are its particulars, a policy its assembly adopts ([the org's particulars](../feats/circle/index.md#the-orgs-particulars)).

The library is loaded through `shared_preload_libraries` so its settings exist before any session sets them.

## Build

`cella ext build` packages it with `cargo pgrx package` into `.data/ext`; Postgres 18's `extension_control_path` and `dynamic_library_path` load it there, since the Nix store is read-only. The devshell provides cargo-pgrx, `pg_config`, the server headers and bindgen's libclang flags, so `cargo check --workspace` builds it too.

A host takes it from the flake instead, as `cella-pg`: cargo-pgrx builds it in the Nix sandbox for Postgres 18, in release, from the Rust workspace alone, and lays it out as `postgresql.withPackages` takes an extension, its library, its control file, the generated script and every script of `rs/sql/` beside it. Its flake check preloads it in a fresh cluster, makes it, reads `cella.verdict_date()`, and updates a database made at the version before to this one ([packaging](../../../../_corpus/doc/operations.md#packaging)).

The extension's version is its own, `version` in `rs/Cargo.toml` (0.22.0), and changes with every change to its SQL. `rs/sql/` keeps each earlier version's install script, as pgrx generated it, and the upgrade script from it, `cella--<from>--<to>.sql`, written by hand; `cella ext build` stages them all beside the generated one, since pgrx stages only the upgrade scripts and an earlier version installs from its own; an org migration appended to `sql/` then runs `ALTER EXTENSION cella UPDATE`, so a database keeps its log, its receipts and its vault through every change of the notary, never `DROP EXTENSION`, which `cella check feats` refuses in every `sql/` directory, this one's with the slices' ([operations](../../../../_corpus/doc/operations.md#upgrades)). An upgrade script never drops a function a guard may call: a guard whose body is SQL-standard (`BEGIN ATOMIC`) holds what it calls by its oid, so Postgres refuses the drop. It renames the function instead, which keeps its oid and so every body that calls it, and rebinds it to the new library's symbol with `CREATE OR REPLACE`, as `cella--0.5.0--0.6.0.sql` does with `cella.op()`, now `cella.action()`. A fresh install makes no head row, so a dump of the head restores into one.

`sql/001-cella.sql` creates the extension and the app's role, `cella_app`; `sql/002-guards-role.sql` creates `cella_guards` and keeps `submit` and `receipt` to the app; `sql/003-vault.sql` keeps `opened` to the app and the sweep to a superuser; `sql/005-signers.sql` updates a database made before 0.2.0 in place and makes the head row of a new one; `sql/006-salts.sql` updates one made before 0.3.0; `sql/007-notarised.sql` updates one made before 0.4.0, keeps `begin` to the app and registers every table a feat or a graft makes as a state table ([above](#bound)); `sql/009-guards.sql` updates one made before 0.5.0, when guards were called rules; `sql/010-actions.sql` updates one made before 0.6.0, when `cella.action()` was `cella.op()`; `sql/011-reerase.sql` updates one made before 0.7.0, when every tombstone named its entry and no restore carried an erasure out again; `sql/012-effects.sql` updates one made before 0.8.0, when no entry was an effect, and keeps `follow` and `forgo` to the app, as `submit` is; `sql/013-wrap-ids.sql` updates one made before 0.9.0, when no vault key named the wrap key that sealed it; `sql/015-verify-after.sql` updates one made before 0.10.0, when the log verified only whole and in one read; `sql/017-receipt-entry.sql` updates one made before 0.11.0, when no receipt kept its entry, giving each the log names its entry once; `sql/018-kept-hashes.sql` updates one made before 0.12.0, when no multiset hash was kept, and makes the kept hashes beside the folds; `sql/019-made.sql` updates one made before 0.13.0, when the log kept no index of the records its entries are about, and makes `cella.made` beside `cella.records`, with `cella.carries` and its index; `sql/021-currency.sql` updates one made before 0.14.0, when an amount was in cents; `sql/024-calls.sql` updates one made before 0.15.0, when no call held several items, and keeps `judge` and the call's `submit` to the app; `sql/025-versions.sql` updates one made before 0.16.0, when no entry kept its events' versions; `sql/027-span.sql` updates one made before 0.17.0, when a write committed rows of any slice, and registers the org core's span ([above](#span)); `sql/028-algorithms.sql` updates one made before 0.18.0, when no signer and no receipt named its algorithm, naming each Ed25519, the one algorithm signed in before it. `sql/029-heads.sql` updates one made before 0.20.0, when no head was signed; `sql/030-accepted.sql` makes the list of the algorithms the scope accepts; `sql/031-imports.sql` makes the importer's registry, `cella.importer`, the imports, `cella.import`, and `cella.open_import` ([imports](#imports)); `sql/032-import-batch.sql` updates one made before 0.21.0, when no import appended a batch, and keeps `begin_import` and `submit_import` to the app, as `begin` and `submit` are. `sql/033-scope-acts.sql` updates one made before 0.22.0, when the scope signed no write of its own, and keeps `begin_as_scope` to the app ([the scope's own action](#the-scopes-own-action)). The extension keeps `vault_rewrap`, `vault_reerase` and `signed` to their owner itself.

## Tests

`rs/src/tests.rs` holds the notary's own `#[pg_test]`s, which `cella test notary` runs in Postgres on a cluster pgrx makes and drops: a signed write settles and keeps its salt, and `signed` knows its request from another; a P-256 device's write settles and the log verifies it by the algorithm its receipt keeps, and one signed in another algorithm than its key's or than its line in the keyring names, in one the notary does not verify, or with its `s` high is refused; an unsigned write, a signature by another key, a request swapped under its signature, and one signed for another scope, op or actor are refused, as is a payload restating a field otherwise; a nonce counts once; the keyring refuses an unknown, another member's or a revoked device, and no keyring refuses every write; a guard refuses with its reason and is named by its entry; a call of three items, one over a guard's limit, settles as one entry with one receipt, the refused item kept in its place with its reason and fix and its state rolled back with its savepoint, and `cella.about` names each item's records; an atomic call with a refusal, and a call where nothing applied, are refused whole and take no verdict; and an item applied but never judged, an item restating another request than the one signed, and a signed request of another length than the call are refused, as are a call where an item listed refused wrote its state and never rolled it back, beside an item judged, and an item judged at the call's own level, outside a savepoint of its own; and items never share a savepoint: an item judged, a refused item's state written and its savepoint kept, then the next item opened or judged in that same savepoint is refused, as are a write with no item open, an item opened out of the call's order and a second item opened in one savepoint, so `submit` never signs a log that omits state the transaction commits; and a call of one submitted in a write that opened and judged an item is refused, so no entry signs a payload other than the items whose state commits; and a row written after a call's verdict, in an item's savepoint kept open, is refused by the check its commit runs first; and an effect of a call claims only the rows of its own savepoint: one followed at the call's own level, one in the savepoint its verdict was appended in, and a second in an earlier effect's savepoint are refused, each after a row written there, and two effects each in a savepoint of its own opened after the verdict settle, every row claimed at commit; the verdict date is the day in `cella.timezone`, or the fixed clock in any zone; an entry of an op whose events a slice registered keeps their versions as `$v`, the last registration of each, verifies, a payload's own `$v` refused, and breaks the chain once a version in it is rewritten, while an entry of an op none registered keeps none, and PUBLIC may not register; a log of 2,500 entries, a decision and the effects it carries, holds a signed head at 1,000 and at 2,000, an effect's as a decision's, each in Ed25519 and ML-DSA-65, each signature checking on its own over the chain's hash there under the key its key file holds, an altered signature or signer's key breaking the log, one in an algorithm the notary knows no name for left unchecked, and every head dropped leaving each entry's hash as it was and the log verifying; and the chain breaks wherever an entry, its form, its receipt, the head or a signer is altered, where an entry chains to anything but the one before, and where an effect, hashed and signed again under the key in office, acts for another actor than its decision's; verified after a checkpoint, the log is checked from that entry's hash, so an entry altered before it is the checkpoint's and one altered after it breaks the chain, and a receipt naming no verdict is refused, numbered below the checkpoint's receipts or above them, as are a receipt keeping an entry past the head and one keeping another entry than the one naming it, while an entry after it naming a lower receipt than one before it verifies; a restore's list of erasures is carried out once, each erasable class erased and each restricted one restricted as on its date, a later list's sweep completing a restricted one, and a list naming no retention class refused; a write not begun, or begun as another, is refused, and a transaction opens one write; only a write begun signed reads as writing: an unsigned, a forged and another op's envelope are refused at begin, a device the keyring does not hold is refused at begin once the log holds an entry, begins reading as a write's on an empty log, where the founding enrols its signer's, and begins reading as its reader for an op `cella.enrols` lists, which only a superuser registers, a rehearsal reads as its reader and no submit settles it, a savepoint rolled back past the begin undoes its reading, a submit signed otherwise than its begin is refused, and only a superuser sets `cella.writing`; the scope's own write, begun by `begin_as_scope` on an op `cella.scope_acts` lists, settles as the scope, its receipt's device the key in office, its guard reading `cella.by_scope()` true, which a member's write reads false, and the log verifies; one its guard refuses, as a motion not yet due is refused its close, takes no verdict; `begin_as_scope` on an op the registry does not list is refused before anything is signed, naming it, and a write as the scope signed by a member's key, and one the scope's key signed for an op the registry does not list and passed to `begin` itself, are refused, so the scope's key settles nothing else; and only a superuser lists an op; an import's batch is appended in one go, each entry under a receipt of its own whose signature is the import key's, its actor the grantee, its payload naming its import and its source and keeping a personal author as its commitment, its guards never run, and the log verifies; a batch with one entry signed by another key, saying nothing of a field, of a slice the batch does not write, of no command, reusing a nonce or restating its request otherwise is refused whole, as is a state row outside the batch's slices; a batch is bound to its rows, each entry carrying every row it writes, a part referring to a thing the scope holds or the batch brings, and refused whole on a row no entry carries, an entry's row unwritten, written with other values or without a column, an id two entries carry, a row the scope held changed or deleted, and a part referring under a deferred key to a thing neither holds; as is an empty batch, a batch with no import begun, a second batch in its transaction and a write submitted beside it; and a registered table refuses a row inserted, updated, deleted or truncated outside a write, unless unbound, a rolled-back savepoint undoing the begin; and a signed write that changes a row beside its own in a slice no entry of it spans, a device planted in `person.device`, is refused at commit, naming the table and the slices it spans, as is a write changing any state row where no span is registered, while a write changing only rows of the slices it spans commits, a write changing no state row asks no span, and only a superuser registers one; and two writes taking the one seat a guard lets be taken once, from two sessions of a database of its own reached through `dblink`, each at `READ COMMITTED` set and read back, are judged one after the other: the first settles and holds the head's lock, the second, its seat written and its submit begun before the first commits, waits on the first's transaction, which the test sees in `pg_blocking_pids` and `pg_locks` before the first commits, inside the head lock's `INSERT … ON CONFLICT DO NOTHING`, holding no tuple lock of the head row, and its guard, run once it holds the lock, sees the first's seat and refuses it, so exactly one is accepted; once on the log's first head, which the first write makes, and once on a head a verdict committed before them made, where the second waits in that same insert, whose conflict check waits on the first's update of the row, before it reaches `SELECT … FOR UPDATE`. What those two tests commit outside their own transaction, the database, its sessions and the guards role where they made it, marked as theirs, is undone before each and after each, the test run in a subtransaction so a panic or a raise inside it is caught, rolled back, cleaned up after and raised again; two more tests inject a Rust panic and an error Postgres raises through SPI once the second write waits, and check that the race still fails, with the fault's message, and that the database, its sessions' backends and the guards role are gone. Each earlier version the notary ships installs with a guard whose SQL body calls `cella.op()`, or from 0.6.0 `cella.action()`, and `ALTER EXTENSION cella UPDATE` brings it to the current version, where the guard still runs and reads the action it judges and the log is indexed by the records its entries are about and takes a call of several items as one entry and keeps each entry's versions and asks a span at commit and names every key's algorithm and begins a write only once its signature checks and keeps the signed heads beside it and appends an import's batch and lets the scope sign the ops a slice lists: `cella test notary` stages the earlier install scripts beside the generated one, and the test build alone keeps the earlier library's `op_wrapper`, so an earlier version installs on it. The tests share one database, each in a session of its own, and each opens by taking the tests' lock, a transaction-level advisory lock on `hashtext('cella test notary')`: every test takes it shared (`beside()`), and the upgrade test, which drops the extension every other reads, and the two-session tests, which may commit the guards role, take it exclusive (`alone()`), so each runs with no other beside it and none sees the extension dropped; each lets it go as its transaction rolls back. A plain `#[test]`, `every_pg_test_takes_the_tests_lock`, reads `rs/src/tests.rs` and fails any `#[pg_test]` whose body opens with neither. Each runs in a transaction that rolls back, on a keyring and devices of its own, and the notary signs with a TEST-ONLY seed. The harness writes that seed and the vault's key to their files on every test thread, before the tests' lock is taken, each to a temporary file renamed over the last, so a test beside it never reads a key file empty or short. What happens at commit, a skipped `submit`, a verdict rolled back to a savepoint or a device planted beside a signed write in a slice it does not span, is the e2e scenario `notarised`'s, on a seeded Lanterne.
