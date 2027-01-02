+++
title = "Operations"
updated = 2027-01-01
+++

# Operations

What a host does to run a scope and keep it: the server's settings, its
analytics shell, its two keys and their rotation, backups and a restore,
and upgrades. Every
task is a `cella` command ([the CLI](../../apps/org/core/shells/cli/index.md)) or a
Postgres one. A NixOS host runs its scopes by the flake's module
([packaging](#packaging)); the rest of its configuration, its proxy, its
TLS and its own backup, lives with the host, not here.

## A scope's server

One Postgres 18 cluster holds the scope's database, with the `cella`
extension installed and preloaded. Its `postgresql.conf` sets:

- `shared_preload_libraries = 'cella'`, so the extension's settings exist
  before any session sets them;
- `cella.key_file`, the notary's key file, an Ed25519 seed and an
  ML-DSA-65 seed drawn apart, 64 bytes (`cella key init`);
- `cella.vault_key_file`, the vault's own 32 random bytes (`cella key init
  --vault`), never the same file;
- for archiving, the settings under [backups](#backups).

Both key files are readable by the server's user alone. The database
carries `cella.scope`, the scope's address every signature names, and the
scope's timezone, `cella.timezone` (an IANA zone such as `Europe/Paris`,
whose day the notary dates every verdict by; UTC when unset), both set
with `ALTER DATABASE … SET`. Nothing else of the org is a host's: its
name, its legal name and the mentions its invoices print are its
particulars, a policy its assembly adopts by motion, which `cella seed`
carries in by the founding motion from the fixture's `scope.toml`
([the org's particulars](../../apps/org/core/feats/circle/index.md#the-orgs-particulars)).
An invoice keeps the mentions as they stand when it issues, so a seat
that moves changes the invoices issued after the move and never the PDF
of one issued before
([invoice](../../apps/org/feats/invoice/index.md#the-pdf)). `cella migrate --url` makes
the roles `cella_app`, `cella_guards` and `cella_analytics` and every
schema, and grants the analytics role the views the slices' analytical
contracts publish ([trust](trust.md#the-analytics-role)); the server
connects as `cella_app` or as a role that is a member of it. A host
never sets `cella.unbound` on a scope's database or role: it lets a
session write state outside a write, which the migrations alone do, for
the file they run ([the notary](../../apps/org/core/notary/index.md#bound)).

## The analytics shell

A scope's reports are read by its analytics shell, a DuckDB 2.0 server
beside Postgres on the same host
([architecture](architecture/analytics-shell.md)). It logs in to the
scope's database as `cella_analytics`, which `cella migrate` makes and
grants the published views, so the host lets that role connect from
localhost (`pg_hba.conf`) and the server's own user nothing more. `cella
analytics start --url URL` runs it, through the shell's own crate,
`apps/org/core/shells/analytics`, which a host's `cella` is built with
([the analytics shell](../../apps/org/core/shells/analytics/index.md)),
the URL logging in as
`cella_analytics`, and keeps its token in `.data/analytics/<port>/token`,
readable by its user alone; the shell's server reads that file as
`CELLA_ANALYTICS_TOKEN_FILE`, so both run as one user, or the token is
copied to the server's with the same care as a key. It listens on
127.0.0.1 alone (`quack:127.0.0.1:<port>`) and is never exposed: the org app's server is its one
client.

On a NixOS host the flake's module runs it as `cella-<name>-analytics`
([the module](#the-module)), started after the scope's setup and before
its server, as the `cella` user, which logs in as `cella_analytics` over
Postgres's socket; the shell backgrounds itself, so the unit forks, and
its token and pid are in the scope's `<stateDir>/<name>/.data`. It runs
hardened as the server does: no new privileges, the system read-only
but for the scope's `<stateDir>/<name>`, a private `/tmp`.

The server's unit sets `CELLA_ANALYTICS=quack:127.0.0.1:<port>`,
`CELLA_ANALYTICS_TOKEN_FILE` and `CELLA_DUCKDB_EXTENSIONS` as `cella
serve --prod` does. The shell holds no state of its own: a restart, or a
migration that publishes the views again, loses nothing, and a backup
leaves it out.

## Keys

The scope has two keys, kept apart so that either rotates alone
([trust](trust.md#keys-and-addresses)):

- **The notary's key** signs every receipt and log entry. Every
  `cella.head_every` entries, 1,000 unset and set by a superuser on the
  database, it signs the chain's head too, in Ed25519 and in ML-DSA-65,
  each from a seed of its own, neither derived from the other: one key
  file holds both, and rotating it rotates both. A key file made before
  signed heads holds the Ed25519 seed alone, which the notary refuses, so
  `cella migrate`, which every deploy runs, extends it before the notary
  signs again, as `cella db start` does a dev key: it adds an ML-DSA-65
  seed of its own and keeps the Ed25519 seed, so the signer in office
  stays the one the log names, and it leaves a 64-byte file alone. No
  step is taken by hand; `cella key extend <path>` does the same to a
  file no migrate reaches. `cella.signer` keeps every key it has signed
  with, by id, with the first entry each signed, and each entry names its
  own, so the log verifies from what the database stores: a rotated or
  lost key file loses nothing already signed.
- **The vault's key** derives the wrap key that seals every vault key,
  and each vault key names the wrap key that sealed it by an id, never
  the key. Without it the vault opens nothing; losing it erases every personal
  value the vault holds, as if each subject had asked.

To rotate the notary's key:

1. `cella key init <new path>`; never write a new key over the old file,
   since a server process keeps the key it read for each path.
2. Point `cella.key_file` at the new path and reload (`SELECT
   pg_reload_conf()`).
3. The next write registers the new key as the next signer, in office
   from its entry. Its ML-DSA-65 key is kept beside it the first time it
   signs a head. The old key never signs again: the notary refuses it
   if it is configured back. Destroy it.

A lost notary key is replaced the same way, from step 1.

To rotate the vault's key:

1. `cella key init --vault <new path>`.
2. Set `cella.vault_key_previous` to the old file and
   `cella.vault_key_file` to the new one, and reload. Every vault key
   still opens, under either.
3. `cella vault rewrap` seals every vault key under the new one and says
   how many moved; run again, it moves none.
4. Unset `cella.vault_key_previous`, add the old file to
   `cella.vault_keys_kept`, and reload. Keep it there until no restore
   point older than step 3 is kept: no backup taken before it, and no
   base backup or archived segment of the write-ahead log from before it.
   Then drop it from `cella.vault_keys_kept`, reload, and destroy it.

A database from before the notary's 0.2.0, whose vault keys are sealed
under a wrap key derived from the notary's seed, moves the same way: a
new vault key file, the notary's key file as the previous one, then
`cella vault rewrap`.

## Backups

`cella backup <dir> [--url URL]`, on the database's host as a user who
reads its key files, writes a new owner-only directory: the database as
`pg_dump --format=custom` writes it, the notary's and the vault's key
files, the previous vault key's where `cella.vault_key_previous` is set
and each kept in `cella.vault_keys_kept`, the scope's erasures, and a
manifest of the database's name, the extension's version, the log's
head, each vault key file's wrap id and the settings the database and
its roles carry, which a dump leaves out. So a backup holds every wrap
key still kept, and a restore point older than the last rotation finds
its key in any backup taken since. The erasures, `erasures.json`,
are every tombstone of `vault.erased`: its subject, its class, its date,
its receipt's number and whether the class is restricted, and nothing
personal. Run it nightly from a timer and copy the directory off the
host. It holds the keys in the clear: keep it as the keys are kept
([trust](trust.md#current-limits)).

Everything a backup holds is read at one point of the log, so writes
need not stop for it. It opens a repeatable-read transaction, reads the
head, the settings and the key files' paths in it, exports its snapshot
and has `pg_dump --snapshot` dump that snapshot, so the dump holds
exactly the manifest's head. It reads the key files while the
transaction is open, and the key settings once more after the dump; if a
path changed while it ran, a rotation was under way, and it refuses and
removes the directory rather than keep a backup whose keys may not open
its dump. Taken between a vault rotation's steps 2 and 4, it holds both
vault keys, and its restore opens every vault key under either.

What a scope is promised is what its nightly backups give: a restore
loses at most the day since the last one. A point-in-time recovery from
the cluster's archived write-ahead log is not supported: no command
restores to a point, re-applies the erasures after it, nor rehearses
it.

`cella restore <dir> [--db NAME | --url URL] [--erasures PATH]` makes the
scope again from a backup, into a new database on the dev cluster or
into an empty one at `--url`, such as a new host's. It refuses unless
the cluster installs the extension at the version backed up; restore
with the build that made the backup, then [upgrade](#upgrades). It
writes each key file where the cluster's settings say, if it is missing,
and refuses if a different key is already there; a backup that holds
the previous vault key needs `cella.vault_key_previous` set as well, and
the rotation is finished after it with `cella vault rewrap`; one that
keeps vault keys of earlier rotations writes each into a path of the
cluster's `cella.vault_keys_kept` that holds it or is free, and refuses,
naming its wrap id, where none is. It makes the roles and the settings and loads the dump, and refuses if a vault
key in it names a wrap key none of the backup's key files derives,
saying the id it lacks and how many vault keys it seals, rather than
fail on the first entry that will not open. Then, before the
database opens to the app's role, it re-applies the newest list of
erasures it is given, `--erasures` naming a later backup's directory or
its `erasures.json`, the backup's own where none is named, and refuses
a list older than the backup's own, or another scope's: every erasure the restored vault
lacks is carried out again by `cella.vault_reerase`, as the erasure
did, so a person erased after the backup stays erased. Last it checks
that the log verifies, that its head is the backup's, and that every
entry opens from the vault, or folds to `redacted` or `restricted` as
its erasure left it. Restore with the newest erasures the host keeps:
an older backup's dump holds every vault key erased since it was
taken.

The restore is rehearsed by `cella test e2e restore` on every test run:
members write, personal data among it, the scope is backed up, and a
throwaway cluster whose key files do not exist yet restores it, with
every table's rows, the head and the vault as they were, and takes the
next write under the same key. It rehearses as well a backup taken in
the middle of a vault rotation, before `cella vault rewrap`, whose
restore opens every entry, and one during which the notary's key path
changes, which refuses. It rehearses a backup taken after a completed
rotation, whose manifest names both wrap ids and whose key files
include the kept one, and a backup whose vault names a key file it does
not hold, which refuses naming that key's id. And it rehearses an erasure after a backup: a
former member's personal data is backed up, they erase it, the scope is
backed up again, and the first backup restored with the second's
erasures opens none of that data, folds every entry of it to
`redacted`, refuses a later value of the erased class, and keeps the
former member's tombstone with the class and the date it was erased on.

## Upgrades

Until launch no scope is live, and a database is rebuilt, not upgraded:
`cella db reset` drops it, migrates it anew and seeds it from its
fixture ([architecture](architecture/sql.md#migrations)). From launch,
migrations are append-only by stable ids: `cella migrate` applies those
a database has not, and refuses a file edited after it was applied. The
notary changes the same way: its
version is its own, each new version ships its upgrade script, and a
migration runs `ALTER EXTENSION cella UPDATE`, so its log, receipts and
vault stay where they are ([the notary](../../apps/org/core/notary/index.md#build)).
A migration writes no entry, so an upgrade leaves the log as it was, and
it verifies after as before ([migrations](architecture/sql.md#migrations)).

To upgrade a scope:

1. `cella backup`.
2. Stop the server, so no write arrives.
3. Install the new build, and restart Postgres, which loads the
   preloaded library only at start.
4. `cella migrate --url …`: the extension updated in place and every new
   migration applied.
5. `cella log verify --url …`, then start the server.

Between steps 3 and 4 the library is newer than the extension's SQL, so
nothing writes then. The path starts at launch, from the initial
migrations. `cella test e2e upgrade`, which rehearsed it from
0.1.0-alpha's dump, retires until then, and returns with the launch's
dump as its baseline: migrated in place, its log verified under the
TEST-ONLY key that signed it, its vault moved to a vault key of its own,
and both keys rotated.

## Releases

Cella is built on one trunk, and a host runs a release of it, never its
main: a release is a commit of main whose recorded verdict is a pass,
and a host switches to one by `cella release deploy`, which builds the
deployment's flake with its `cella` input overridden to that commit.
Nothing records what a host runs: it is read from what runs, and undone
by the host's own NixOS generations, `cella release rollback` (the
operator, 16 Dec: nothing stored that can be derived). No release writes
a commit or a tag, to cella or to the deployment. Main moves freely
between releases; a host follows nothing until a release is deployed to
it.

A release is judged before it deploys, not when it merges. A merge waits
on the org's check, the e2e scenarios its change reaches in Chromium and
the site's check ([the CLI's gates](../../apps/org/core/shells/cli/index.md#gates));
the whole suite in Chromium, Firefox and WebKit, the `test` flow, runs
over main after each landing, where a red is fixed first, and on the
release's commit before it deploys where it has not judged that tree, with cella's nix checks and the production host built
with it; then staging, a host of its own running production's
configuration, is switched to it and proven live by `cella smoke
https://staging.cella.coop/`. A release that fails any of them never
deploys and is never tried again, and a deploy only switches
production to one that passed them all. Exposure is the graft architecture's: a feat a
scope has not installed, or a circle has not enabled, is in the release
and not in front of anyone ([flags](architecture/flags.md)).

The full suite over main fails on main's code alone, each other cause a
fault to fix where it lies, never by a retry, a longer timeout or a
skip. From 27 Dec its red runs had these causes, beside a demo copy's
refused drop and a page's panels and menus opened before it hydrates
(main@1321, @1332, @1338):

- **`record-menu` in WebKit** failed seven runs over main (main at
  c08d3504, 0b504813, 36b7584a, 9cf677a9, 5c60493e, 17a1201f and
  55539c2b, after the hydration fix too). Six fell on the tasks' board,
  just after Camille moves Next's first card to Active from its menu:
  the next card's menu, or its Move to, shut as it opened, or never
  showed, the focus left on the page's body. The fault was the board's.
  Once a card's move stood, the board drew the card back in the column
  it left for half a second, until the read the move brings landed.
  The board's swimlanes are projects, so the card's swimlane grew and
  shrank, and every card under it jumped. WebKit tells of a scroll late:
  the scroll that focusing the next card made came after its menu had
  opened, found that card moved, and shut the menu, which shuts at a
  scroll that moves its target. Chromium and Firefox told of the scroll
  before the key that opened the menu. The card now stays where its
  moves left it until that read lands (`MoveState`'s `column`, [the
  UI](../../apps/org/core/libs/ui/index.md)), and a test of the kit
  holds it. On 30 Dec ten runs in WebKit alone on main's code, at a
  load of 14 to 32 on 16 cores, all passed, the card drawn back in
  each one traced, so the jump was seen and the failure itself was
  not; then ten runs on the fix, in all three browsers, at a load of 15
  to 56, all passed, WebKit's in 45 to 90 s, and in the two traced on
  it the moved card was never drawn back. The seventh, at 36b7584a,
  fell on the expenses' board before any move, Hugo's right click
  showing no menu; a menu opened before the page hydrates, which
  6635da00 fixed, is its likeliest cause, and it did not recur in these
  runs.
- **The cli's doctests**, `cargo test -p cella-cli --doc`, failed three
  runs (main@1336, @1338 at its first try, @1339): rustdoc found nine
  rlibs of the shared target missing, the same nine each time. The
  host's sweep trims the merge pass's target to its share, the units
  no build has read longest first, while a run apart still builds in
  it: its cargo works in the run's own tree, outside the target's
  checkout, under a unit the sweep does not know, so nothing keeps the
  target, and a doctest reads its deps' rlibs only at the run's end.
  At main@1339 the sweep's pass at 03:48 CET took 1.0G from the target
  while the run, started at 03:17, still built in it. The fix is the
  host's: the sweep keeps a target any cargo, rustc or rustdoc builds
  in by its `CARGO_TARGET_DIR`.
- **`left`**, a drop left in flight by a reload, failed in Chromium
  (main@1321) and Firefox (main@1332): the dropped card is not shown in
  the active list within 30 seconds of the reload. Of the causes left
  on main and not the host's, it failed the most runs, and its fault
  is the test's: it dropped the drop's held answer as soon as Camille
  chose Leave, while the page she leaves still ran, so the kit's `post`
  sent the drop once more past the hold and her browser signed it
  there; the board she landed on, read before that signature, drew the
  card in Next with no draft left to replay. The test holds each answer
  until the reload has landed on the next document, as a reload drops
  what its page waited on.
- **`telar`** failed twice on main's code: seven of the form's 47
  defaults left untaken (main@1321), and a policy worded otherwise than
  `cta-es:open-books` reads (main@1338), which main@1339 fixes.
- **`install`** expected Spain's, France's and the US's data where
  pack-uk adds Britain's (main@1338), which main@1339 fixes.
- **`perf`**: the record route ready in 2401 ms against its 1500 ms
  budget under the box's load (main@1321), which perf's reference load
  measured beside it answers since main@1331.
- **The four-hour deadline** stopped two runs with no verdict: main@1321
  at its retry, and main@1333, held by the box's load of 65 to 97 on
  16 cores, its e2e on one worker.
- **The qualify of main@1339** (17a1201f, from 03:49 CET on 29 Dec)
  failed six e2e scenarios: `editor` ("shows the rate card, and the
  version a motion adopts", a timeout), `new`, `authority-walk`
  ("before any close: the chain, Sofia's powers and refusals"),
  `crowd`, `states` (a timeout in Chromium) and `sent` (a timeout in
  Chromium and Firefox). Five fell between 05:00 and 07:15 CET, while
  the box's load stood at 78 to 104 with 26 to 36% of its time stalled
  on memory. Its note counts `editor` in WebKit the one failure, failed
  again at its run alone, and the other five flakes, each passing at
  its run alone. On 29 Dec from 19:53 CET they ran on main's code in
  all three browsers, three scenarios at once, until the run was
  stopped: `editor`, `authority-walk` and `crowd` ten times each, `new`
  six times, and `sent` and `states` not at all. How many of those runs
  had the load under 30 on 16 cores throughout is unrecorded, so none
  counts as a run at a quiet load. Every failure was the same: the
  scenario's one shell server answered its browsers nothing for 30
  seconds, a page's load, a click's post or a draft's save timing out
  in the browsers it drove then, and each fell while the box stood at a
  load of 35 to 58, 57 to 70% of its time stalled on its cores.
  `authority-walk` failed four of ten, in its walk before any close,
  each while `editor` ran on both other workers, and its six others
  passed in 55 to 108 s; `editor` passed nine of ten, its tenth failing
  in Chromium's comments beside three `crowd` runs; `crowd` passed ten
  of ten and `new` six of six. On 30 Dec from 00:27 to
  01:18 CET, `sent` and `states` ran ten times each and `new` four
  times more, one at a time on main's code in all three browsers, the
  load read every ten seconds: every run passed. Of `sent`'s ten, eight
  ran with the load under 30 throughout and two at up to 35 and 52; of
  `states`', five under 30 and five at up to 30 to 36; of `new`'s four,
  one under 30 and three at up to 34, 49 and 71. From 08:30 CET on 30
  Dec they ran again the same way, one at a time, each run started once
  the load had stood under 30 for 30 seconds, until each of the six had
  ten runs at a quiet load, the load under 30 throughout:

  - `authority-walk`: ten runs at a quiet load, all passed, in 130 to
    150 s, its walk before any close among them; three above it, at up
    to 32, 39 and 124, all passed.
  - `editor`: ten runs at a quiet load, all passed, in 236 to 271 s,
    its rate card and the version a motion adopts among them; two above
    it, at up to 31 and 53, both passed.
  - `crowd`: ten runs at a quiet load, all passed, in 128 to 135 s; none
    above it.
  - `new`: one run of 00:27 CET and nine after 08:30 CET at a quiet
    load, all passed, the nine in 158 to 174 s; three above it, the
    three of 00:27 CET, all passed.
  - `states`: five runs of 00:27 CET and five after 08:30 CET at a
    quiet load, all passed, the five in 83 to 91 s; six above it, the
    five of 00:27 CET and one at up to 31, all passed.
  - `sent`: eight runs of 00:27 CET and two after 08:30 CET at a quiet
    load, all passed, the two in 81 and 87 s; two above it, the two of
    00:27 CET, both passed.

  So each of the six passed ten runs of ten at a quiet load, and every
  failure whose load was read fell above it, the qualify's five at 78
  to 104 and those of 29 Dec at 35 to 58: the cause of each is the
  box's load, which is the suite's to bound, never the test's, and none
  of the six has a fault of main's code or its test to fix here.

`cella release qualify`, at a candidate's commit ([the
CLI](../../apps/org/core/shells/cli/index.md#commands)), records the
verdict of a release candidate, judged against the last green commit the
candidate descends from (the operator, 20 Nov): it finds the nearest
ancestor whose recorded verdict is a pass and judges the candidate
against it. It runs on the dev cluster, started on the candidate's own
extension at its ports and stopped after where it found none running,
so it needs no cluster started beside it. `cella check` and every part
of `cella test` but its e2e always run; the e2e in Chromium, Firefox and WebKit runs only the
scenarios the diff from that commit reaches (`cella test e2e --since`),
the rest carrying its verdict, and every scenario where the diff
touches core, the fixtures, the CLI or the flake, never the smoke set
in their place; the module check, the flake's one check of the host,
which boots no VM, runs where the package changed; the release's package itself, `nix build .#cella-org`, the closure the module deploys, is built every time, nix taking it from its store where nothing it holds changed, so a pass is a commit a host can be switched to; and the preview's
sign-in is smoke-checked, by the
`Test accounts` list it shows Lanterne's fixture members under. A
nightly full run, `--full`, judges main's head by every scenario, so
the timing and engine flakes a selection misses still show. A
qualify's e2e runs every scenario it chose to its end, one failing
stopping none after it, and names each that failed with the browser
it failed in, so one run shows every blocker rather than the first in
the alphabet. Each that failed in a browser is then run once more, after
the others, at one worker and in the browser it failed in alone, so
the box's load that starved it is its own; one that passes then is a
flake, which counts as no failure, and one that fails again fails the
qualify. A qualify runs no scenario a third time, and no other run
retries one: a lane's gates and the `test` flow keep a failure as their
verdict. Each
verdict, pass or fail, is a git note on the candidate's commit under
`refs/notes/qualify`, naming the green commit it was judged against,
each flake with its browser and, for a failure, each scenario that
failed again, and pushed to the forge with `--remote`, where `cella
release` reads it. A qualify whose cluster will not start, its part
`db`, has judged nothing of the candidate: it fails saying why and
records no note, so the box's next run qualifies the same head again
rather than taking it as judged. A failure on main is fixed first, as a red main is,
and a flake is a fault too: the doctor reads the flakes a note names
and plans the fix of each.

A preview of main is reached through an SSH tunnel, never published:
`cella preview serve` listens on its host's `127.0.0.1` alone, and
`cella preview open`, run on the operator's own machine, forwards a
port of that machine's loopback to the preview's on the host and opens
the browser on it, the host the operator's config names (`preview =
"<host>"`) unless `--host` names another. The tunnel lasts as long as
the command does, so only one who reaches the host by SSH reaches the
preview, and only while they hold it open ([the
CLI](../../apps/org/core/shells/cli/index.md#commands)).

Main itself is seen in the preview alone, and the preview is private
(the operator, 19 Nov). On bacillus it follows cella's main: each time
main's tree moves outside `_corpus/` and `apps/site/`, the host runs
`cella preview build` on it and restarts `cella preview serve`, which
serves the build on a fresh Lanterne. No proxy, gate or name of the
host's publishes it, so a page of main is never in public and the
operator opens it by `cella preview open` alone. Its sign-in offers
Lanterne's fixture members, whose keys are TEST-ONLY, which is why it
never leaves the host's loopback.

`cella release deploy REV --deploy PATH --host NAME --url URL` puts a
release on a host. It refuses a commit with no passing verdict before it
builds anything, and a deployment checkout with changes, since what it
builds is a commit of each. It says what the host runs, read from what
runs: the commit the running app reports at `/_cella/release`, which a
scope's server and a demo's front answer from `CELLA_RELEASE`, or, where
the app does not answer, the `/etc/cella/release` of the host's
`/run/current-system`; the module writes both from the commit of cella
it was built from ([the module](#the-module)). It builds the host `NAME`
of the deployment's flake at `PATH`, its `cella` input overridden to the
release, and where that system is the one the host runs it does
nothing. Where it is a generation the host was switched back from, it is
not tried again, which it reads from the host's generations alone: a
generation was switched back from where the one after it is the one
before it again, or where it stands above the profile's current one, as
`--rollback` leaves it. So a pair of cella's commit and the deployment's
that failed is not tried again while the host keeps its generation, and
a new commit of either is a new system, and tried.

It switches only once every name the new system's Caddy serves resolves
to the host. It reads those names from the system as built, its
`/etc/cella/names`, which the module writes ([the module](#the-module)),
and the host's own addresses from both sides of the switch: the global
ones the host holds now, and those the system as built declares, its
`/etc/cella/addresses`, so an address the switch gives the host, as a
static IPv6 one the running system lacks, counts as the host's before
it holds it. A name resolves to the host where it resolves to an
address, A or AAAA, and to none but the host's. While a name the running system does not serve yet
does not, as a name new to a DNS record that has not answered does not,
it says the name, what it resolved to and the host's addresses, and
exits 0 having copied, dumped and switched nothing, so the pair is
neither run nor switched back from, and its next run switches the first
time the record answers, with no one asked and nothing kept between the
runs (the operator, 15 Dec: the deploy waits on DNS, and is never asked
about by date). A name the running system serves already that does not
resolve to the host is said the same way, and holds nothing back.

Otherwise it copies the system to the host and dumps the host's cluster
before the switch by the new system's own `/etc/cella/dump`, run from
the system's store before the system is active, to
`/root/pre-deploy-<UTC time>.sql.zst`, every database but a demo's own,
its templates and its visitors' copies, keeping the newest three, and
refusing a system that has no such dump, whose cella predates the
command. The dump is a link in the system's `etc` to a script the store
holds executable, never a file given a mode, which NixOS makes
executable only as it copies it into `/etc` on activation, after the
switch the dump must come before; then it makes the system the profile's next generation,
switches to it and proves it live: each `--url`'s `/_cella/release` answering the
release, asked again for up to two minutes while its servers start, then
`cella smoke` on each URL once (`--scope` passed on for a scope's), which
makes one visitor copy at most. Where the proof fails it makes the
generation it switched from the profile's next one again and switches to
it, so the host runs what it ran and the failed system is one switched
back from. It keeps no state directory and writes nothing to the
deployment's repository; it prints one line for each step, exits 0 on a
switch proven live or on nothing to do and 1 on a refusal or a switch
back, and holds no credential: it reaches the host by the ssh name
`NAME`, whose login is root's, as the caller's ssh config gives it.

`--after COMMAND` runs `COMMAND` once a switch is proven live, by `sh
-c` where the deploy runs, with the release's commit, the host and each
URL, a space between them, in its environment as `CELLA_RELEASE`,
`CELLA_RELEASE_HOST` and `CELLA_RELEASE_URLS` (the operator, 15 Dec: "If
deploy succeeds, have an agent on the box also QA it"). The agent, its
brief and its unit are the box's, declared in the workshop's host
config; cella only starts it, and what it finds is a fix, never a switch
back of a release its proof passed. It runs never after a switch back, a
wait or nothing to do, and since follow switches only where what runs
differs, a release is checked once, with nothing stored to say so. Its
failure is said in the deploy's output and leaves the switch standing,
the deploy exiting 0 all the same.

`cella release follow --deploy PATH --host NAME --url URL` keeps a host
on the newest release, in one idempotent pass (the operator, 16 Dec):
it reads what the host should run, the newest commit of main whose
verdict is a pass, derived from the verdicts and ordered by main; reads
what the host runs as a deploy reads it; and where the two differ it
deploys the first as `cella release deploy` does, its `--after` passed
on, and where they match
it does nothing and says so. It compares the two commits only for
equality, never by ancestry: what the host runs need not be on main, so
one a rewrite of main's history took off it is replaced as any other is,
and no history rewrite strands a host. Where no commit of main has
passed it does nothing and says so. With `--remote` it reads main and
the verdicts as that remote holds them, fetched first. It stores
nothing, so a second run does nothing. It runs on an event and on a
timer: `cella release qualify --follow NAME`, given the same `--deploy`,
`--url` and `--after`, runs it for the host once it records a pass, and never on
a failure, so a qualified commit reaches the host as it is judged; the
box's hourly timer, declared in the workshop's host config, calls it as
a backstop.

`cella release status --deploy PATH --host NAME --url URL` says what a
host runs against main's newest release, and where they differ how long
the host has been behind and why follow has not moved it (the operator,
15 Dec: a host a day behind what main has qualified is a stall raised to
the planner). Both are derived, never kept: it is behind since the
earliest pass of main recorded after the verdict of what it runs, read
from the verdicts' times, so a host that sat on one release while main
qualified commit after commit shows every day of it, and one whose
commit a rewrite took off main is measured from its own verdict all the
same; and why is what a deploy would find, the release's system failing
to build, the host switched back from it, or a name new to it that does
not resolve to the host, else nothing derived, follow having not run or
failed before it switched. With `--lag HOURS` it prints nothing until
the host has been behind for that long and then one line, for the
box's health probe to call and the doctor to read; it exits 0 either way and
copies, switches and stores nothing.

`cella release rollback --host NAME --url URL` switches a host back a
generation, building nothing and needing no deployment: it switches to
the system of the newest generation before the profile's current one
that the host does not run and was not switched back from, which it
reads from the host's generations alone. It refuses, switching nothing,
where the profile's current generation is itself a switch back, its system
the one two generations before it with another between, as a deploy's
switch back and a rollback leave it: the host runs the last system proven
live already, and its generations cannot tell a deploy's switch back from
a rollback's, so a second rollback is a switch by hand. It refuses too
where there is no such generation. It says what the host runs and
the generation it goes back to, dumps the cluster by the running
system's `/etc/cella/dump` as a deploy does by the new one's, makes that
system the profile's next generation, switches to it and proves it live
as a deploy does: each `--url`'s `/_cella/release` answering the commit
the system names in its `/etc/cella/release`, then `cella smoke`, or
`cella smoke` alone where it names none, its cella predating the
command. So the system it left is one switched back from, which neither
a deploy nor follow tries again, and the host stays on the generation it
went back to until a new commit of cella or of the deployment is
deployed. Where the proof fails it switches to what it ran, as a deploy
does. It writes no commit and no tag, keeps no state, waits on no DNS,
since every name the older system serves it served before, and exits 0
on a switch proven live, 1 on a refusal or a switch back.

Lanterne's demo at demo.cella.coop runs from the workshop's flake,
which `cella release deploy` builds with its `cella` input overridden to
the release; the workshop's lock is only the pin a hand deploy builds
(the operator, 16 Dec).
app.cella.coop, the demo's first name, redirects permanently to
demo.cella.coop, so old links keep working (the operator, 15 Dec).

A host is proven live by its URL: `cella smoke <url>` asks a running
one over HTTPS what a visitor sees, its demo's front, one visitor copy
and that copy's sign-in, or a scope's sign-in offering no one, and fails
naming the first check it refuses
([the CLI](../../apps/org/core/shells/cli/index.md#commands)). It reads nothing inside
the host: the database's own rows, such as the demo template's flags and
comment, a visitor's copy and its role, are read by the e2e scenario
`front` over a cluster of its own ([a visitor's scope](#a-visitors-scope)),
and what a host's configuration holds by the module's check
([the module](#the-module)).

## Mail

The org app sends no mail, in a scope or a demo. Cella's mail is the
site's: its sign-up and contact forms post to the production host's
Listmonk and contact endpoint, which mail the address given. Outside
production, in the dev server, a preview, staging, a local build or a
test run, nothing is sent to an address outside cella.coop: the site's
forms refuse it before it leaves, naming the address and the fix, an
address such as `hello+test@cella.coop`. Production is the scope its
configuration names, the site's release build given
`PUBLIC_SITE_SCOPE=production` by `cella site release`, never one
guessed from a host name ([the forms](../../apps/site/index.md#the-forms)).

## Packaging

A host installs a scope from the flake, never from a checkout. The
flake's `cella-pg` is the notary as a Postgres 18 extension, built by
cargo-pgrx 0.19.4 against Postgres 18.7, the release that fixes
CVE-2026-6460, in the sandbox: its shared library and its control and SQL
files, every version's upgrade script among them, laid out as nixpkgs'
`postgresql.withPackages` takes an extension, so a host's Postgres is
`postgresql_18.withPackages (p: [ cella-pg ])` and its
`shared_preload_libraries` names `cella`. A host moves from 18.6 to 18.7
by a restart, with no dump; since 18.7's release notes ask that GIN
indexes be rebuilt, each org scope's database then runs
`REINDEX INDEX CONCURRENTLY cella.log_about`, the log's one GIN index, as
the cluster's superuser (`postgres`, as the setup unit connects) and
outside a transaction block, which `CONCURRENTLY` needs. The demo's
templates take no connection and need none: `cella demo template`
rebuilds each on a new build, and its copies are made from them.
A host on the module's default Postgres, its own `pkgs.postgresql_18`,
takes 18.7 only when its own nixpkgs carries it.

The flake's `cella-org` is the org app as one derivation: the shell
built with adapter-node, its node modules (a fixed-output fetch of the
pnpm store the lockfile names, whose hash the flake holds and a change
to the lockfile changes), the tree it migrates and seeds from, and the
`cella` CLI, built with its admin commands alone and none of a
developer's ([one cella](../../apps/org/core/shells/cli/index.md#one-cella)), which runs
from that tree as from a checkout built already
([the CLI](../../apps/org/core/shells/cli/index.md#on-the-path)), with Postgres 18's
client binaries, node and DuckDB with the extensions the analytics shell
loads. Its tree leaves out what it never reads, at build or at run
time: the slices' and the tools' unit tests, the markdown docs, and
every e2e scenario but the stories a seed plays, which
`tools/seed/stories.json` names and a demo's template plays from it, and
their helpers; so a change to those alone builds the same derivation,
and neither the package nor a host rebuilds. Its `cella-server` runs
the built server as `cella serve --prod` does. Its CLI's HTTPS,
rustls on aws-lc-rs, links the AWS-LC the derivation gives it,
nixpkgs' `aws-lc` found by `pkg-config`, never one it expects to find
on the machine that builds it, so `nix build .#cella-org` builds on a
host as on the box. Its closure holds no key, no session key and no
database: those
are the host's, and its state is in `CELLA_DATA`.

### The module

The flake's `nixosModules.cella`, `services.cella`, runs a host's
scopes on its one Postgres 18 cluster: `cella-pg` preloaded, the
notary's and the vault's key files at the paths the host names, and for
each scope under `scopes.<name>` a database and three units of its own.
The module never makes a notary's or a vault's key, and none is in the
store: `cella key init` makes each, once, by hand, owned by `postgres`,
which reads them. Its check, `checks.module` (`nix/check.nix`),
evaluates it on a scope's host, a shared demo's and a visiting demo's,
booting nothing, and reads from each its units and their order, the
visiting front's limits and the rules by which Postgres lets each role
in, and the nightly backup of every scope that is no demo, and builds
the dump each system's `etc` links to, finding it executable in the
store before any activation. What a
running scope does is the e2e scenarios': `restore` takes a backup and
restores it, `demo` signs in to a demo build and writes, and `front`
serves visitors their copies ([a visitor's scope](#a-visitors-scope)).
No check boots a VM: a host is proven by `cella smoke`
([releases](#releases)).

| Option | What |
|---|---|
| `enable` | the module |
| `package`, `extension` | the flake's `cella-org` and `cella-pg` unset |
| `keyFile`, `vaultKeyFile` | `cella.key_file` and `cella.vault_key_file`, set in `postgresql.conf`; every scope on the cluster is signed by its one notary key |
| `vaultKeyPrevious`, `vaultKeysKept` | `cella.vault_key_previous` and `cella.vault_keys_kept`, for a [rotation](#keys) |
| `stateDir` | `/var/lib/cella` unset; each scope's `<stateDir>/<name>` holds its session key and its analytics shell's `.data`, the `cella` user's alone |
| `backup.enable`, `.dir`, `.at`, `.keep` | the nightly `cella backup` of every scope that is no demo, as `postgres`, into `<dir>/<name>/<UTC time>` (`/var/backup/cella`, 03:00, the newest 7 kept unset) |
| `scopes.<name>.database` | its database, `<name>` unset |
| `scopes.<name>.address`, `.timezone` | `cella.scope` and `cella.timezone`, set on its database; unset, left to its founding |
| `scopes.<name>.port`, `.analyticsPort` | its server's port on 127.0.0.1 and its analytics shell's on localhost, each the host's own |
| `scopes.<name>.environment` | more of its server's settings, such as `CELLA_PATIENCE` |
| `release` | the commit of cella the host runs, the flake's own unset (`self.rev`, else `self.dirtyRev`, else `unknown`): each server's and front's `CELLA_RELEASE`, which `/_cella/release` answers, and the system's `/etc/cella/release`, beside `/etc/cella/names`, each name its Caddy serves, a virtual host's and its aliases, on a line, none where Caddy is off, and `/etc/cella/addresses`, each address the system gives its interfaces statically, IPv4 and IPv6, without its prefix length, on a line, none where it declares none, and `/etc/cella/dump`, root's dump of the cluster into the file it is given, compressed by zstd, a script the store holds executable so a deploy runs it from a system not yet active, every database but a demo's own, its templates and its visitors' copies, which a deploy takes before it switches ([releases](#releases)) |
| `scopes.<name>.demo.enable`, `.scenario` | a demo's scope ([the demo](#the-demo)), its template played with `authority-walk` unset |

Each scope is three units. `cella-<name>-setup`, a oneshot as
`postgres`, makes its database if it is missing, sets its address and
timezone, and migrates it with `cella migrate --url`, so a restart after
an upgrade migrates it; a shared demo's builds its template and its
copy instead, and a visiting demo's both its templates, Lanterne's and
the unfounded one, and its front's role. `cella-<name>-analytics` runs
its [analytics shell](#the-analytics-shell). `cella-<name>`, its server, runs
`cella-server` as the `cella` user, which logs in as `cella_app` over
Postgres's socket (`pg_hba` maps the `cella` user to `cella_app` and
`cella_analytics` on the scopes' databases alone), on `127.0.0.1:<port>`,
with a session key it makes on first start and keeps. The host serves
each port behind its own proxy, which terminates TLS and sets
`x-forwarded-proto`; the module opens no port.

Since the notary's key is the cluster's, every scope on a host is signed
by one key: the module refuses a host mixing a demo's scope with an
org's, so a demo's keys are the demo's own. Every scope's server and
shell run as the one `cella` user, so a demo host serves demos only, and
an org's scope is never on a host anyone may sign in to as a demo.

The module refuses as well two scopes naming one database, counting a
demo's `<database>_template` and a visiting demo's
`<database>_unfounded` among them, and a scope's `environment` setting
`CELLA_DEMO`, `CELLA_DEV` or `HOST`: only `demo.enable` makes a demo,
and a server listens on 127.0.0.1 alone. A demo never drops a
database that is not its own: `cella demo template` renews only a
database its comment marks a template `cella demo template` made, and
`cella demo copy --replace` drops only one its comment marks a copy of
that template, each refusing any other, so turning an org's scope into
a demo by its `demo.enable` fails its setup and leaves its database as
it was.

## The demo

The demo is a production build serving Lanterne, the mock coop, and
nothing else: never a pilot org's data. `cella serve --prod --demo`
runs it, and so does the module's `demo.enable`, each setting the
server's `CELLA_DEMO`: its sign-in offers Lanterne's fixture members by
name, each marked as a demo member, whose TEST-ONLY keys anyone can
derive from their address and their device's label, as the dev
server's are, where a production sign-in offers no one; every page, the
sign-in's and each signed-in one, wears the demo's banner, saying the
org is a mock that anyone may sign in to and nothing in it is real.
The demo's scope carries its own keys, never a real scope's: its host's
notary and vault keys are the demo's, made by `cella key init`, and the
module refuses a host mixing a demo with an org's scope. The e2e
scenario `demo` asserts a demo build's sign-in, its banner and a demo
member's write, and that the same build without it offers no one.

`cella demo template --url URL [--scenario NAME]` builds the demo's
template from nothing, in the database `URL` names, logging in as the
cluster's superuser: the database dropped if it is there and made
afresh, migrated, Lanterne founded in it, then the story of an e2e
scenario played on it through the notary and the guards, as `cella seed
--scenario` plays it, `authority-walk` unset, which leaves Lanterne on
31 October 2026 with its four motions open, its bills, invoices,
meetings and mandates as its year left them ([the authority
walk](../../apps/org/fixtures/lanterne/index.md#the-authority-walk)).
The story's clock is the app role's in that database (`cella.clock`), so
the demo lives on the story's last day. The template is then marked a
template and closed to every connection (`IS_TEMPLATE`, no
`ALLOW_CONNECTIONS`), so nobody is served it, and labelled, as its
database's comment, with the tree that built it and its story: run
again by the same build with the same story it does nothing, and
`--again` builds it anew. The module's demo builds it as
`<database>_template` each time its setup starts, so it is built at the
first start and again after each upgrade, and no copy is older than the
build that serves it.

`cella demo template --unfounded --url URL` builds the unfounded
template the same way, but for its story: the database made afresh and
migrated, never seeded and never founded, so its log is empty, and a
server on a copy of it shows the founding page. Since the notary
refuses every write while `cella.scope` is unset, the founding's among
them, its database is set, as a seed sets a founded scope's, to the
scope's address `new.example` and the timezone `Europe/Paris`, which
every copy carries: a founding room's scope is `new.example` until a
host names it otherwise, and the module has no option for it. It
carries no story's clock. It is closed to every connection as Lanterne's is and labelled
with the tree that built it, `unfounded` and that address, so run again
by the same build it does nothing, and a template built with a story is
never taken for it. A visiting demo's setup builds it as
`<database>_unfounded` beside `<database>_template`, each time it
starts, and its front copies it at `/found` ([the founding
door](#the-founding-door)); a shared demo builds none.

### A copy of the template

A demo scope is served from a copy of the template, never from the
template, and a host makes as many as it serves, each a database of its
own: `cella demo copy NAME --url TEMPLATE_URL [--replace]`. The copy is
`CREATE DATABASE NAME TEMPLATE <template>`, Postgres copying the
template's files, with no migration, seed or story run again, then the
settings the template's database and roles carry there, which a copy
does not take by itself: the scope's address and timezone the founding
set and the story's clock. Its comment names the template and the label
the template had, `a copy of <template>: <label>`, so a host knows a
copy made before the template was built again. Every copy is signed by
the cluster's demo key, as its template was, and its log verifies; what
a visitor writes in one changes no other and never the template. A
demo's server makes no due write ([due
writes](../../apps/org/core/shells/web/index.md#due-writes)): its clock
stands on the story's last day, where the motions the story leaves open
are past their deadline for the visitor to close, so none closes itself
and a fresh copy holds its template's log, entry for entry, until a
visitor writes in it.

This is how a host starts many scopes from one template: per scope, a
copy made by `cella demo copy`, a server on it, `cella-server` with
`PGDATABASE` naming the copy, `CELLA_DEMO=1`, a port of its own and a
session key, and, to end it, the server stopped and the copy dropped
(`DROP DATABASE … WITH (FORCE)`). The module's demo serves one copy, the
scope's own `database`, made afresh by its setup whenever the template
was built since, so an upgrade resets it and a restart keeps what was
written. The e2e scenario `front` builds a template on a cluster of its
own: it is closed to every connection and labelled, a copy of it
labelled one, an org's database refused as a copy and as a template,
and the template, built again from nothing, holds the same log, a copy
of each verifying; the module's check reads that a shared demo's setup
builds the template and copies it, and a visiting demo's builds both
its templates ([the module](#the-module)).

## A visitor's scope

The demo serves each visitor a scope of their own, a copy of its
template, so what they do changes only what they see, and nobody signs
up. `cella demo serve` is its front, the one address the host serves
(`tools/demo-serve.mjs`), which the module runs for a demo in place of
its single server; `demo.shared = true` serves one copy to everyone, as
above, made afresh each night at `demo.resetAt` (04:00), the fallback
for a demo a presenter leads. A visitor arriving without a copy is
shown a loading page, the brand's mark lit cell by cell over
"Loading demo environment", whose script asks the front for one by a
POST from the same origin, so a crawler, which runs no script, makes
none; refused, the page asks again a few seconds later. The front then copies the template into a database
of its own (`CREATE DATABASE … TEMPLATE`, about 0.2 s), marks it `a copy
of <template>: <label>` as `cella demo copy` does, gives it a login role
of the same name, `<database>_v_<16 hex digits>`, and starts its server,
the built shell as `cella-server` runs it, with `CELLA_DEMO`, on a Unix
socket of its own in the unit's runtime directory; the page goes on to
it once it answers. The cookie, `__Host-cella-visitor`, always `Secure`,
is 32 random bytes and nothing else, never the copy's name; the front
keeps in memory alone which copy it names, when its visitor was last
seen and the address it was made for, and records nothing about a
visitor, no address, no name. It brings the visitor back to the same
copy, and the front passes each of their requests to that copy's server
and to no other, the cookie itself stripped from what the server is
handed.

A copy is a room: more than one browser's cookie may name it, where one
joined another's. Its banner offers Share this copy, a link carrying a
join code the front makes afresh for the room, 16 random bytes compared
in constant time and never logged, in the link's fragment, which no
browser ever sends a server (`/_demo/join#…`). Opening it loads a small
same-origin page, served whether or not the code still names a room,
whose script reads the fragment and posts the code here, in its body,
never a query string; the front answers that POST only from this host's
own pages, as it does `/_demo/start` and `/_demo/reset`, so a cross-site
page can never join a room on a visitor's behalf. A browser that posts
its code leaves whatever room it was in and gets a fresh cookie of its
own in this one, by the same redirect a reset gives; a room holds
`room-browsers` at once (8 unset), and a join past it, like one past the
demo's own cap, is refused with the same retrying message, and now
counts, like a copy made, against the address and host rate limits
below, so neither making nor joining is a way around the other's. The
front hands the room's server each browser's id, a one-way hash of its
cookie, never the cookie itself (`x-cella-browser`), which its member
leases are bound to, gated on being in a room at all, never a shared
demo's single copy, which has none to hand: a fixture member is one
browser's at a time there (`apps/org/core/shells/web/src/lib/server/leases.ts`), a
sign-in naming no browser id refused outright rather than let through
unleased, a second browser's refused it until the first signs out or
goes 15 minutes unseen, when the lease is freed and that browser counts
as gone from the room, for its cap and for Reset now. The front keeps
the browser's place in its room, so a visitor back from a pause lands
in the same room, never on a fresh copy; it is counted present again
only where the room has room for it, as a join is, and else waits on
the loading page, which says its turn is next and asks again every few
seconds. The front forgets a browser unseen past the room's own
`idle`, and past four times `room-browsers` kept, the longest idle
first, never one present, so what it keeps of a room never grows with
its churn. The room's server alone decides about the member: a session
whose lease lapsed is renewed on its browser's next request if no other
browser was granted the member since; if one was, the session ends for
good, even once that browser lets the member go, and its browser lands
on the sign-in, which names the member freed by the room's own record
of that browser, never a link's say-so, and never on an error page, a
page's own queries answered by a redirect its script follows rather
than a 401, in a room alone: a scope's server answers them 401. Each
grant of a member is a lease of its own, its generation sealed into the
session's cookie, and a session authorizes only while its member is
leased under that same generation: a session cookie kept past a
sign-out, carried under another browser's id, or replayed once its
browser signed in as the same member again, is never renewed. A page whose room ended under it is sent the same
way to the loading page, which says the copy was reset.
Reset now is refused unless its browser is alone in the room; a reset or
a room recycled at the cap makes a fresh one, its join code with it, so
the old link names nothing from then on. Past the cap, a newcomer with
no room of their own sees a plain page saying so, asking again every few
seconds, in place of the loading page's own line; neither
counts against the rate limits a copy made does.

The front is a single process, not a unit per visitor: one unit's
limits hold every copy, and the front needs no right to start units.
Each copy is still a process of its own, so what one visitor's server
holds, its memory, its pools, its sessions, is no other's, and the
server is the same one every scope runs. What keeps a copy to its own
database is Postgres, not the front:

- A copy's role logs in only by a password its server alone is handed,
  over the socket, to its own database: the cluster's `pg_hba.conf`
  lets `<database>_v_…` reach the database of its own name and refuses
  it everywhere else and over TCP. Its database grants `CONNECT` to it
  alone, never to `PUBLIC`. It is no superuser, makes no database or
  role, and may act as `cella_app`, so the row-level policies hold.
- The front logs in as `<database>_front` to `postgres` alone, a role
  that may make databases and roles and grant `cella_app`, but is never
  `cella_app` itself, nor a superuser: it drops a database only where
  it owns it, a copy it made, and checks the name and the copy's mark
  before it does. The setup makes the role and grants it, after the
  template is built.
- The front's unit, as a user of its own (`cella-visitors`), reaches no
  address but localhost and holds no capability: no copy sends mail or
  calls anything outside the host.

### The founding door

The front has a second door, `/found`, which gives a visitor a room
copied from the unfounded template in place of Lanterne's, so anyone
tries founding an org in a scope of their own. The front is given it
by `--unfounded <database>_unfounded`, which the module passes; with
none, `/found` says the demo founds no coop. Opening `/found` shows
the same loading page, whose script asks `/_demo/found`, a same-origin
POST as `/_demo/start` is, and goes on to the room's first page once it
answers. Such a room is a room as any other: the same server, the same
cap, limits, idle span, lifetime, Share this copy and Reset now, which
gives a fresh room of the same template. What sets it apart is the
template it was copied from, which the front keeps on the room and its
database's comment names, `a copy of <database>_unfounded: <label>`, so
the front never takes a founding room for a Lanterne room, nor drops a
database marked a copy of neither. A browser already in a founding room
opening `/found` goes on to it; one in a Lanterne room is given a fresh
founding room, its Lanterne room ending where it was alone in it, as
Reset now ends one, and kept for the browsers still in it where it was
not.

### Its limits

Each limit is an option of the module's `demo`, its default set for a
room full of people arriving at once behind one NAT address:

- **How many copies** (`visitors`): unset, the front derives it from the
  host's memory as it starts, (RAM − `reserve`) / `footprint`, the
  reserve 1536 MiB for Postgres's shared buffers, the proxy, the site
  and the rest, and the footprint 160 MiB, a copy's server (127 MiB
  resident, measured on the demo's sign-in and a write) and its
  Postgres connections. That is **6 copies per GiB of RAM** past the
  reserve: about 15 on a cx23 (4 GiB, of which the kernel keeps a
  little), 40 on a cx33 (8 GiB), 90 on a cx43 (16 GiB). Twenty to forty people arriving at once want 8 GiB.
- **How long a copy lives**: two hours with no request (`idle`), counted
  from when it was made, and two hours after its first member signs in
  however busy (`lifetime`), so no visitor holds a room for good; its
  own server, never the front, decides when that is and says so on
  every response once it holds (`x-cella-demo-ends`), which the front
  reads to time the room's end and the banner counts down once it runs.
  A room no one ever signs into outlives no lifetime, only its idle
  span. At the cap, a newcomer ends the copy idle longest if idle 5
  minutes (`evictAfter`), else the oldest if 10 minutes old (`minAge`),
  and is otherwise asked to come back in a minute; `cella smoke`'s one
  start ends no copy, and at the cap is asked to come back too.
- **How many browsers a room holds**: 8 at once (`roomBrowsers`); a join
  past it, like a copy past the cap, is refused the same way.
- **What one address may take**: all but four of the cap held at once
  (`perAddress`, null so derived), so a room behind one NAT address
  fills most of the host and leaves a few copies for others, and 30
  made or joined in ten minutes (`perAddressRate`), an IPv6 address
  counted by its /64; 60 made or joined a minute across the host
  (`perMinute`), 4 made at once (`concurrent`). Only a copy made or a
  join that finds its room counts: a refused or failed attempt costs the
  address nothing, so a page asking again locks no one out. A public
  demo with no room to host sets `perAddress` lower, to 2 say.
- **What a copy may hold**: its server 192 MiB resident (`memory`),
  past which it ends; 10 connections (`connections`) and 128 MB of
  temporary files; a request's body 2 MB (`upload`), so a file too,
  answered 413 past it, and none of no stated length (411); 64 MiB
  stored past its template (`storage`), by `pg_database_size`, past
  which it takes no write and says so, *Your copy holds as much as a
  demo copy may; Reset now for a fresh one*, and past twice which it
  ends.

The quota fails closed. A write is let through only where the copy's
last reading, at most two seconds old, what it was let write since that
reading began, what it has in flight, and the write's own body fit in
`storage`; a reading that fails refuses the write (503). A copy takes
two uploads, bodies past 64 KiB, at a time, the rest waiting their
turn, so parallel uploads pass the quota by one upload at most. The
readings share six of the front role's eight connections, waiting
their turn rather than failing.

The front ends idle, old and oversized copies each 30 s, or a quarter
of `idle` where that is shorter. Every 5 s it reads each copy's size,
ending one stored past twice `storage`, and while the disk holding
`/var/lib` has less than 1 GiB free (`diskFloor`) it makes no copy and
ends the copies storing most, as many as it takes to come back above.

The address is the last hop of `X-Forwarded-For`, so the host's proxy
must **set** that header to the client's address, never append to what
the client sent (Caddy: `header_up X-Forwarded-For {remote_host}`);
else a client names any address it likes. A CDN or another proxy in
front of the host makes every visitor its own few addresses, which the
per-address limits then count together: with one, raise `perAddress`
or take the client's address from the CDN's own header in the proxy.

A visitor's copy is a scope spawned on demand, the first form of how a
host spawns a scope per org: a database made from a template, a role
and a server of its own, and an end.

A copy that ends has its server stopped and its database dropped with
its role. A visitor whose copy ended is prepared a fresh one, the page
saying their earlier copy was reset. Reset now ends a visitor's copy
and prepares a fresh one at once, under a new cookie; a copy less than
20 s old is kept. The front starts by ending every copy an earlier run
left, and a stopped front ends its copies before it goes, so an
upgrade, which builds the template again, leaves no copy older than it.
A copy ends whatever still connects to it: as the front drops a copy it
takes the privileges of the copy's role, never to set it, once that
role may no longer act as `cella_app`, so it ends a backend that role
holds open, as a killed run's server may for a moment after it, and the
front never holds `cella_app`'s. It closes the copy to new connections,
ends its role's, and drops it without `WITH (FORCE)`: forced, Postgres
refuses the whole drop to a role that is no superuser where an
autovacuum worker, which no role holds, is in the copy, while a plain
drop ends that worker itself.

Every page of a demo build wears its banner, never dismissed, one fixed
strip along the viewport's foot, which pads the page it sits on by its
own height so it hides nothing: a flask, "Prototype · mock coop",
whose tooltip carries the operator's notice, "This is a prototype
environment for demo purposes and can't be used for real work.", and,
on a visitor's copy, that Lanterne is a mock and this copy is the
visitor's own; a timer and the time left, shown once there is one worth
watching, the room's lifetime once its first member has signed in
(`CELLA_DEMO_IDLE` and `CELLA_DEMO_LIFETIME`, which the front hands
each server, the second read against the room's own first sign-in, not
a fixed end), else the idle reset's own last two minutes, a warning;
Reset, a quiet button posting to the front; and, in a room, Copy
invite, the filled primary button, which copies the room's link and
confirms Copied, or opens it where the clipboard refuses. Nobody signs
up or sets a password: the sign-in offers Lanterne's members, as the
demo's always does, leading its panel, a browser holding no device of
its own reading why below them, collapsed. The org app sends no mail,
in a demo or a scope, and a demo's unit reaches nothing outside its
host.

The e2e scenario `front` runs `cella demo serve` as the module's unit
runs it, logging in as its own role, on a cluster of its own whose
Postgres lets that role and each copy's in as the module's rules do,
the cap at
two, the idle span 90 s, the lifetime 150 s, storage 4 MiB and one copy
to an address. A request with no cookie makes no copy; two visitors get
two, and one's write reaches neither the other's nor the template; a
copy's role reaches its own database alone, and is no superuser; an address past its copies is
refused, and its refusals cost it nothing; Reset now drops a copy for a
fresh one with the template's log; at the cap the idlest ends; a body
past 2 MB is refused, and one of no stated length; a copy past its storage
refuses a write, saying why, and past twice it ends, its database and
then its role, both waited for, while the other copy, kept busy past its
idle span however long the box's load stretches the wait, stays; parallel
uploads pass its quota by one upload at most; an IPv6 address
counts by its /64; an idle copy ends leaving no database, role, server
or socket; a copy kept busy ends at its lifetime; and a front killed
outright, with its copies' servers or alone, has its copies ended by
the next; and a room's link, its
leases and its sessions hold for each browser in it. What only a host's
configuration holds, that the unit reaches no address but localhost,
holds no capability and is held to its copies' memory, and that
Postgres refuses the front past `postgres` and a copy's role past its
own database and either over TCP, is read by the module's check
([the module](#the-module)).
