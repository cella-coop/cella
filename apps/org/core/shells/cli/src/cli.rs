use std::path::PathBuf;

use clap::{Parser, Subcommand, ValueEnum};

/// Cella's one entry point: every development and production task.
#[derive(Parser)]
#[command(
    name = "cella",
    version,
    about,
    after_help = "A slice's call is `cella <slice> <call> [--<field> <value>]…`, read from the scope's description and signed by this terminal's key; `cella <slice>` lists its calls."
)]
pub struct Cli {
    /// Stream each tool's output instead of one line per step
    #[arg(short, long, global = true)]
    pub verbose: bool,

    #[command(subcommand)]
    pub command: Command,
}

#[derive(Subcommand)]
pub enum Command {
    #[cfg(feature = "dev")]
    /// What a commit must pass: feat check, fixture check, types, svelte-check, the pruned build of core alone, the brand check, the site check, the docs check, cargo check and clippy
    Check {
        /// Run one part alone
        part: Option<Part>,

        /// Skip the feat check's SQL boundaries
        #[arg(long)]
        no_sql: bool,

        /// Type-check only the pruned feats and joints the diff from this revision reaches: a tree keeping a slice it touches; every one where it touches a file outside a slice's package; none where it touches only docs, the records, the site, the docs shell or the diagrams
        #[arg(long, value_name = "REV")]
        since: Option<String>,
    },

    #[cfg(feature = "dev")]
    /// The dev Postgres 18 cluster in .data/
    Db {
        #[command(subcommand)]
        command: Db,
    },

    /// The analytics shell: a read-only DuckDB server over the views the slices publish
    Analytics {
        #[command(subcommand)]
        command: Analytics,
    },

    #[cfg(feature = "dev")]
    /// The cella Postgres extension
    Ext {
        #[command(subcommand)]
        command: Ext,
    },

    /// Apply every feat's and graft's migrations, cascading down the tree
    Migrate {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },

    /// Back a database up into a new directory: its dump, the notary's and the vault's key files, and a manifest
    Backup {
        /// The directory to write; it must not exist
        dir: PathBuf,

        /// A database other than the dev cluster's, such as production's, on the host holding its key files
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },

    /// Restore a backup into a new database, its key files where the cluster reads them, then check the log verifies and the vault opens
    Restore {
        /// A directory `cella backup` wrote
        dir: PathBuf,

        /// The database to create on the dev cluster, by default the one backed up
        #[arg(long, conflicts_with = "url")]
        db: Option<String>,

        /// An empty database on another cluster, such as a new host's, to restore into
        #[arg(long, value_name = "URL")]
        url: Option<String>,

        /// The newest erasures the host keeps, a later backup's directory or its erasures.json, carried out again before the database opens; by default the backup's own
        #[arg(long, value_name = "PATH")]
        erasures: Option<PathBuf>,
    },

    /// Load a mock org from apps/org/fixtures
    Seed {
        /// The fixture's directory name, such as lanterne
        fixture: String,

        /// Play one e2e scenario's story into the database; reset before another
        #[arg(long, value_name = "NAME")]
        scenario: Vec<String>,

        /// A database other than the dev cluster's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },

    #[cfg(feature = "dev")]
    /// Write a body or threads of comments into a feat's own folder, as the task feat's are; refused where it has them
    Scaffold {
        /// What to give the feat: its record's body, or threads of comments on it
        part: Scaffolded,

        /// The feat, by its name, such as project
        feat: String,
    },

    #[cfg(feature = "dev")]
    /// Bring a file from another tool into the scope as a member, each record through its signed write; --dry-run undoes them all
    Import {
        /// The kind of file: members, contacts, fec, invoices, toggl, harvest, projects or tasks
        kind: String,

        /// The file to import
        file: PathBuf,

        /// The member who imports it, by address; their fixture device signs, as the dev server does
        #[arg(long = "as", value_name = "ADDRESS")]
        actor: String,

        /// Make every write and undo them all, to see what would be created and what refused
        #[arg(long)]
        dry_run: bool,

        /// A database other than the dev cluster's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },

    /// The shell on the dev database, its dev server or with --prod the built one; starts the cluster if needed
    Serve {
        /// The port it listens on, on localhost
        #[arg(long, default_value_t = 5173)]
        port: u16,

        /// Build the shell and run it as a scope's server, outside dev mode, behind TLS
        #[arg(long)]
        prod: bool,

        /// A database other than the dev cluster's, for --prod
        #[arg(long, value_name = "URL", requires = "prod")]
        url: Option<String>,

        /// Serve a demo, a mock org's scope and never a real one's: the sign-in offers its fixture members, each marked as a demo member, and every page wears the demo's banner
        #[arg(long, requires = "prod")]
        demo: bool,
    },

    /// The MCP shell beside an agent: the org's calls as tools over stdio, each write signed by the agent's own key, which the Secret Service keeps
    Mcp {
        /// The org's server, such as https://lanterne.cella.coop; CELLA_SERVER unless given
        #[arg(long, value_name = "URL")]
        server: Option<String>,

        /// The agent it acts as, by its address; CELLA_AGENT unless given
        #[arg(long, value_name = "ADDRESS")]
        agent: Option<String>,
    },

    /// The demo: its template, built from nothing, and the copies of it a scope is served from
    Demo {
        #[command(subcommand)]
        command: Demo,
    },

    /// Build the shell for production into apps/org/core/shells/web/build, its registry what an org's app.toml makes
    Build {
        /// The org's app.toml, apps/org/app.toml unless given
        #[arg(long)]
        app: Option<PathBuf>,
    },

    #[cfg(feature = "dev")]
    /// A preview of main a host serves on its loopback alone: its build apart, served in dev mode on a fresh Lanterne, and reached through an SSH tunnel
    Preview {
        #[command(subcommand)]
        command: Preview,
    },

    #[cfg(feature = "dev")]
    /// Write the shell's registry and the plugin barrels from an org's app.toml, refusing one that names what the tree lacks, leaves out a builtin feat, names a graft without its feats or leaves out a graft whose feats it installs
    Registry {
        /// The org's app.toml, apps/org/app.toml unless given
        #[arg(long)]
        app: Option<PathBuf>,
        /// Print the registry's view of a jurisdiction, its pack, by its ISO 3166-1 code: what each installed slice holds for it, level by level; it writes nothing
        #[arg(long)]
        view: Option<String>,
    },

    #[cfg(feature = "dev")]
    /// Record an expansion of the public contracts in apps/org/public.json, a new domain event version in apps/org/events.json, and a new legal mandate in apps/org/legal.json, refusing what went or changed
    Public,

    #[cfg(feature = "dev")]
    /// Write apps/org/flows.json from what the guards read: each op's ends, the feats its guards read, but its own slice, the circles and the people
    Flows,

    #[cfg(feature = "dev")]
    /// Write the brand's tokens, fonts, mark, wordmark and icons from packages/brand/house.json
    Brand,

    #[cfg(feature = "dev")]
    /// The docs shell in apps/docs: its dev server or its static build
    Docs {
        #[command(subcommand)]
        command: Docs,
    },

    #[cfg(feature = "dev")]
    /// The landing site in apps/site: its dev server, its static build, or its release to cella.coop
    Site {
        #[command(subcommand)]
        command: Site,
    },

    #[cfg(feature = "dev")]
    /// The Rust and tool tests, the org app of core alone signed in to, then each slice's tests and the e2e scenarios on fresh databases
    Test {
        #[command(subcommand)]
        only: Option<Test>,

        /// Run only the suites the diff from this revision reaches: the slice tests sharing a feat with a slice it touches, the e2e scenarios it reaches, and the other parts where it touches what they read
        #[arg(long, value_name = "REV")]
        since: Option<String>,
    },

    #[cfg(feature = "dev")]
    /// Releases of cella: a candidate qualified against the last green commit it descends from, and the verdict recorded against its commit
    Release {
        #[command(subcommand)]
        command: Release,
    },

    /// Fold a database's log into a fresh one migrated as the scope's, entry by entry, recording a checkpoint every so many entries; then its log verifies
    Fold {
        /// The database on the dev cluster whose log is folded
        db: String,

        /// The database to fold it into, made afresh unless --from resumes it
        #[arg(long, value_name = "NAME")]
        into: String,

        /// The entry to stop at, the end of a write; by default the log's head
        #[arg(long, value_name = "N")]
        to: Option<i64>,

        /// Resume the database folded into at its checkpoint at entry N, its state hashed again first; at 0, a fresh one as it stands
        #[arg(long, value_name = "N")]
        from: Option<i64>,

        /// How many entries apart the checkpoints are, each at the end of a write
        #[arg(long, value_name = "N", default_value_t = crate::fold::EVERY)]
        every: i64,

        /// Then compare the two databases' folded slices, by state hash and row for row
        #[arg(long)]
        compare: bool,
    },

    /// Check a running host by its URL, as a visitor: its front, one visitor copy and its sign-in, or a shell's sign-in
    Smoke {
        /// The host, such as https://demo.cella.coop/
        url: String,

        /// The host serves a scope, no demo: its sign-in offers no one and wears no banner
        #[arg(long)]
        scope: bool,

        /// The landing site too, such as https://cella.coop/
        #[arg(long, value_name = "URL")]
        site: Option<String>,
    },

    /// The notary log
    Log {
        #[command(subcommand)]
        command: Log,
    },

    /// The vault of personal data
    Vault {
        #[command(subcommand)]
        command: Vault,
    },

    /// The scope's change flags, each a feat's, which hold a change not yet whole
    Flag {
        #[command(subcommand)]
        command: Flag,
    },

    /// The algorithms the scope accepts for enrolling a key and signing a new write
    Algorithm {
        #[command(subcommand)]
        command: Algorithm,
    },

    /// The scope's signing key
    Key {
        #[command(subcommand)]
        command: Key,
    },

    /// The scopes this terminal reaches, each by the person's address there and its server's URL
    Scope {
        #[command(subcommand)]
        command: Scope,
    },

    /// This terminal's device key in a scope, held in the operating system's keystore
    Device {
        #[command(subcommand)]
        command: Device,
    },
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Scaffolded {
    /// The record's body column, its save, power, guard, fold and mount, and the block its page opens on
    Body,
    /// The comment, mention and reaction tables, post, resolve and react, the Inbox's mentions and the Activity's threads
    Comments,
}

#[derive(Clone, Copy, ValueEnum)]
pub enum Part {
    /// The flake's pnpm dependencies build to the hash flake.nix names, where the lockfile, a manifest or the flake changed below main
    Lock,
    /// The feat tree's dependencies, imports, actions and SQL boundaries, and that the smoke set reaches every feat
    Feats,
    /// The mock orgs balance, their links resolve, and they show every feature and every circle a slice of its own
    Fixtures,
    /// The shell's registry is what apps/org/app.toml makes, and the registry refuses nothing in it
    Registry,
    /// The ops others reach are marked public, and no public request lost or changed a member of apps/org/public.json
    Public,
    /// apps/org/flows.json names, for each op, the ends its guards read, and no other
    Flows,
    /// The TypeScript type check of the server layers and tools
    Types,
    /// svelte-check over the shell and every slice's client layers
    Shell,
    /// The org app of core alone: every slice above core pruned from the tree and the shell's composition root, installed, svelte-checked and built; then each feat on core alone and each graft and plugin with exactly its feats, composed by the registry, installed and svelte-checked
    Pruned,
    /// The brand's generated files are what its house.json makes
    Brand,
    /// No tracked text file writes coop with a hyphen, but the site's text and the dated Records
    Spelling,
    /// Every doc heading a tool in tools/ cites, and every link a doc makes, resolves
    Cites,
    /// A slice whose code a commit since main changes says, in its index.md, an updated no older than that commit's day
    Updated,
    /// The landing site's copy check, astro check over it, its build, the figure fixture's, the diagrams' type check, then the site's tools' tests
    Site,
    /// The docs shell's spelling, astro check over it, its build and its internal links, then the docs' tools' tests
    Docs,
    /// cargo check and clippy over the workspace
    Rust,
    /// Every part but the site's and the docs'
    Org,
}

#[derive(Subcommand)]
pub enum Db {
    /// Build the extension, then start the cluster, or restart it to load a rebuilt one
    Start,
    /// Stop the cluster
    Stop,
    /// Whether the cluster runs, and where
    Status,
    /// Drop, recreate and migrate a database on the cluster, and seed it with --seed
    Reset {
        /// The database, by default the dev one
        #[arg(long)]
        db: Option<String>,

        /// Also load a mock org from apps/org/fixtures, such as lanterne
        #[arg(long, value_name = "FIXTURE")]
        seed: Option<String>,
    },
    /// psql on the dev database; arguments pass through
    Psql {
        #[arg(trailing_var_arg = true, allow_hyphen_values = true)]
        args: Vec<String>,
    },
}

#[derive(Subcommand)]
pub enum Analytics {
    /// Start the shell on the dev database, or another, reading it as cella_analytics; waits until it answers
    Start {
        /// A database on the dev cluster other than the dev one
        #[arg(long, conflicts_with = "url")]
        db: Option<String>,

        /// A database by URL, such as production's, that logs in as cella_analytics
        #[arg(long, value_name = "URL")]
        url: Option<String>,

        /// The port it serves on, on localhost; CELLA_ANALYTICS_PORT, else CORPUS_PORT plus one, else 54343
        #[arg(long)]
        port: Option<u16>,
    },
    /// Stop the shell
    Stop {
        /// The port it serves on
        #[arg(long)]
        port: Option<u16>,
    },
    /// Whether the shell runs, and where
    Status {
        /// The port it serves on
        #[arg(long)]
        port: Option<u16>,
    },
    #[cfg(feature = "dev")]
    /// Run SQL in the shell, read-only as cella_analytics, or with --report a report through the port
    Query {
        /// The SQL, over the attached scope: scope.<schema>.<view>
        #[arg(required_unless_present = "report")]
        sql: Option<String>,

        /// A report definition in JSON, checked against the views the slices publish and run on one snapshot
        #[arg(long, value_name = "FILE", conflicts_with = "sql")]
        report: Option<PathBuf>,

        /// Print JSON rows instead of a table
        #[arg(long)]
        json: bool,

        /// The port it serves on
        #[arg(long)]
        port: Option<u16>,
    },
}

#[derive(Subcommand)]
pub enum Docs {
    /// Astro's dev server, reloading on every change, until stopped
    Dev {
        /// The port it listens on, on localhost
        #[arg(long, default_value_t = 4322)]
        port: u16,
    },
    /// Build the docs shell static into apps/docs/dist
    Build,
}

#[derive(Subcommand)]
pub enum Site {
    /// Astro's dev server, reloading on every change, until stopped
    Dev {
        /// The port it listens on, on localhost
        #[arg(long, default_value_t = 4321)]
        port: u16,
    },
    /// Build the site static into apps/site/dist
    Build {
        /// Refuse any text a draft still supplies: the site's every word the operator's
        #[arg(long)]
        release: bool,
    },
    /// Put the site main holds live at cella.coop: its release build, sent to the production host
    Release {
        /// Where it goes: an ssh host, whose forced command takes it, or an absolute path, a directory standing in for the host
        #[arg(long, default_value = "production")]
        to: String,
    },
    /// Build the figure fixture and take its four screenshots into apps/site/test
    Screenshots,
    /// Format the site's text and drafts, its pages and posts, with Prettier
    Fmt {
        /// Say which files it would change, and change none
        #[arg(long)]
        check: bool,
    },
    /// Vendor an Unsplash photo with its attribution
    Photo {
        #[command(subcommand)]
        command: SitePhoto,
    },
}

#[derive(Subcommand)]
pub enum SitePhoto {
    /// Download photos and record their Unsplash credits, skipping one already vendored
    Add {
        #[arg(required = true)]
        urls: Vec<String>,
        #[arg(long)]
        name: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum Demo {
    /// Build the demo's template from nothing: its database made afresh and migrated, Lanterne seeded, a scenario's story played on it through the notary, then closed to every connection; or, --unfounded, a template migrated and never founded, its log empty
    Template {
        /// The template's database, on a cluster whose keys are the demo's own, logging in as a superuser
        #[arg(long, value_name = "URL")]
        url: String,

        /// The e2e scenario whose story is played on Lanterne
        #[arg(long, value_name = "NAME", default_value = "authority-walk")]
        scenario: String,

        /// Build the unfounded template instead: migrated, never seeded or founded, so a copy of it serves the founding page; the front's `/found` copies it
        #[arg(long, conflicts_with = "scenario")]
        unfounded: bool,

        /// Build it again where this build already built it with this story, or unfounded
        #[arg(long)]
        again: bool,
    },
    /// Copy the template into a database of its own, with the settings its database and roles carry there
    Copy {
        /// The new database's name
        name: String,

        /// The template, as `cella demo template` names it
        #[arg(long, value_name = "URL")]
        url: String,

        /// Drop the database first where it exists, else refuse
        #[arg(long)]
        replace: bool,
    },
    /// Serve each visitor a copy of the template of their own, made at their first visit and ended after it is idle: the demo's front
    Serve {
        /// The template's database, on the cluster the PG* variables reach as the front's own role
        #[arg(long, value_name = "NAME")]
        template: String,

        /// The unfounded template's database, as `cella demo template --unfounded` built it, which the front's `/found` copies for a visitor; unset, `/found` serves none
        #[arg(long, value_name = "NAME")]
        unfounded: Option<String>,

        /// The built shell each copy runs, as `cella-server` runs it; apps/org/core/shells/web/build unset
        #[arg(long, value_name = "DIR")]
        server: Option<String>,

        /// The front's limits, as `tools/demo-serve.mjs` reads them: --port, --cap, --idle, --lifetime, --upload, --storage, --per-address and the rest
        #[arg(
            trailing_var_arg = true,
            allow_hyphen_values = true,
            value_name = "OPTION"
        )]
        options: Vec<String>,
    },
}

#[derive(Subcommand)]
pub enum Ext {
    /// Package the extension into .data/ext, where the dev cluster loads it
    Build,
}

#[derive(Subcommand)]
pub enum Test {
    /// The guard primitives' tests
    Guards,
    /// This CLI's tests
    Cli,
    /// The notary's own tests, in Postgres: signature, nonce, keyring and chain
    Notary,
    /// The node tools' tests, such as the feat check's
    Tools,
    /// The org app of core alone, built as `cella check pruned` builds it, on a database migrated with core's SQL alone, served and signed in to; then each graft and plugin with exactly its feats, built, migrated and signed in to the same way; needs the dev cluster
    Pruned {
        /// Only what the diff from this revision reaches: the org app of core alone where it touches a file outside a slice's package that the pruned tree reads, and the joints whose trees keep a slice it touches
        #[arg(long, value_name = "REV")]
        since: Option<String>,
    },
    /// Each slice's own tests, or one slice's, on a database holding only its part of the tree; needs the dev cluster
    Slice {
        /// A feat or graft, such as transaction or membership-motion, or a library of the app's core with tests, such as circle
        name: Option<String>,
    },
    /// Each ruled slice's conformance, or one's: its guards are its rules compiled, over generated states TypeScript and SQL refuse and allow alike, and its fixture log replays through every upcaster chain; needs the dev cluster
    Conformance {
        /// A feat or graft whose guards are rules, such as expense
        name: Option<String>,
    },
    /// The scenarios across slices on a seeded Lanterne, or one by name; needs the dev cluster
    E2e {
        /// A scenario's file name in apps/org/core/shells/web/_e2e without .test.ts, such as admission
        name: Option<String>,

        /// The workers running scenarios at once, each on a database of its own; CELLA_E2E_JOBS unset, else three under --since, as a landing gate, and otherwise one for each two cores the load leaves idle, at most three and at least one
        #[arg(long, short)]
        jobs: Option<usize>,

        /// Only the scenarios the diff from this revision reaches, by the slices each imports or names in its `// covers:` line; all of them where it touches a file outside a slice's package
        #[arg(long, value_name = "REV")]
        since: Option<String>,

        /// Every scenario, then apps/org/core/shells/web/_e2e/overlap.md written: what each reaches, those another holds whole and the pairs sharing most; a review list, never a delete list
        #[arg(long, conflicts_with_all = ["name", "since"])]
        overlap: bool,
    },
    /// Lanterne's main routes loaded in Chromium against their budgets in apps/org/core/shells/web/_e2e/perf.json, the e2e scenario perf alone; fails naming each route over its budget; needs the dev cluster
    Perf,
    /// The fold's scale tier: Lanterne grown to a generated scope, folded in memory that does not grow with its log and re-folded from its latest checkpoint within its bound; slow, so no other target runs it; needs the dev cluster
    Scale {
        /// The members the scope grows to
        #[arg(long, default_value_t = 10_000)]
        members: usize,

        /// The years it grows over, from 2027
        #[arg(long, default_value_t = 20)]
        years: u32,

        /// Keep its two databases when it passes, which it drops otherwise, passed, failed or stopped
        #[arg(long)]
        keep: bool,

        /// Stop it where the cluster's disk has under this many gigabytes free
        #[arg(long, value_name = "GB", default_value_t = 10)]
        floor_gb: u64,

        /// Stop it where its two databases take over this many megabytes; half as much again as its estimate unset
        #[arg(long, value_name = "MB")]
        limit_mb: Option<u64>,
    },
}

#[derive(Subcommand)]
pub enum Log {
    /// Recheck the log's chain, its receipts, every signature and the head
    Verify {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum Vault {
    /// Erase the restricted personal data whose legal clock has run out: payroll after five years, receipts and books after ten
    Sweep {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
    /// Seal every vault key under cella.vault_key_file's wrap key, moving those still under cella.vault_key_previous
    Rewrap {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum Flag {
    /// Turn a feat's declared change flag on for this scope
    On {
        /// The feat declaring it, by its name
        feat: String,
        /// The flag, as its feat.toml's flags name it
        name: String,
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
    /// Turn a feat's declared change flag off for this scope
    Off {
        /// The feat declaring it, by its name
        feat: String,
        /// The flag, as its feat.toml's flags name it
        name: String,
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
    /// Each change flag the build declares, on or off in this scope
    List {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum Algorithm {
    /// Accept an algorithm for this scope, through a last day or with none
    Accept {
        /// The algorithm, ed25519 or p256
        alg: String,
        /// The last day it is accepted, YYYY-MM-DD; refused from the day after
        #[arg(long, value_name = "DAY")]
        until: Option<String>,
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
    /// Take an algorithm off this scope's list, refused from now
    Refuse {
        /// The algorithm, ed25519 or p256
        alg: String,
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
    /// Each algorithm this scope accepts, and its last day
    List {
        /// A database other than the dev cluster's, such as production's
        #[arg(long, value_name = "URL")]
        url: Option<String>,
    },
}

#[derive(Subcommand)]
pub enum Key {
    /// Create a scope signing key file, or with --vault a vault key file, readable by its owner only
    Init {
        /// Where to write it; an existing file is never overwritten
        path: PathBuf,

        /// A vault key, 32 random bytes apart from the notary's, as cella.vault_key_file reads it
        #[arg(long)]
        vault: bool,
    },
    /// Add an ML-DSA-65 seed of its own to a scope signing key file made before signed heads, keeping its Ed25519 seed
    Extend {
        /// The key file, an Ed25519 seed alone; any other file is refused
        path: PathBuf,
    },
}

#[derive(Subcommand)]
pub enum Scope {
    /// Add a scope by the person's address there and its server's URL, HTTPS but on this machine's own loopback
    Add {
        /// The person's address, such as ana@lanterne.coop
        address: String,

        /// The scope's server, such as https://lanterne.coop
        url: String,
    },
    /// List the scopes this terminal knows, the default marked, each with its enrolled device
    List,
    /// Make a known scope the default
    Use {
        /// The person's address there
        address: String,
    },
}

#[derive(Subcommand)]
pub enum Device {
    /// Make this terminal's key in the keystore and wait while a browser where the person is signed in enrols it
    Enrol {
        /// What the device is called in the person's devices, such as laptop
        #[arg(long)]
        label: String,

        /// The scope, by the person's address there; the default unset
        #[arg(long, value_name = "ADDRESS")]
        scope: Option<String>,

        /// How long to wait for the enrolment, in seconds
        #[arg(long, value_name = "SECONDS", default_value_t = 600)]
        wait: u64,
    },
    /// Wait while another of the person's devices revokes this terminal's key, then take it from the keystore
    Revoke {
        /// The scope, by the person's address there; the default unset
        #[arg(long, value_name = "ADDRESS")]
        scope: Option<String>,

        /// How long to wait for the revocation, in seconds
        #[arg(long, value_name = "SECONDS", default_value_t = 600)]
        wait: u64,
    },
}

#[derive(Subcommand)]
pub enum Preview {
    /// Build the extension and the shell, then copy the shell's build whole to a directory of its own, apart from a preview that runs
    Build {
        /// Where the copy goes, .data/preview/build unset
        #[arg(long, value_name = "DIR")]
        out: Option<PathBuf>,
    },
    /// Start or restart the cluster on the extension built, reset cella_preview to a fresh Lanterne, then serve the build on it in dev mode, its sign-in offering the fixture members, until stopped
    Serve {
        /// The port it listens on, on 127.0.0.1
        #[arg(long, default_value_t = 4173)]
        port: u16,

        /// The directory `preview build` wrote, .data/preview/build unset
        #[arg(long, value_name = "DIR")]
        from: Option<PathBuf>,
    },
    /// Reach the preview a host serves on its loopback alone through an SSH tunnel from this machine, and open it in the browser; the tunnel closes when this exits
    Open {
        /// The host serving the preview, as ssh names it: unset, the `preview` the operator's config names
        #[arg(long)]
        host: Option<String>,

        /// The port the preview listens on, on the host's 127.0.0.1
        #[arg(long, default_value_t = 4173)]
        port: u16,

        /// The port the tunnel listens on, on this machine's 127.0.0.1: unset, the preview's
        #[arg(long, value_name = "PORT")]
        local: Option<u16>,

        /// Hold the tunnel open without opening a browser
        #[arg(long)]
        no_browser: bool,
    },
}

#[derive(Subcommand)]
pub enum Release {
    /// Qualify the commit checked out: cella check, then cella test with the e2e in all three browsers since the last green commit it descends from, then the module check, the flake's one check of the host, the release's package, and the preview's sign-in; its verdict a git note on the commit
    Qualify {
        /// Every scenario, whatever passed before, as the nightly run on main's head
        #[arg(long)]
        full: bool,

        /// The preview to smoke-check, such as http://127.0.0.1:4173: its sign-in answers and offers the fixture members
        #[arg(long, value_name = "URL")]
        preview: Option<String>,

        /// Take the verdicts from this remote first, and push the new one to it after
        #[arg(long, value_name = "NAME")]
        remote: Option<String>,

        /// Say the green commit, the parts it would run and the scenarios the diff reaches, then stop, running and recording nothing
        #[arg(long)]
        plan: bool,

        /// Once the verdict is a pass, run cella release follow for this host, with the --deploy and --url given
        #[arg(long, value_name = "NAME", requires_all = ["deploy", "urls"])]
        follow: Option<String>,

        /// The deployment's flake the followed host is built from
        #[arg(long, value_name = "PATH", requires = "follow")]
        deploy: Option<PathBuf>,

        /// Each URL the followed host serves an app at
        #[arg(long = "url", value_name = "URL", requires = "follow")]
        urls: Vec<String>,

        /// The followed host's URLs serve scopes, no demo
        #[arg(long, requires = "follow")]
        scope: bool,

        /// Run this command by sh -c once the followed host is switched and proven live, as cella release deploy --after does
        #[arg(long, value_name = "COMMAND", requires = "follow")]
        after: Option<String>,
    },
    /// Print the verdict recorded against a commit; exits 0 on a pass
    Verdict {
        /// The commit, HEAD unset
        rev: Option<String>,
    },
    /// Switch a host to a qualified commit and prove it live, switching it back a generation where the proof fails; nothing records what runs
    Deploy {
        /// The release, a commit whose verdict is a pass
        rev: String,

        /// The deployment's flake, a checkout with no changes, such as the workshop's
        #[arg(long, value_name = "PATH")]
        deploy: PathBuf,

        /// The host: its nixosConfiguration in the deployment, and the ssh name that reaches it as root
        #[arg(long, value_name = "NAME")]
        host: String,

        /// Each URL the host serves an app at, proven live by its /_cella/release and cella smoke
        #[arg(long = "url", value_name = "URL", required = true)]
        urls: Vec<String>,

        /// The URLs serve scopes, no demo, as cella smoke --scope checks them
        #[arg(long)]
        scope: bool,

        /// Run this command by sh -c once a switch is proven live, never after a switch back, a wait or nothing to do; CELLA_RELEASE, CELLA_RELEASE_HOST and CELLA_RELEASE_URLS in its environment, its failure said and the switch left standing
        #[arg(long, value_name = "COMMAND")]
        after: Option<String>,
    },
    /// Deploy the newest commit of main whose verdict is a pass where the host runs another, in one idempotent pass; it stores nothing
    Follow {
        /// The deployment's flake, a checkout with no changes, such as the workshop's
        #[arg(long, value_name = "PATH")]
        deploy: PathBuf,

        /// The host: its nixosConfiguration in the deployment, and the ssh name that reaches it as root
        #[arg(long, value_name = "NAME")]
        host: String,

        /// Each URL the host serves an app at, read for what runs and proven live after a switch
        #[arg(long = "url", value_name = "URL", required = true)]
        urls: Vec<String>,

        /// The URLs serve scopes, no demo, as cella smoke --scope checks them
        #[arg(long)]
        scope: bool,

        /// Read main and the verdicts as this remote holds them, fetched first
        #[arg(long, value_name = "NAME")]
        remote: Option<String>,

        /// Run this command by sh -c once a switch is proven live, as cella release deploy --after does
        #[arg(long, value_name = "COMMAND")]
        after: Option<String>,
    },
    /// Switch a host back a generation, to the newest system before the current one it neither runs nor was switched back from, and prove it live; it builds nothing and writes no commit or tag
    Rollback {
        /// The host: the ssh name that reaches it as root
        #[arg(long, value_name = "NAME")]
        host: String,

        /// Each URL the host serves an app at, proven live by its /_cella/release and cella smoke
        #[arg(long = "url", value_name = "URL", required = true)]
        urls: Vec<String>,

        /// The URLs serve scopes, no demo, as cella smoke --scope checks them
        #[arg(long)]
        scope: bool,
    },
    /// Say what a host runs and what main has qualified; with --lag, one line only where the host has been behind main's newest release for HOURS or more, and why follow has not moved it
    Status {
        /// The deployment's flake the host is built from, a checkout with no changes, such as the workshop's
        #[arg(long, value_name = "PATH")]
        deploy: PathBuf,

        /// The host: its nixosConfiguration in the deployment, and the ssh name that reaches it as root
        #[arg(long, value_name = "NAME")]
        host: String,

        /// Each URL the host serves an app at, read for what runs
        #[arg(long = "url", value_name = "URL", required = true)]
        urls: Vec<String>,

        /// Read main and the verdicts as this remote holds them, fetched first
        #[arg(long, value_name = "NAME")]
        remote: Option<String>,

        /// Print nothing unless the host has been behind main's newest release for this many hours, and then one line; exit 0 either way
        #[arg(long, value_name = "HOURS")]
        lag: Option<u64>,
    },
}

#[cfg(test)]
mod tests {
    use clap::CommandFactory;

    use super::Cli;

    /// The developer commands, which exist only in a developer build: what a
    /// host's build, made without the `dev` feature, must not answer to.
    const DEVELOPER: &[&str] = &[
        "check", "db", "ext", "scaffold", "import", "preview", "brand", "site", "test", "release",
    ];

    /// A developer build has every developer command, and a host's none of
    /// them, nor `analytics query`, and both every admin and user command:
    /// `cella check rust` runs this test in both builds.
    #[test]
    fn developer_commands_exist_only_in_a_developer_build() {
        let cli = Cli::command();
        let has = |name: &str| cli.find_subcommand(name).is_some();
        let query = cli
            .find_subcommand("analytics")
            .and_then(|a| a.find_subcommand("query"))
            .is_some();
        if cfg!(feature = "dev") {
            for name in DEVELOPER {
                assert!(has(name), "a developer build lacks `cella {name}`");
            }
            assert!(query, "a developer build lacks `cella analytics query`");
        } else {
            for name in DEVELOPER {
                assert!(!has(name), "a host's build has `cella {name}`");
            }
            assert!(!query, "a host's build has `cella analytics query`");
        }
        for every in [
            "migrate",
            "backup",
            "restore",
            "seed",
            "serve",
            "demo",
            "build",
            "fold",
            "smoke",
            "log",
            "vault",
            "flag",
            "key",
            "analytics",
            "scope",
            "device",
        ] {
            assert!(
                has(every),
                "`cella {every}` is an admin or a user command, in every build"
            );
        }
        for user in ["mcp"] {
            assert!(
                has(user),
                "`cella {user}` is a user command, in every build"
            );
        }
    }

    /// `cella demo template` builds Lanterne's template as it always has,
    /// its story the default one; `--unfounded`, the unfounded template,
    /// which plays no story, so naming one beside it is refused.
    #[test]
    fn a_demo_template_is_founded_unless_unfounded() {
        use clap::Parser;

        use super::{Command, Demo};

        let template = |args: &[&str]| {
            let all = [
                &["cella", "demo", "template", "--url", "postgresql:///t"],
                args,
            ]
            .concat();
            match Cli::try_parse_from(all).map(|c| c.command) {
                Ok(Command::Demo {
                    command:
                        Demo::Template {
                            scenario,
                            unfounded,
                            ..
                        },
                }) => Ok((scenario, unfounded)),
                Ok(_) => panic!("`cella demo template` parsed as another command"),
                Err(e) => Err(e.kind()),
            }
        };
        assert_eq!(template(&[]), Ok(("authority-walk".to_owned(), false)));
        assert_eq!(
            template(&["--scenario", "amend"]),
            Ok(("amend".to_owned(), false))
        );
        assert_eq!(
            template(&["--unfounded"]),
            Ok(("authority-walk".to_owned(), true))
        );
        assert_eq!(
            template(&["--unfounded", "--scenario", "amend"]),
            Err(clap::error::ErrorKind::ArgumentConflict)
        );
    }

    /// The front is given the unfounded template by name, beside Lanterne's,
    /// and serves none at `/found` where it is not.
    #[test]
    fn the_front_names_the_unfounded_template_or_none() {
        use clap::Parser;

        use super::{Command, Demo};

        let unfounded = |args: &[&str]| {
            let all = [
                &["cella", "demo", "serve", "--template", "demo_template"],
                args,
            ]
            .concat();
            match Cli::try_parse_from(all).map(|c| c.command) {
                Ok(Command::Demo {
                    command:
                        Demo::Serve {
                            unfounded, options, ..
                        },
                }) => (unfounded, options),
                _ => panic!("`cella demo serve` did not parse"),
            }
        };
        assert_eq!(unfounded(&[]), (None, vec![]));
        assert_eq!(
            unfounded(&["--unfounded", "demo_unfounded", "--", "--cap", "2"]),
            (
                Some("demo_unfounded".to_owned()),
                vec!["--cap".to_owned(), "2".to_owned()]
            )
        );
    }
}
