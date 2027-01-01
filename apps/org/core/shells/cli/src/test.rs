use std::cell::RefCell;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::io::{self, Read, Write};
use std::path::{Component, Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::Instant;

use crate::cli::Test;
use crate::clock::Clock;
use crate::db::{self, Dev};
use crate::fold;
use crate::observed;
use crate::overlap;
use crate::pruned;
use crate::reach::{self, Part};
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line, quiet};
use crate::shell;

/// The database each slice test file runs on, fresh each time: a clone of
/// its slice's template, the slice's part of the tree migrated once.
const DB: &str = "cella_test";
const SLICE_TEMPLATE: &str = "cella_test_slice";
const TEMPLATE: &str = "cella_test_lanterne";
const FOLD_TEMPLATE: &str = "cella_test_fold_template";

/// A worker of the e2e run, by what each scenario it runs writes: its
/// database, `cella_test_<w>`, fresh for each, and the one its log is
/// folded into after it and dropped, `cella_test_fold_<w>`. A scenario
/// reads neither name but through the `PGDATABASE` it is handed.
struct Worker {
    db: String,
    fold: String,
}

impl Worker {
    fn new(w: usize) -> Self {
        Self {
            db: format!("{DB}_{w}"),
            fold: format!("{DB}_fold_{w}"),
        }
    }
}

/// `cella test`: what it runs is decided first, its reach where `--since`
/// is given, and the dev cluster is started only for a suite it runs that
/// needs it ([`cluster`]), building the extension or installing the build
/// kept for its sources; a cluster the run started is stopped when it ends,
/// passed or failed, as it was found. At its end, passed or failed, it says
/// each suite's minutes and each scenario's ([`Clock`]), but in a worker's
/// child, whose one scenario its parent times.
pub fn run(repo: &Repo, steps: &Steps, only: Option<Test>, since: Option<&str>) -> Result {
    let start = Instant::now();
    let clock = Clock::default();
    let dev = Dev::new(repo);
    let stopped = !dev.running()?;
    let mut ran = suites(repo, steps, only, since, &clock);
    if stopped && dev.running()? {
        ran = ran.and(dev.stop(steps));
    }
    if std::env::var_os(WORKER).is_none() {
        clock.say(start.elapsed().as_secs_f64());
    }
    ran
}

fn suites(
    repo: &Repo,
    steps: &Steps,
    only: Option<Test>,
    since: Option<&str>,
    clock: &Clock,
) -> Result {
    match only {
        None => {
            let chosen = since.map(|rev| selected(repo, rev)).transpose()?;
            parts(repo, steps, chosen.as_ref(), clock)?;
            e2e(repo, steps, None, None, since, false, None, clock)
        }
        Some(Test::Guards) => {
            clock.time("guards", || rust(repo, steps, "guards", &["cella-guards"]))
        }
        Some(Test::Cli) => clock
            .time("cli", || cli(repo, steps, clock))
            .and_then(|()| clock.time("stories", || stories(repo, steps, clock))),
        Some(Test::Notary) => clock.time("notary", || notary(repo, steps)),
        Some(Test::Tools) => clock.time("tools", || tools(repo, steps, clock)),
        Some(Test::Pruned { since }) => {
            let chosen = since
                .map(|rev| reach::diff(&repo.root, &rev).map(|files| reach::select(&files)))
                .transpose()?;
            clock.time("pruned", || served(repo, steps, chosen.as_ref(), clock))
        }
        Some(Test::Slice { name }) => clock.time("slices", || {
            slices(repo, steps, name.as_deref(), None, None, clock)
        }),
        Some(Test::Conformance { name }) => clock.time("slices", || {
            slices(repo, steps, name.as_deref(), Some(CONFORMANCE), None, clock)
        }),
        Some(Test::E2e {
            name,
            jobs,
            since,
            overlap,
        }) => e2e(
            repo,
            steps,
            name.as_deref(),
            jobs,
            since.as_deref(),
            overlap,
            None,
            clock,
        ),
        Some(Test::Perf) => e2e(repo, steps, Some("perf"), Some(1), None, false, None, clock),
        Some(Test::Scale {
            members,
            years,
            keep,
            floor_gb,
            limit_mb,
        }) => clock.time("scale", || {
            scale(repo, steps, members, years, keep, floor_gb, limit_mb)
        }),
    }
}

/// What a candidate's qualification runs of `cella test`: every part but
/// the e2e whole, and the e2e scenarios the diff from `since` reaches, all
/// of them where it reaches every one, never the smoke set in their place,
/// each that failed in a browser run once more and kept in `flakes` where
/// it then passed (`cella release qualify`, operations.md's Releases); at
/// its end, passed or failed, it says each suite's minutes and each
/// scenario's.
pub fn qualify(repo: &Repo, steps: &Steps, since: Option<&str>, flakes: &Flakes) -> Result {
    let start = Instant::now();
    let clock = Clock::default();
    let ran = parts(repo, steps, None, &clock)
        .and_then(|()| e2e(repo, steps, None, None, since, false, Some(flakes), &clock));
    clock.say(start.elapsed().as_secs_f64());
    ran
}

/// A qualify's flakes: each scenario that failed in a browser and passed
/// when run once more, with the browsers it failed in.
pub type Flakes = RefCell<Vec<String>>;

/// Every part of `cella test` but its e2e, or those `chosen` reaches, its
/// slice tests only the slices it touches, each suite timed on `clock`.
fn parts(repo: &Repo, steps: &Steps, chosen: Option<&reach::Selection>, clock: &Clock) -> Result {
    let runs = |part| chosen.is_none_or(|c| c.parts.contains_key(&part));
    if runs(Part::Guards) {
        clock.time("guards", || rust(repo, steps, "guards", &["cella-guards"]))?;
    }
    if runs(Part::Cli) {
        clock.time("cli", || cli(repo, steps, clock))?;
    }
    if runs(Part::Stories) {
        clock.time("stories", || stories(repo, steps, clock))?;
    }
    if runs(Part::Notary) {
        clock.time("notary", || notary(repo, steps))?;
    }
    if runs(Part::Tools) {
        clock.time("tools", || tools(repo, steps, clock))?;
    }
    clock.time("pruned", || served(repo, steps, chosen, clock))?;
    let tree = chosen.map(|_| trees(repo));
    let reached = chosen.zip(tree.as_ref()).map(|(c, t)| (&c.slices, t));
    clock.time("slices", || slices(repo, steps, None, None, reached, clock))
}

/// The pruned app's part, or what `chosen` reaches of it: the org app of
/// core alone where the diff reaches the pruned tree, then the joints
/// whose trees keep a slice it touches, every one without a diff
/// ([`pruned::serving`]); the cluster started only where one of them runs.
fn served(repo: &Repo, steps: &Steps, chosen: Option<&reach::Selection>, clock: &Clock) -> Result {
    let core = chosen.is_none_or(|c| c.parts.contains_key(&Part::Pruned));
    let (joints, said) = pruned::serving(repo, chosen.map(|c| &c.slices))?;
    if core || !joints.is_empty() {
        cluster(repo, steps, clock)?;
    }
    if core {
        pruned::core(repo, steps)?;
    }
    pruned::built(repo, &joints, &said)
}

/// Runs the tests of the crates `packages` names under one step.
fn rust(repo: &Repo, steps: &Steps, name: &str, packages: &[&str]) -> Result {
    let mut cmd = repo.cmd("cargo");
    cmd.args(["test", "--quiet"]);
    for package in packages {
        cmd.args(["-p", package]);
    }
    steps.run(name, &mut [cmd], passed)
}

/// The cli's crates: the CLI and the analytics shell it starts.
const CLI: [&str; 2] = ["cella-cli", "cella-analytics"];

/// The cli's tests but its seed stories, on the dev cluster: its fold test
/// migrates databases there, and its extend test loads the extension it
/// loads. Each test file of the CLI's but the stories' runs, so a new one
/// runs here from its first commit.
fn cli(repo: &Repo, steps: &Steps, clock: &Clock) -> Result {
    cluster(repo, steps, clock)?;
    let dir = repo.root.join("apps/org/core/shells/cli/tests");
    let mut files: Vec<String> = fs::read_dir(&dir)
        .map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.extension().is_some_and(|x| x == "rs"))
        .filter_map(|p| Some(p.file_stem()?.to_string_lossy().into_owned()))
        .filter(|s| s != STORIES)
        .collect();
    files.sort();
    let mut own = repo.cmd("cargo");
    own.args(["test", "--quiet", "-p", CLI[0], "--lib", "--bins"]);
    for file in &files {
        own.args(["--test", file]);
    }
    let mut rest = repo.cmd("cargo");
    rest.args(["test", "--quiet"]);
    for package in &CLI[1..] {
        rest.args(["-p", package]);
    }
    steps.run("cli", &mut [own, rest], passed)
}

/// The CLI's seed stories' test file, `tests/seed_story.rs`.
const STORIES: &str = "seed_story";

/// The CLI's seed stories, on the dev cluster: each seeds a database of its
/// own with Lanterne and its story, nearly all of the CLI's time, so a
/// landing gate runs them only where the diff reaches what seeds
/// ([`reach::parts`]).
fn stories(repo: &Repo, steps: &Steps, clock: &Clock) -> Result {
    cluster(repo, steps, clock)?;
    let mut cmd = repo.cmd("cargo");
    cmd.args(["test", "--quiet", "-p", CLI[0], "--test", STORIES]);
    steps.run("stories", &mut [cmd], passed)
}

/// The dev cluster a suite runs on, started where it is stopped, as `cella
/// db start` starts it but for the analytics shell, which a suite needing
/// one starts itself: the extension built, or the build kept for its
/// sources installed ([`db::ext_build`]). Only a suite that runs calls it,
/// so a run reaching none of them builds no extension; its start is timed
/// on `clock` as a suite of its own.
fn cluster<'a>(repo: &'a Repo, steps: &Steps, clock: &Clock) -> Result<Dev<'a>> {
    let dev = Dev::new(repo);
    if !dev.running()? {
        clock.time("cluster", || dev.start(steps))?;
    }
    Ok(dev)
}

/// The scale tier's databases, which it renews each run.
const SCALE: [&str; 2] = ["cella_scale", "cella_scale_fold"];

/// The scale tier's size on disk: the entries a member makes a year, read
/// from the run at full size (10 532 395 entries of ten thousand members
/// over twenty years), and the bytes its two databases take an entry at
/// their end, 4 208 in that run, with room for the write-ahead log
/// (architecture/sql.md, "Tests").
const ENTRIES_A_MEMBER_YEAR: u64 = 54;
const BYTES_AN_ENTRY: u64 = 4_500;

/// What the scale tier leaves free on the cluster's disk at its peak, at
/// least, since the lanes share it.
const SPARE_GB: u64 = 20;

const GB: u64 = 1_000_000_000;
const MB: u64 = 1_000_000;

/// The fold's scale tier, `tests/scale.rs`, which `cella test cli` leaves
/// out: a release build, since its generator signs millions of entries, on
/// the dev cluster, sized by its arguments; it says what it measured. It
/// drops what a killed run left, then refuses to start where its estimate
/// would leave under [`SPARE_GB`] free on the cluster's disk. While it
/// runs, the test stops itself where the disk's free room falls under
/// `floor_gb` or its databases outgrow `limit_mb`, half as much again as
/// the estimate unset; and its databases are dropped when it ends, passed,
/// failed or stopped, unless it passed and keeps them.
fn scale(
    repo: &Repo,
    steps: &Steps,
    members: usize,
    years: u32,
    keep: bool,
    floor_gb: u64,
    limit_mb: Option<u64>,
) -> Result {
    let dev = cluster(repo, steps, &Clock::default())?;
    drop_scale(&dev, steps)?;
    let entries = members as u64 * u64::from(years) * ENTRIES_A_MEMBER_YEAR;
    let estimate = entries * BYTES_AN_ENTRY;
    let needs = estimate / GB;
    let free = free_gb(&repo.data())?;
    if free < needs + SPARE_GB {
        return Err(Fail::new(format!(
            "the scale tier at {members} members over {years} years makes about {entries} entries, about {needs} GB at {BYTES_AN_ENTRY} bytes an entry, and the cluster's disk has {free} GB free, which would leave under {SPARE_GB} GB; free some, or run it smaller"
        )));
    }
    let limit = limit_mb.map_or(estimate * 3 / 2, |mb| mb * MB);
    let mut cmd = repo.cmd("cargo");
    cmd.args([
        "test",
        "--release",
        "--quiet",
        "-p",
        "cella-cli",
        "--test",
        "scale",
        "--",
        "--ignored",
        "--nocapture",
    ])
    .env("CELLA_PGPORT", &dev.port)
    .env("CELLA_SCALE_MEMBERS", members.to_string())
    .env("CELLA_SCALE_YEARS", years.to_string())
    .env("CELLA_SCALE_FLOOR", (floor_gb * GB).to_string())
    .env("CELLA_SCALE_LIMIT", limit.to_string());
    let ran = steps.run("scale", &mut [cmd], measured);
    if keep && ran.is_ok() {
        return ran;
    }
    let dropped = drop_scale(&dev, steps);
    ran.and(dropped)
}

/// The scale tier's databases dropped, where they exist.
fn drop_scale(dev: &Dev, steps: &Steps) -> Result {
    let mut cmds: Vec<_> = SCALE
        .iter()
        .map(|db| {
            let mut cmd = dev.on("postgres", "psql");
            cmd.args(["-X", "-q", "-v", "ON_ERROR_STOP=1", "-c"])
                .arg(format!("DROP DATABASE IF EXISTS {db} WITH (FORCE)"));
            cmd
        })
        .collect();
    steps.run("scale drop", &mut cmds, quiet)
}

/// The gigabytes free on the filesystem holding `dir`, as `df` says them.
fn free_gb(dir: &Path) -> Result<u64> {
    let out = Command::new("df")
        .args(["--output=avail", "-B1"])
        .arg(dir)
        .output()
        .map_err(|e| Fail::new(format!("df: {e}")))?;
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .nth(1)
        .and_then(|l| l.trim().parse::<u64>().ok())
        .map(|b| b / GB)
        .ok_or_else(|| Fail::new(format!("df says no free space for {}", dir.display())))
}

/// The scale tier's measurements, as its line `scale: …` says them.
fn measured(out: &str) -> Option<String> {
    out.lines()
        .rev()
        .find_map(|l| l.strip_prefix("scale: "))
        .map(str::to_owned)
}

/// The notary's `#[pg_test]`s, on a cluster pgrx makes for them and drops.
/// pgrx installs the extension where `pg_config` says; the Nix store is
/// read-only, so it is handed a `pg_config` naming a share and a lib
/// directory under `.data/notary-test`, which the cluster loads from as
/// the dev cluster does. Every script in the notary's `rs/sql/` is staged
/// beside the one pgrx installs, as `cella ext build` stages them, so the
/// tests install each earlier version and upgrade it. A target directory
/// of its own keeps its `pg_config` from rebuilding the workspace's
/// bindings.
fn notary(repo: &Repo, steps: &Steps) -> Result {
    let dir = repo.data().join("notary-test");
    let home = dir.join("pgrx");
    fs::create_dir_all(&home).map_err(|e| Fail::new(format!("{}: {e}", home.display())))?;
    let share = dir.join("share/extension");
    fs::create_dir_all(&share).map_err(|e| Fail::new(format!("{}: {e}", share.display())))?;
    let scripts = repo.root.join("apps/org/core/notary/rs/sql");
    for script in
        fs::read_dir(&scripts).map_err(|e| Fail::new(format!("{}: {e}", scripts.display())))?
    {
        let from = script
            .map_err(|e| Fail::new(format!("{}: {e}", scripts.display())))?
            .path();
        if let Some(name) = from.file_name() {
            fs::copy(&from, share.join(name))
                .map_err(|e| Fail::new(format!("{}: {e}", from.display())))?;
        }
    }
    let wrapper = dir.join("pg_config");
    let script = format!(
        "#!/bin/sh\ncase \"$1\" in\n  --sharedir) echo '{share}' ;;\n  --pkglibdir) echo '{lib}' ;;\n  *) exec '{real}' \"$@\" ;;\nesac\n",
        share = dir.join("share").display(),
        lib = dir.join("lib").display(),
        real = crate::db::pg_config(),
    );
    let written = fs::write(&wrapper, script).and_then(|()| {
        use std::os::unix::fs::PermissionsExt;
        fs::set_permissions(&wrapper, fs::Permissions::from_mode(0o755))
    });
    written.map_err(|e| Fail::new(format!("{}: {e}", wrapper.display())))?;
    let mut cmd = repo.cmd("cargo");
    cmd.args(["test", "--quiet", "-p", "cella", "--features", "pg_test"])
        .env("CELLA_NOTARY_TEST", &dir)
        .env("PGRX_HOME", &home)
        .env("PGRX_PG_CONFIG_PATH", &wrapper)
        .env("CARGO_TARGET_DIR", repo.root.join("target/notary-test"));
    steps.run("notary", &mut [cmd], passed)
}

/// The node tools' own tests, `tools/_tests/*.test.mjs`, on the dev
/// cluster by the PG* variables: migrate's make a database of their own.
/// The site's, `site-*.test.mjs`, which read the site, are the site's
/// check's (`cella check site`), and the docs', `docs-*.test.mjs`, the
/// docs' check's (`cella check docs`), so the org's gates read neither.
fn tools(repo: &Repo, steps: &Steps, clock: &Clock) -> Result {
    let dev = cluster(repo, steps, clock)?;
    repo.install(steps)?;
    let mut test = dev.on("postgres", "node");
    test.arg("--test");
    if !steps.verbose {
        test.arg("--test-reporter=tap");
    }
    test.args(tool_tests(repo, None)?);
    steps.run("tools", &mut [test], tap)
}

/// The checks that run their tools' tests apart from the org's: the
/// site's, `site-*.test.mjs`, and the docs', `docs-*.test.mjs`.
const CHECKS_APART: [&str; 2] = ["site", "docs"];

/// The tools' test files of a check run apart, `site` or `docs`, or with
/// none every other, sorted.
pub fn tool_tests(repo: &Repo, apart: Option<&str>) -> Result<Vec<PathBuf>> {
    let dir = repo.root.join("tools/_tests");
    let read = fs::read_dir(&dir).map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?;
    let mut files: Vec<PathBuf> = read
        .filter_map(|entry| entry.ok().map(|e| e.path()))
        .filter(|path| {
            path.file_name().and_then(|n| n.to_str()).is_some_and(|n| {
                let of = CHECKS_APART
                    .into_iter()
                    .find(|a| n.strip_prefix(a).is_some_and(|rest| rest.starts_with('-')));
                n.ends_with(".test.mjs") && of == apart
            })
        })
        .collect();
    files.sort();
    Ok(files)
}

/// What a test file is, by where it sits.
enum Kind {
    /// In a feat's or graft's package, under `_tests/`: it tests that one
    /// slice, named here, on a database holding only its part of the tree.
    Slice(String),
    /// In an app root's package, under `_e2e/`: a scenario across slices,
    /// on a database migrated whole and seeded with Lanterne.
    E2e,
}

/// The file each ruled slice holds its conformance in, `_tests/conformance.test.ts`:
/// its guards held to its rules and TypeScript to SQL (architecture/record-changes.md, "Rules,
/// enforced twice").
const CONFORMANCE: &str = "conformance";

/// Each slice's test files, slice by slice, each on a database migrated
/// with the app's core and that slice's part of the tree alone, unseeded.
/// A slice that publishes an analytical contract is migrated so even with
/// no test file: the migration applies its contract on its part alone and
/// reads each view as `cella_analytics`, or fails.
/// Given `file`, only the test file of that name each holds runs, and only
/// the slices holding one: `conformance`, as `cella test conformance` runs.
/// Given the slices a diff touches, only the slices sharing a feat with one
/// of them, each printed with why it runs or is left out ([`reach`]).
fn slices(
    repo: &Repo,
    steps: &Steps,
    only: Option<&str>,
    file: Option<&str>,
    reached: Option<(&reach::Reach, &reach::Tree)>,
    clock: &Clock,
) -> Result {
    let mut found: Vec<(String, PathBuf)> = tests(repo)?
        .into_iter()
        .filter_map(|(kind, f)| match kind {
            Kind::Slice(s) => Some((s, f)),
            Kind::E2e => None,
        })
        .filter(|(_, f)| file.is_none_or(|n| stem(f) == n))
        .collect();
    found.sort();
    // A slice that publishes a contract, and every graft holding SQL, is
    // migrated with its part of the tree alone even with no test file: a
    // graft so with exactly its feats (architecture/dependencies.md, "Removing a feat").
    let published = if file.is_some() {
        Vec::new()
    } else {
        let mut alone = contracts(repo);
        alone.extend(grafts(repo));
        alone
    };
    let mut names: Vec<&str> = found
        .iter()
        .map(|(s, _)| s.as_str())
        .chain(published.iter().map(String::as_str))
        .collect();
    names.sort_unstable();
    names.dedup();
    let chosen: Vec<&str> = names
        .iter()
        .copied()
        .filter(|n| only.is_none_or(|o| o == *n))
        .collect();
    if chosen.is_empty() {
        return Err(Fail::new(format!(
            "no slice tests for {}; slices with tests: {}",
            only.unwrap_or("any slice"),
            names.join(", ")
        )));
    }
    let chosen: Vec<&str> = match reached {
        None => chosen,
        Some((touched, tree)) => chosen
            .into_iter()
            .filter(|n| match reach::slice_reached(n, touched, tree) {
                Ok(why) => {
                    println!("{:<22} {why}", format!("reached slice/{n}"));
                    true
                }
                Err(why) => {
                    println!("{:<22} {why}", format!("left out slice/{n}"));
                    false
                }
            })
            .collect(),
    };
    if chosen.is_empty() {
        println!("{:<22} the diff reaches no slice test", "slice");
        return Ok(());
    }
    let dev = cluster(repo, steps, clock)?;
    repo.install(steps)?;
    let ran = chosen.into_iter().try_for_each(|slice| {
        let files: Vec<&PathBuf> = found
            .iter()
            .filter(|(s, _)| s == slice)
            .map(|(_, f)| f)
            .collect();
        if files.is_empty() {
            return steps.run(
                &format!("db slice/{slice}"),
                &mut dev.renew(DB, Some(slice), None),
                quiet,
            );
        }
        // The slice's part migrated once, into its template; each file then
        // on a clone of it of its own, so a file that commits a stub (an
        // authority, a guard dropped, rows) never reaches another, as node
        // would run them at once on one.
        steps.run(
            &format!("db slice/{slice}"),
            &mut dev.renew(SLICE_TEMPLATE, Some(slice), None),
            quiet,
        )?;
        files.iter().try_for_each(|file| {
            let name = stem(file);
            steps.run(
                &format!("clone slice/{slice}/{name}"),
                &mut dev.copy(SLICE_TEMPLATE, DB, true),
                quiet,
            )?;
            steps.run(
                &format!("slice {slice}/{name}"),
                &mut [node_test(&dev, steps, DB, &[file])],
                tap,
            )
        })
    });
    let mut drop = dev.on("postgres", "dropdb");
    drop.args(["--if-exists", "--force", SLICE_TEMPLATE]);
    let dropped = steps.run("db slice template drop", &mut [drop], quiet);
    ran.and(dropped)
}

/// Each e2e scenario's file on a database migrated whole and seeded with
/// Lanterne, through the handlers on the dev cluster: across workers, one
/// as many, each a child of this binary running one scenario at a time on
/// its own database (`WORKER`), every scenario run to its end. Given `since`, only those the diff from it reaches
/// ([`reach`]); given `overlaps`, every one traced and the overlaps written
/// ([`overlap`]). Given `flakes`, a qualify's, a diff reaching every
/// scenario runs them all, never the smoke set in their place
/// ([`reached`]), and each that failed in a browser runs once more
/// ([`workers`]). The shell's build, the templates and the scenarios are
/// each timed on `clock`, and each scenario apart.
#[allow(clippy::too_many_arguments)]
fn e2e(
    repo: &Repo,
    steps: &Steps,
    only: Option<&str>,
    jobs: Option<usize>,
    since: Option<&str>,
    overlaps: bool,
    flakes: Option<&Flakes>,
    clock: &Clock,
) -> Result {
    let named = scenarios(repo)?;
    let chosen: Vec<&(String, PathBuf)> = named
        .iter()
        .filter(|(n, _)| only.is_none_or(|o| o == n))
        .collect();
    if chosen.is_empty() {
        let known: Vec<&str> = named.iter().map(|(n, _)| n.as_str()).collect();
        return Err(Fail::new(format!(
            "no e2e scenario {}; there are: {}",
            only.unwrap_or(""),
            known.join(", ")
        )));
    }
    let (chosen, walks) = match since {
        Some(rev) => reached(repo, rev, &named, chosen, flakes.is_none(), clock)?,
        None => (chosen, Walks::new()),
    };
    if chosen.is_empty() {
        println!(
            "{:<22} the diff from {} reaches no scenario",
            "e2e",
            since.unwrap_or("")
        );
        return Ok(());
    }
    let dev = cluster(repo, steps, clock)?;
    // A worker's child runs the one scenario it is handed, on its worker's
    // databases, the shell its parent built.
    if let Some(w) = std::env::var(WORKER).ok().and_then(|w| w.parse().ok()) {
        let (name, file) = chosen[0];
        let trace = std::env::var_os(overlap::DIR).map(PathBuf::from);
        let worker = Worker::new(w);
        let walk = std::env::var(WALK).ok();
        return scenario(
            repo,
            steps,
            &dev,
            &worker,
            (name, file),
            walk.as_deref(),
            trace.as_deref(),
        );
    }
    // A whole run, no scenario named nor any diff, as the whole suite after
    // merge is, keeps what each scenario was seen to reach ([`observed`]).
    let record = only.is_none() && since.is_none() && flakes.is_none();
    let trace = (overlaps || record)
        .then(|| overlap::dir(repo))
        .transpose()?;
    // The load is read before the build, whose own cores it would count. A
    // landing gate, `--since` and no qualify's flakes, takes three workers
    // whatever the load; every other run what the idle cores leave room for.
    let gate = since.is_some() && flakes.is_none();
    let jobs = jobs
        .or_else(|| std::env::var("CELLA_E2E_JOBS").ok()?.trim().parse().ok())
        .unwrap_or_else(|| idle_jobs(gate))
        .clamp(1, chosen.len());
    // A scenario may drive the shell as a browser would, through its built
    // server; the build is the production one.
    clock.time("e2e build", || shell::build(repo, steps, None))?;
    let lanterne = repo.root.join("apps/org/fixtures/lanterne");
    let prepared = Instant::now();
    let result = clock.time("e2e templates", || {
        let _turn = dev.migrating()?;
        steps.run(
            "db e2e fold template",
            &mut dev.renew(FOLD_TEMPLATE, None, None),
            quiet,
        )?;
        println!(
            "e2e fold template: migrated in {:.1}s",
            prepared.elapsed().as_secs_f64()
        );
        let seeded = Instant::now();
        steps.run(
            "db e2e template",
            &mut dev.renew(TEMPLATE, None, Some(&lanterne)),
            quiet,
        )?;
        println!(
            "e2e template: migrated and seeded in {:.1}s",
            seeded.elapsed().as_secs_f64()
        );
        Ok(())
    });
    if let Err(e) = result {
        drop_templates(&dev, steps)?;
        return Err(e);
    }
    let trace = trace.as_deref();
    let ran = clock.time("e2e", || {
        workers(repo, steps, &chosen, &walks, jobs, trace, flakes, clock)
    });
    // The overlaps are written only from a whole run that passed, the
    // relations a read may name read from the seeded template.
    let written = match (&ran, trace) {
        (Ok(()), Some(dir)) if overlaps => overlap::write(repo, &dev, TEMPLATE, dir),
        _ => Ok(()),
    };
    // What each scenario that passed was seen to reach is kept, though
    // another failed.
    let seen = match trace {
        Some(dir) if record => observe(repo, &named, dir),
        _ => Ok(()),
    };
    if let Some(dir) = trace {
        let _ = fs::remove_dir_all(dir);
    }
    let cleaned = drop_templates(&dev, steps);
    ran.and(written).and(seen).and(cleaned)
}

/// Keeps what the traces in `dir` saw of each scenario of `named`, read
/// against its app's tree and shell and its static reading
/// ([`observed::record`]).
fn observe(repo: &Repo, named: &[(String, PathBuf)], dir: &Path) -> Result {
    let (suite, apps) = suite(repo, named)?;
    let scenarios: Vec<(String, String)> = named
        .iter()
        .map(|(n, f)| (n.clone(), reach::rel(&repo.root, f)))
        .collect();
    observed::record(repo, dir, &scenarios, |me| {
        let (tree, shell) = apps.get(&app_of(repo, &repo.root.join(me)))?;
        Some((tree, shell, suite.get(me)?))
    })
}

/// What the diff from `rev` reaches of `cella test` but its e2e: each part
/// printed with why it runs or is left out, and the slices it touches
/// ([`reach::select`]).
fn selected(repo: &Repo, rev: &str) -> Result<reach::Selection> {
    let files = reach::diff(&repo.root, rev)?;
    let chosen = reach::select(&files);
    for part in Part::ALL {
        match chosen.parts.get(&part) {
            Some(file) => println!("{:<22} {file} changed", format!("reached {}", part.name())),
            None => println!(
                "{:<22} the diff touches nothing it reads",
                format!("left out {}", part.name())
            ),
        }
    }
    Ok(chosen)
}

/// The slices of every app, `apps/<app>/` holding an `app.toml`, as one
/// tree: what a slice test's slice is made of.
fn trees(repo: &Repo) -> reach::Tree {
    let apps = repo.root.join("apps");
    let mut dirs: Vec<PathBuf> = fs::read_dir(&apps)
        .map(|read| read.flatten().map(|e| e.path()).collect())
        .unwrap_or_default();
    dirs.sort();
    dirs.iter()
        .filter(|app| app.join("app.toml").is_file())
        .flat_map(|app| reach::tree(app))
        .collect()
}

/// The scenarios of every app, by the path of each one's file from the
/// repository's root, and each app's slices and shell, by its directory.
type Apps = BTreeMap<PathBuf, (reach::Tree, reach::Shell)>;

/// The app a scenario sits in, `<app>/core/shells/web/_e2e/<name>.test.ts`.
fn app_of(repo: &Repo, file: &Path) -> PathBuf {
    file.ancestors().nth(5).unwrap_or(&repo.root).to_path_buf()
}

/// What every scenario of `named` reads and reaches, and the apps they
/// sit in.
fn suite(repo: &Repo, named: &[(String, PathBuf)]) -> Result<(reach::Suite, Apps)> {
    let mut apps = Apps::new();
    let mut suite = reach::Suite::new();
    for (_, file) in named {
        let app = app_of(repo, file);
        let tree = apps
            .entry(app.clone())
            .or_insert_with(|| (reach::tree(&app), reach::shell(&app)));
        suite.insert(
            reach::rel(&repo.root, file),
            reach::scenario(&repo.root, file, &tree.0, &tree.1)?,
        );
    }
    Ok((suite, apps))
}

/// Every e2e scenario by its name, in the order of its file.
fn scenarios(repo: &Repo) -> Result<Vec<(String, PathBuf)>> {
    let mut files: Vec<PathBuf> = tests(repo)?
        .into_iter()
        .filter(|(k, _)| matches!(k, Kind::E2e))
        .map(|(_, f)| f)
        .collect();
    files.sort();
    Ok(files.into_iter().map(|f| (stem(&f), f)).collect())
}

/// How many e2e scenarios the diff from `rev` reaches, each printed with
/// why it runs or is left out, running none (`cella release qualify
/// --plan`).
pub fn reach(repo: &Repo, rev: &str) -> Result<usize> {
    let named = scenarios(repo)?;
    Ok(reached(
        repo,
        rev,
        &named,
        named.iter().collect(),
        false,
        &Clock::default(),
    )?
    .0
    .len())
}

/// The scenarios of `chosen` the diff from `rev` reaches, each printed with
/// why it runs or is left out, and what each that walks the slices walks
/// where it walks only those the diff reaches, by its name, as
/// `CELLA_E2E_WALK` hands it ([`reach::walk`]); what every scenario of
/// `named` reads judges a helper the diff changes. A diff reaching every
/// scenario of `named` runs the smoke set in their place, and those whose
/// own file it changes ([`reach::smoked`]), where `smoke` says so; the
/// whole suite runs the rest after merge, as a qualification does. Each
/// file of the diff neither the map nor the record places is printed a
/// coverage gap or inert, by what it is ([`reach::Unmapped`]), and kept on
/// `clock` as a health line for the run's end.
fn reached<'a>(
    repo: &Repo,
    rev: &str,
    named: &[(String, PathBuf)],
    chosen: Vec<&'a (String, PathBuf)>,
    smoke: bool,
    clock: &Clock,
) -> Result<(Vec<&'a (String, PathBuf)>, Walks)> {
    let files = reach::diff(&repo.root, rev)?;
    let (suite, apps) = suite(repo, named)?;
    let (judging, aside) = reach::settled(&files, &suite, |f| repo.root.join(f).exists());
    for file in &aside {
        println!(
            "{:<22} removed, and no scenario imports it now: each file that did changed with it",
            format!("gone {file}")
        );
    }
    // The record every gate reads alike: the nearest observed ancestor's,
    // fetched from origin, named with the commit it observed.
    let record = match observed::Record::reachable(&repo.root, "HEAD") {
        Ok((r, from)) => {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map_or(0, |d| d.as_secs());
            println!(
                "{:<22} {} on {from}: the whole suite at {} saw {} scenarios, {} hours ago",
                "e2e observed",
                observed::REF,
                r.at,
                r.scenarios.len(),
                r.hours(now)
            );
            Some(r)
        }
        Err(why) => {
            println!("{:<22} {why}: the static map alone", "e2e observed");
            None
        }
    };
    unplaced(&files, record.as_ref(), clock);
    let judged: Vec<_> = chosen
        .into_iter()
        .map(|pair| {
            let (tree, _) = &apps[&app_of(repo, &pair.1)];
            let me = reach::rel(&repo.root, &pair.1);
            let verdict = reach::reaches(&judging, &me, &suite, tree);
            (pair, me, verdict)
        })
        .collect();
    let every = smoke && judged.len() == named.len() && judged.iter().all(|(_, _, v)| v.is_ok());
    let smoked = every.then(|| reach::smoked(&files, &suite));
    let mut kept = Vec::new();
    let mut walks = Walks::new();
    let mut left = 0;
    for (pair, me, verdict) in judged {
        let (name, file) = pair;
        let (tree, shell) = &apps[&app_of(repo, file)];
        let (verdict, whole) = judge(verdict, smoked.as_ref(), &me, suite[&me].smoke, || {
            record.as_ref().and_then(|r| r.reaches(&files, &me, tree))
        });
        match verdict {
            Ok(why) => {
                println!("{:<22} {why}", format!("reached e2e/{name}"));
                let walked = (!whole)
                    .then(|| reach::walk(&judging, &me, &suite, tree, shell))
                    .flatten();
                if let Some(walked) = walked {
                    let slices: Vec<&str> = walked.slices.iter().map(String::as_str).collect();
                    println!("{:<22} {}", format!("walks e2e/{name}"), slices.join(", "));
                    walks.insert(name.clone(), walked.json());
                }
                kept.push(pair);
            }
            Err(why) => {
                println!("{:<22} {why}", format!("left out e2e/{name}"));
                left += 1;
            }
        }
    }
    if smoked.is_some() {
        println!(
            "{:<22} {} files since {rev} reach every scenario: the smoke set runs, {} scenarios, {left} after merge",
            "e2e",
            files.len(),
            kept.len()
        );
    } else {
        println!(
            "{:<22} {} files since {rev} reach {} scenarios, {left} left out",
            "e2e",
            files.len(),
            kept.len()
        );
    }
    Ok((kept, walks))
}

/// The scenario `me`'s verdict from the static map's, `verdict`, and
/// whether it runs whole. Where the diff reaches every scenario, `smoked`
/// holds the smoke set and the scenarios whose own file it changes, and
/// every other is left out for the whole suite after merge, whatever the
/// record saw it read; `smoke` says `me` is of the smoke set. The record,
/// `seen`, runs one the static map itself leaves out where the whole suite
/// saw it reach the diff: whole for a file it read.
fn judge(
    verdict: std::result::Result<String, String>,
    smoked: Option<&BTreeSet<String>>,
    me: &str,
    smoke: bool,
    seen: impl FnOnce() -> Option<observed::Verdict>,
) -> (std::result::Result<String, String>, bool) {
    match (smoked, verdict) {
        (Some(set), Ok(_)) if !set.contains(me) => (
            Err("the diff reaches every scenario; the whole suite runs it after merge".into()),
            false,
        ),
        (Some(_), Ok(why)) if smoke => (Ok(format!("of the smoke set, as {why}")), false),
        (_, Ok(why)) => (Ok(why), false),
        (_, Err(left)) => match seen() {
            Some(seen) => (
                Ok(format!("{}, which the static map misses", seen.why)),
                seen.whole,
            ),
            None => (Err(left), false),
        },
    }
}

/// Each file of the diff neither the map nor `record` places, which the gate
/// runs nothing for: printed a coverage gap or inert, by what it is, and
/// kept on `clock` as a health line for the run's end.
fn unplaced(files: &[String], record: Option<&observed::Record>, clock: &Clock) {
    for file in reach::unmapped(files) {
        if record.is_some_and(|r| r.places(&file)) {
            continue;
        }
        let what = reach::Unmapped::of(&file);
        println!("{:<22} {}", format!("{} {file}", what.word()), what.why());
        clock.health(what.word(), &file);
    }
}

/// The smoke set's check: each feat of every app reached by a scenario of
/// its smoke set, its line `// tier: smoke` ([`reach::unsmoked`]), so a
/// diff reaching every scenario, which runs the smoke set in their place,
/// still tries each feat before merge.
pub fn smoke(repo: &Repo) -> Result {
    let start = Instant::now();
    let mut named: Vec<(String, PathBuf)> = tests(repo)?
        .into_iter()
        .filter(|(k, _)| matches!(k, Kind::E2e))
        .map(|(_, f)| (stem(&f), f))
        .collect();
    named.sort();
    let (suite, apps) = suite(repo, &named)?;
    let mut missing = Vec::new();
    let mut smokes = 0;
    for (app, (tree, _)) in &apps {
        let mine: reach::Suite = suite
            .iter()
            .filter(|(me, _)| app_of(repo, &repo.root.join(me)) == *app)
            .map(|(me, s)| (me.clone(), s.clone()))
            .collect();
        smokes += mine.values().filter(|s| s.smoke).count();
        for feat in reach::unsmoked(&mine, tree) {
            missing.push(format!("{}: {feat}", reach::rel(&repo.root, app)));
        }
    }
    let secs = start.elapsed().as_secs_f64();
    if missing.is_empty() {
        println!(
            "{:<22} ok {secs:>5.1}s  {smokes} smoke scenarios of {} reach every feat",
            "smoke",
            suite.len()
        );
        return Ok(());
    }
    println!("{:<22} FAIL", "smoke");
    Err(Fail::new(format!(
        "no scenario marked `// tier: smoke` reaches {}; mark one that does, or give one a `// covers:` line naming the feat",
        missing.join(", ")
    )))
}

/// What each scenario that walks only the slices the diff reaches walks,
/// by its name, as `CELLA_E2E_WALK` hands it; one absent walks whole.
type Walks = BTreeMap<String, String>;

/// The variable that hands a walking scenario the slices it walks
/// (`_e2e/walk.ts`); unset, it walks every one.
const WALK: &str = "CELLA_E2E_WALK";

/// Hands the scenario `command` runs its walk; given none, it walks whole,
/// the variable removed, so a walk the caller's shell exported never leaks
/// into a scenario the run walks whole.
fn walking(command: &mut Command, walk: Option<&str>) {
    match walk {
        Some(walk) => command.env(WALK, walk),
        None => command.env_remove(WALK),
    };
}

fn drop_templates(dev: &Dev, steps: &Steps) -> Result {
    let mut drops: Vec<_> = [TEMPLATE, FOLD_TEMPLATE]
        .iter()
        .map(|name| {
            let mut drop = dev.on("postgres", "dropdb");
            drop.args(["--if-exists", "--force", name]);
            drop
        })
        .collect();
    steps.run("db e2e templates drop", &mut drops, quiet)
}

/// The most workers that run the scenarios at once, unless `--jobs` or
/// `CELLA_E2E_JOBS` says: three, whose peak measured on the box, 5.9 GB,
/// holds inside half the box's builds slice, `MemoryHigh` 21G, since two
/// gates runs may share it (index.md, "Gates"). A landing gate takes all
/// three; another run fewer where the box's cores are busy (`jobs_for`).
const JOBS: usize = 3;

/// The workers a run takes, unless `--jobs` or `CELLA_E2E_JOBS` says,
/// printed with the choice: a landing gate's (`gate`) three, whatever the
/// load, since on one worker its e2e is the sum of its scenarios and the
/// box's load left every gate one; any other run's by the one-minute load
/// average at its start over the cores it may use; the memory bound alone
/// where the load is unreadable.
fn idle_jobs(gate: bool) -> usize {
    let cores = std::thread::available_parallelism().map_or(1, |n| n.get());
    let load = std::fs::read_to_string("/proc/loadavg")
        .ok()
        .and_then(|l| l.split_whitespace().next()?.parse::<f64>().ok());
    match load {
        Some(load) => {
            let jobs = jobs_for(gate, load, cores);
            let whose = if gate { "a landing gate's " } else { "" };
            println!(
                "{:<22} load {load:.1} on {cores} cores: {whose}{jobs} workers",
                "e2e workers"
            );
            jobs
        }
        None => {
            println!("{:<22} load unreadable: {JOBS} workers", "e2e workers");
            JOBS
        }
    }
}

/// A landing gate's `JOBS`, whatever the load; any other run's one worker
/// for each two of the `cores` a load average of `load` leaves idle, at
/// most `JOBS` and never fewer than one, so the whole suite and a qualify
/// on a busy box do not starve the gates running beside them.
fn jobs_for(gate: bool, load: f64, cores: usize) -> usize {
    if gate {
        return JOBS;
    }
    let idle = (cores as f64 - load).max(0.0);
    ((idle / 2.0) as usize).clamp(1, JOBS)
}

/// The variable that makes this binary a worker's child: the worker it
/// runs the scenario it is handed for.
const WORKER: &str = "CELLA_E2E_WORKER";

/// The variable that makes a browser scenario drive its browsers one after
/// another (`_e2e/browser.ts`).
const APART: &str = "CELLA_BROWSERS_APART";

/// How far apart the workers' analytics ports are, past every scenario's
/// offset.
const SPREAD: u16 = 100;

/// One scenario, by its name and file, on a worker's database cloned from
/// the run's seeded template, then its log folded into the worker's fold
/// database and compared, unless its file says why not. Given a walk, it
/// walks only the slices that names (`CELLA_E2E_WALK`); given a trace
/// directory, what it reaches is traced there ([`overlap`]).
fn scenario(
    repo: &Repo,
    steps: &Steps,
    dev: &Dev,
    worker: &Worker,
    (name, file): (&str, &PathBuf),
    walk: Option<&str>,
    trace: Option<&Path>,
) -> Result {
    let cloning = Instant::now();
    {
        let _turn = dev.migrating()?;
        steps.run(
            &format!("clone {}", worker.db),
            &mut dev.copy(TEMPLATE, &worker.db, false),
            quiet,
        )?;
    }
    println!("clone e2e/{name}: {:.1}s", cloning.elapsed().as_secs_f64());
    // The seed's last entry, past which the scenario's own begin.
    let seeded = trace.map(|_| overlap::last(dev, &worker.db)).transpose()?;
    // A browser scenario drives its browsers at once, unless its file says
    // why they would meet, in a line `// browsers: one at a time: <why>`.
    let mut test = node_test(dev, steps, &worker.db, &[file]);
    if let Some(why) = marked(file, "browsers")?
        .as_deref()
        .and_then(|m| m.strip_prefix("one at a time: "))
    {
        println!("{:<22} {why}", format!("apart e2e/{name}"));
        test.env(APART, "1");
    }
    // Its screenshots go where `SHOTS` names; unset, under the checkout's
    // `.data/shots`, a directory of its own, never a fixed path under /tmp,
    // which a gates run shares with every other run of the forge's server.
    if std::env::var_os("SHOTS").is_none_or(|s| s.is_empty()) {
        test.env("SHOTS", repo.root.join(".data/shots").join(name));
    }
    walking(&mut test, walk);
    if let Some(dir) = trace {
        overlap::trace(repo, &mut test, dir, name);
    }
    let began = Instant::now();
    steps.run(&format!("e2e {name}"), &mut [test], tap)?;
    if let (Some(dir), Some(seeded)) = (trace, seeded) {
        let took = began.elapsed();
        observed::stats(dev, &worker.db, dir, name)?;
        overlap::logged(dev, &worker.db, seeded, dir, name, took)?;
    }
    // What the scenario wrote, folded from its log into a fresh database,
    // matches it row for row, every slice folded, so a write whose entry
    // carries less than it changed fails the day it is written
    // (architecture/commands.md, "Folds"); unless the scenario stages, around the
    // notary, state its logged writes then build on, which no log can
    // rebuild, and says so in an `// unfolded: <how>: <why>` line. Such a
    // scenario's log is still read for what needs no fold, every settled
    // write naming its circle where it must (`replayed.ts` given no fold),
    // and its fold is still tried: it passes only failing as its line
    // says ([`unfolding`]).
    let unfolded = marked(file, "unfolded")?;
    if let Some(why) = &unfolded {
        println!("{:<22} {why}", format!("unfolded e2e/{name}"));
        let mut logged = dev.on(&worker.db, "node");
        logged
            .arg(file.with_file_name("replayed.ts"))
            .arg(&worker.db);
        steps.run(&format!("log e2e/{name}"), &mut [logged], last_line)?;
    }
    let folded = fold::fold_test(
        repo,
        steps,
        FOLD_TEMPLATE,
        &fold::Fold {
            source: &worker.db,
            into: &worker.fold,
            to: None,
            from: None,
            every: fold::EVERY,
            compare: true,
        },
    )
    .and_then(|folded| {
        // A log that failed to fold is replayed no further; one that matched is.
        if !matches!(folded, fold::Folded::Matches) {
            return Ok(folded);
        }
        // Replay equality (architecture/getting-there.md, "Replay equality"): expense's,
        // bill's, membership's, task's, invoice's, timesheet's, payslip's, contact's, document's, project's, employment's, motion's, account's, returns', transaction's, file's, import's and report's state, each evolved from the
        // same log by its model, matches the fold row for row, in every
        // scenario folded.
        let mut replayed = dev.on(&worker.db, "node");
        replayed
            .arg(file.with_file_name("replayed.ts"))
            .args([&worker.db, &worker.fold]);
        steps
            .run(&format!("replay e2e/{name}"), &mut [replayed], last_line)
            .map(|()| folded)
    });
    let mut drop = dev.on("postgres", "dropdb");
    drop.args(["--if-exists", "--force", &worker.fold]);
    steps.run(&format!("unfold e2e/{name}"), &mut [drop], quiet)?;
    unfolding(name, unfolded.as_deref(), folded)
}

/// The ways a log that cannot rebuild its state fails to fold, as an
/// `// unfolded:` line names the one it foresees, `// unfolded: <how>:
/// <why>`, as [`fold::Folded`] tells them apart.
const FORESEEN: [&str; 3] = [
    "a write stops it",
    "its log does not verify",
    "its rows differ",
];

/// A scenario's fold judged by its `// unfolded:` line, if it has one.
/// Only the failure the line names is what it foresees: a failed clone, a
/// broken migration, another way of failing to fold than the one named or
/// a replay that differs fails it as any other, and a fold that matches
/// and replays row for row fails it too, since its line no longer holds.
fn unfolding(name: &str, unfolded: Option<&str>, folded: Result<fold::Folded>) -> Result {
    let Some(line) = unfolded else {
        return folded?.held();
    };
    let Some((how, why)) = FORESEEN
        .iter()
        .find_map(|how| Some((*how, line.strip_prefix(how)?.strip_prefix(": ")?)))
    else {
        return Err(Fail::new(format!(
            "e2e/{name}'s `// unfolded:` line names how its fold fails before why, one of: {}; it reads: {line}",
            FORESEEN.join(", ")
        )));
    };
    let (seen, fail) = match folded? {
        fold::Folded::Matches => {
            return Err(Fail::new(format!(
                "e2e/{name} folds and replays row for row, so its `// unfolded:` line no longer holds: {why}; remove the line"
            )));
        }
        fold::Folded::Stops(fail) => (FORESEEN[0], fail),
        fold::Folded::Unverified(fail) => (FORESEEN[1], fail),
        fold::Folded::Differs(fail) => (FORESEEN[2], fail),
    };
    if seen != how {
        return Err(Fail::new(format!(
            "e2e/{name}'s `// unfolded:` line says {how}, where {seen}: {}",
            fail.msg.unwrap_or_else(|| "see above".into())
        )));
    }
    println!(
        "{:<22} {how}, as its line says",
        format!("unfolded e2e/{name}")
    );
    Ok(())
}

/// The scenarios across `jobs` workers: the longest first, by the times the
/// last run kept, each worker taking the next as it ends one and printing
/// its output whole; a failure is named with its worker and each browser it
/// failed in, the others run to their end, and the run fails naming each
/// that failed, which its `Fail` carries. A scenario whose
/// file has a line `// alone: <why>` disturbs what every worker shares, the
/// cluster or the build, so it runs after the others, by itself. A walking
/// scenario walks what `walks` names it, and keeps no time, since the
/// times are a whole walk's. Given `flakes`, a qualify's, each that failed
/// in a browser then runs once more, at one worker and in those browsers
/// alone ([`again`]): one that passes is kept in `flakes` and fails no run.
/// Each scenario's first run is timed on `clock`, passed or failed.
#[allow(clippy::too_many_arguments)]
fn workers(
    repo: &Repo,
    steps: &Steps,
    chosen: &[&(String, PathBuf)],
    walks: &Walks,
    jobs: usize,
    trace: Option<&Path>,
    flakes: Option<&Flakes>,
    clock: &Clock,
) -> Result {
    let mut times = Times::read();
    let mut order: Vec<&(String, PathBuf)> = chosen.to_vec();
    // A scenario no run has timed goes first, the largest file first.
    let size = |f: &Path| fs::metadata(f).map(|m| m.len()).unwrap_or(0);
    order.sort_by(|(a, fa), (b, fb)| match (times.of(a), times.of(b)) {
        (Some(x), Some(y)) => y.total_cmp(&x),
        (None, Some(_)) => std::cmp::Ordering::Less,
        (Some(_), None) => std::cmp::Ordering::Greater,
        (None, None) => size(fb).cmp(&size(fa)),
    });
    let mut shared = Vec::new();
    let mut alone = Vec::new();
    for (name, file) in order {
        match marked(file, "alone")? {
            Some(why) => alone.push((name, why)),
            None => shared.push(name),
        }
    }
    let me = std::env::current_exe().map_err(|e| Fail::new(format!("cella: {e}")))?;
    println!(
        "{:<22} {} scenarios on {jobs} workers, then {} alone",
        "e2e",
        shared.len(),
        alone.len()
    );
    let start = Instant::now();
    let pool = Pool {
        me: &me,
        repo,
        steps,
        trace,
        walks,
        clock,
        ended: Mutex::new(Vec::new()),
        failed: Mutex::new(Vec::new()),
    };
    pool.run(shared, jobs);
    for (name, why) in alone {
        println!("{:<22} {why}", format!("alone e2e/{name}"));
        pool.run(vec![name], 1);
    }
    for (name, secs) in std::mem::take(&mut *lock(&pool.ended)) {
        if !walks.contains_key(&name) {
            times.set(name, secs);
        }
    }
    times.write();
    let first = std::mem::take(&mut *lock(&pool.failed));
    let first = match flakes {
        Some(flakes) => {
            let (failed, flaky) = again(first, |name, browsers| {
                println!(
                    "{:<22} once more, at one worker, in {} alone",
                    format!("again e2e/{name}"),
                    browsers.join(", ")
                );
                pool.one(1, name, Some(browsers))
            });
            for (name, browsers) in &flaky {
                println!(
                    "{:<22} passed once more in {}: a flake",
                    format!("flaky e2e/{name}"),
                    browsers.join(", ")
                );
            }
            flakes
                .borrow_mut()
                .extend(flaky.iter().map(|(n, b)| named(n, b)));
            failed
        }
        None => first,
    };
    println!(
        "{:<22} {:.1} min on {jobs} workers",
        "e2e",
        start.elapsed().as_secs_f64() / 60.0
    );
    if first.is_empty() {
        return Ok(());
    }
    let mut failed: Vec<String> = first.iter().map(|(n, b)| named(n, b)).collect();
    failed.sort();
    let msg = format!("e2e failed: {}", failed.join("; "));
    Err(Fail {
        failed,
        ..Fail::new(msg)
    })
}

/// The workers of a run, each a child of this binary running one scenario
/// at a time, and what their scenarios came to.
struct Pool<'a> {
    me: &'a Path,
    repo: &'a Repo,
    steps: &'a Steps,
    /// Where each child traces what its scenario reaches, given `--overlap`.
    trace: Option<&'a Path>,
    /// What each walking scenario walks, by its name.
    walks: &'a Walks,
    /// Where each scenario's first run is timed, passed or failed.
    clock: &'a Clock,
    /// Each scenario that passed, and the seconds it took.
    ended: Mutex<Vec<(String, f64)>>,
    /// Each scenario that failed, with the browsers it failed in.
    failed: Mutex<Vec<Failed>>,
}

/// A failed scenario by its name, and the browsers its output says it
/// failed in, none where it names none.
type Failed = (String, Vec<&'static str>);

/// What a qualify's failures come to once each that failed in a browser
/// has run once more by `rerun`, in those browsers alone, which answers the
/// browsers it failed in again, or none where it passed: those that failed
/// again, and the flakes, each that then passed. A failure whose output
/// names no browser is no browser's, and is not run again; nor is any run
/// a third time.
fn again(
    first: Vec<Failed>,
    mut rerun: impl FnMut(&str, &[&'static str]) -> Option<Vec<&'static str>>,
) -> (Vec<Failed>, Vec<Failed>) {
    let mut failed = Vec::new();
    let mut flaky = Vec::new();
    for (name, browsers) in first {
        if browsers.is_empty() {
            failed.push((name, browsers));
            continue;
        }
        match rerun(&name, &browsers) {
            None => flaky.push((name, browsers)),
            Some(still) => failed.push((name, still)),
        }
    }
    (failed, flaky)
}

impl Pool<'_> {
    /// Runs the scenarios on `jobs` workers, in their order, until each ended.
    fn run(&self, names: Vec<&String>, jobs: usize) {
        let queue = Mutex::new(names.into_iter());
        thread::scope(|s| {
            for w in 1..=jobs {
                let queue = &queue;
                s.spawn(move || {
                    loop {
                        // The queue is held only to take the next, never
                        // while it runs.
                        let next = lock(queue).next();
                        let Some(name) = next else {
                            break;
                        };
                        if let Some(browsers) = self.one(w, name, None) {
                            lock(&self.failed).push((name.to_owned(), browsers));
                        }
                    }
                });
            }
        });
    }

    /// Runs one scenario on worker `w`, in `only`'s browsers where it names
    /// them, as a rerun does, whose time is kept for no later run's order:
    /// none where it passed, else the browsers it failed in, `only`'s where
    /// its output names none.
    fn one(
        &self,
        w: usize,
        name: &str,
        only: Option<&[&'static str]>,
    ) -> Option<Vec<&'static str>> {
        let mut child = Command::new(self.me);
        // A scenario's analytics shells take the worker's port plus their
        // offset, so the same offset on two workers never meets on one.
        let analytics = db::analytics_port() + SPREAD * (w as u16 - 1);
        child
            .current_dir(&self.repo.root)
            .env(WORKER, w.to_string())
            .env("CELLA_ANALYTICS_PORT", analytics.to_string());
        if self.steps.verbose {
            child.arg("--verbose");
        }
        if let Some(dir) = self.trace {
            child.env(overlap::DIR, dir);
        }
        walking(&mut child, self.walks.get(name).map(String::as_str));
        if let Some(browsers) = only {
            child.env("BROWSERS", browsers.join(","));
        }
        child.args(["test", "e2e", name]);
        let begun = Instant::now();
        let (passed, out) = output(child);
        let secs = begun.elapsed().as_secs_f64();
        if only.is_none() {
            self.clock.scenario(name, secs);
        }
        let mut stdout = io::stdout().lock();
        let _ = stdout.write_all(&out);
        let failed = if passed {
            if only.is_none() {
                lock(&self.ended).push((name.to_owned(), secs));
            }
            None
        } else {
            let mut browsers = failed_in(&String::from_utf8_lossy(&out));
            if browsers.is_empty() {
                browsers = only.map(<[_]>::to_vec).unwrap_or_default();
            }
            let _ = writeln!(
                stdout,
                "{:<22} FAIL on worker {w}: {}",
                format!("e2e/{name}"),
                named(name, &browsers)
            );
            Some(browsers)
        };
        let _ = stdout.flush();
        failed
    }
}

/// The browsers the scenarios drive, in the order a failure names them.
const BROWSERS: [&str; 3] = ["chromium", "firefox", "webkit"];

/// The browsers a failed scenario's output says it failed in: a failed
/// test named for its browser, as `eachBrowser` names each browser's tests,
/// by TAP's `not ok` or the spec reporter's `✖`, or a failure's message its
/// browser begins, as `inBrowsers` says what failed in each, on a line of
/// its own or after the `error:` or `Error:` its reporter writes first.
fn failed_in(out: &str) -> Vec<&'static str> {
    let mut found = [false; BROWSERS.len()];
    for line in out.lines().map(str::trim_start) {
        let said = message(line);
        let test = line
            .strip_prefix("not ok ")
            .and_then(|l| l.split_once(" - "))
            .map(|(_, t)| t)
            .or_else(|| line.strip_prefix("✖ "));
        for (seen, browser) in found.iter_mut().zip(BROWSERS) {
            let named = test.is_some_and(|t| {
                t.strip_prefix(browser)
                    .is_some_and(|r| r.is_empty() || r.starts_with(' '))
            });
            if named || said.starts_with(&format!("{browser}: ")) {
                *seen = true;
            }
        }
    }
    BROWSERS
        .into_iter()
        .zip(found)
        .filter_map(|(b, f)| f.then_some(b))
        .collect()
}

/// A failure's message where its line begins one: TAP's `error:`, its value
/// quoted where it fits on one line, `error: 'firefox: timed out'`, or the
/// spec reporter's `Error:`, `Error [AggregateError]:` naming its kind; any
/// other line whole, as a message's later lines stand alone.
fn message(line: &str) -> &str {
    if let Some(value) = line.strip_prefix("error: ") {
        return value.strip_prefix(['\'', '"']).unwrap_or(value);
    }
    let kind = line.strip_prefix("Error").and_then(|rest| {
        rest.strip_prefix(": ")
            .or_else(|| rest.strip_prefix(" [")?.split_once("]: ").map(|(_, m)| m))
    });
    kind.unwrap_or(line)
}

/// A failed scenario by its name, and the browsers it failed in where its
/// output says them.
fn named(name: &str, browsers: &[&str]) -> String {
    if browsers.is_empty() {
        name.to_owned()
    } else {
        format!("{name} ({})", browsers.join(", "))
    }
}

/// A lock's value, though a worker that held it panicked.
fn lock<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(std::sync::PoisonError::into_inner)
}

/// Whether a worker's child passed, and all it said, its standard output
/// and error in the order it said them.
fn output(mut child: Command) -> (bool, Vec<u8>) {
    let mut out = Vec::new();
    let spawned = io::pipe().and_then(|(mut reader, writer)| {
        child.stdout(writer.try_clone()?).stderr(writer);
        let mut running = child.spawn()?;
        // The pipe ends only once no writer is left, so this side's goes first.
        drop(child);
        reader.read_to_end(&mut out)?;
        running.wait()
    });
    match spawned {
        Ok(status) => (status.success(), out),
        Err(e) => {
            out.extend_from_slice(format!("cella: {e}\n").as_bytes());
            (false, out)
        }
    }
}

/// How long each scenario took when it last passed, in seconds, kept
/// between runs under the user's cache, since a gates run's checkout is
/// removed after it: a line `<name> <secs>` each.
struct Times(BTreeMap<String, f64>);

impl Times {
    fn path() -> Option<PathBuf> {
        let cache = std::env::var_os("XDG_CACHE_HOME")
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
            .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".cache")))?;
        Some(cache.join("cella/e2e-times"))
    }

    fn read() -> Self {
        let text = Self::path()
            .and_then(|p| fs::read_to_string(p).ok())
            .unwrap_or_default();
        Self(
            text.lines()
                .filter_map(|l| {
                    let (name, secs) = l.split_once(' ')?;
                    Some((name.to_owned(), secs.trim().parse().ok()?))
                })
                .collect(),
        )
    }

    fn of(&self, name: &str) -> Option<f64> {
        self.0.get(name).copied()
    }

    fn set(&mut self, name: String, secs: f64) {
        self.0.insert(name, secs);
    }

    /// Writes the times beside their file and moves them over it, so runs
    /// at once never read half of one; a run that cannot keeps none.
    fn write(&self) {
        let Some(path) = Self::path() else {
            return;
        };
        let text: String = self
            .0
            .iter()
            .map(|(name, secs)| format!("{name} {secs:.1}\n"))
            .collect();
        let next = path.with_extension(format!("{}", std::process::id()));
        let _ = path
            .parent()
            .map_or(Ok(()), fs::create_dir_all)
            .and_then(|()| fs::write(&next, text))
            .and_then(|()| fs::rename(&next, &path));
    }
}

/// What a scenario's file says of itself in a line `// <mark>: <why>`, such
/// as why its log does not fold, `unfolded`, why it runs by itself,
/// `alone`, or why its browsers run one at a time, `browsers`.
fn marked(file: &Path, mark: &str) -> Result<Option<String>> {
    let text =
        fs::read_to_string(file).map_err(|e| Fail::new(format!("{}: {e}", file.display())))?;
    let prefix = format!("// {mark}: ");
    Ok(text
        .lines()
        .find_map(|l| l.strip_prefix(prefix.as_str()))
        .map(str::to_owned))
}

fn node_test(dev: &Dev, steps: &Steps, db: &str, files: &[&PathBuf]) -> std::process::Command {
    let mut test = dev.on(db, "node");
    // A scenario that rehearses an operation runs this binary, as a host would.
    if let Ok(me) = std::env::current_exe() {
        test.env("CELLA_BIN", me);
    }
    test.arg("--test");
    if !steps.verbose {
        test.arg("--test-reporter=tap");
    }
    test.args(files);
    test
}

/// Every `.test.ts` file under `apps/`, placed: a slice test in a feat's or
/// graft's `_tests/`, an e2e scenario in an app root's `_e2e/`. A test file
/// anywhere else fails, so no test runs unclassified.
fn tests(repo: &Repo) -> Result<Vec<(Kind, PathBuf)>> {
    let mut files = Vec::new();
    find(&repo.root.join("apps"), &mut files);
    let mut out = Vec::new();
    let mut stray = Vec::new();
    for file in files {
        let rel = file.strip_prefix(&repo.root).unwrap_or(&file).to_path_buf();
        match classify(&rel) {
            Some(kind) => out.push((kind, file)),
            None => stray.push(rel.display().to_string()),
        }
    }
    if !stray.is_empty() {
        return Err(Fail::new(format!(
            "test files outside a slice's _tests/ or an app's _e2e/: {}",
            stray.join(", ")
        )));
    }
    Ok(out)
}

/// A file under `<app>/feats/<feat>/…/_tests/` or `<app>/grafts/<graft>/…/_tests/`
/// tests that slice, the innermost one for a nested feat; one under
/// `<app>/core/libs/<lib>/ts/_tests/` tests that library of the app's core
/// on the core alone, as `circle`'s do, and one under
/// `<app>/core/shells/<shell>/_tests/` that shell, as `mcp`'s do, but the
/// web shell's, whose tests are its scenarios; one under
/// `<app>/core/shells/web/_e2e/` is an e2e scenario.
fn classify(rel: &Path) -> Option<Kind> {
    let parts: Vec<&str> = rel
        .components()
        .filter_map(|c| match c {
            Component::Normal(s) => s.to_str(),
            _ => None,
        })
        .collect();
    let dir = parts.get(parts.len().checked_sub(2)?)?;
    let slice = parts
        .windows(2)
        .filter(|w| w[0] == "feats" || w[0] == "grafts")
        .map(|w| w[1])
        .next_back();
    match (*dir, slice) {
        ("_tests", Some(s)) => Some(Kind::Slice(s.to_owned())),
        ("_tests", None)
            if parts.len() == 8 && parts[2..4] == ["core", "libs"] && parts[5] == "ts" =>
        {
            Some(Kind::Slice(parts[4].to_owned()))
        }
        ("_tests", None)
            if parts.len() == 7 && parts[2..4] == ["core", "shells"] && parts[4] != "web" =>
        {
            Some(Kind::Slice(parts[4].to_owned()))
        }
        ("_e2e", None) if parts.len() == 7 && parts[2..5] == ["core", "shells", "web"] => {
            Some(Kind::E2e)
        }
        _ => None,
    }
}

/// Every slice that publishes an analytical contract, by name: a feat's,
/// a graft's or a core feat's but the analytics port's, in its pg driver,
/// `server/drivers/pg/analytics.sql`.
fn contracts(repo: &Repo) -> Vec<String> {
    let mut files = Vec::new();
    walk(&repo.root.join("apps"), &mut files, &|p| {
        p.ends_with("server/drivers/pg/analytics.sql")
    });
    let mut out: Vec<String> = files
        .iter()
        .filter_map(|f| contract(f.strip_prefix(&repo.root).unwrap_or(f)))
        .collect();
    out.sort();
    out
}

/// Every graft of the org app that holds SQL, by name.
fn grafts(repo: &Repo) -> Vec<String> {
    let mut out: Vec<String> = fs::read_dir(repo.root.join("apps/org/grafts"))
        .into_iter()
        .flatten()
        .filter_map(|e| e.ok())
        .filter(|e| e.path().join("sql").is_dir())
        .filter_map(|e| e.file_name().into_string().ok())
        .collect();
    out.sort();
    out
}

/// The slice whose contract a file is, by where it sits.
fn contract(rel: &Path) -> Option<String> {
    let parts: Vec<&str> = rel
        .components()
        .filter_map(|c| match c {
            Component::Normal(s) => s.to_str(),
            _ => None,
        })
        .collect();
    match parts.as_slice() {
        [
            "apps",
            _,
            "core",
            "feats",
            "analytics",
            "server",
            "drivers",
            "pg",
            "analytics.sql",
        ] => None,
        [
            ..,
            "feats" | "grafts",
            slice,
            "server",
            "drivers",
            "pg",
            "analytics.sql",
        ] => Some((*slice).to_owned()),
        _ => None,
    }
}

fn find(dir: &Path, out: &mut Vec<PathBuf>) {
    walk(dir, out, &|p| p.to_string_lossy().ends_with(".test.ts"));
}

fn walk(dir: &Path, out: &mut Vec<PathBuf>, keep: &dyn Fn(&Path) -> bool) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if entry.file_name() == "node_modules" {
            continue;
        }
        if path.is_dir() {
            walk(&path, out, keep);
        } else if keep(&path) {
            out.push(path);
        }
    }
}

fn stem(path: &Path) -> String {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_default();
    name.trim_end_matches(".test.ts").to_owned()
}

/// The tests cargo ran, summed over its test binaries.
fn passed(out: &str) -> Option<String> {
    let counts: Vec<u64> = out
        .lines()
        .filter_map(|l| l.strip_prefix("test result: ok. "))
        .filter_map(|l| l.split_whitespace().next()?.parse().ok())
        .collect();
    if counts.is_empty() {
        return None;
    }
    Some(format!("{} passed", counts.iter().sum::<u64>()))
}

pub fn tap(out: &str) -> Option<String> {
    out.lines()
        .find_map(|l| l.strip_prefix("# pass "))
        .map(|n| format!("{n} passed"))
}

#[cfg(test)]
mod tests {
    use super::{
        JOBS, Kind, WALK, again, classify, contract, failed_in, jobs_for, judge, named, unfolding,
        walking,
    };
    use crate::fold::Folded;
    use crate::reach::Walked;
    use crate::run::Fail;
    use std::path::Path;
    use std::process::Command;

    /// What a scenario `walking` hands `walk` is handed, where the caller's
    /// shell exported a walk of its own: the variable's value, or `unset`.
    fn handed(walk: Option<&str>) -> String {
        let mut scenario = Command::new("sh");
        scenario
            .args(["-c", "printf %s \"${CELLA_E2E_WALK-unset}\""])
            .env(
                WALK,
                r#"{"slices":["leaked"],"collections":[],"settings":[]}"#,
            );
        walking(&mut scenario, walk);
        let out = scenario.output().expect("sh runs");
        assert!(out.status.success());
        String::from_utf8(out.stdout).expect("utf-8")
    }

    #[test]
    fn an_unfolded_scenario_passes_only_failing_as_its_line_says() {
        let fail = |msg: &str| Fail::new(msg);
        let ways = || {
            [
                (
                    "a write stops it",
                    Folded::Stops(fail("the fold stopped in the write after entry 7")),
                ),
                (
                    "its log does not verify",
                    Folded::Unverified(fail("the log does not verify")),
                ),
                (
                    "its rows differ",
                    Folded::Differs(fail("compare: rows differ")),
                ),
            ]
        };
        for (how, _) in ways() {
            let line = format!("{how}: it stages state around the notary");
            for (seen, folded) in ways() {
                let judged = unfolding("staged", Some(&line), Ok(folded));
                assert_eq!(judged.is_ok(), seen == how, "{how}, where {seen}");
            }
            let matched = unfolding("staged", Some(&line), Ok(Folded::Matches)).unwrap_err();
            assert!(matched.msg.unwrap().contains("no longer holds"));
            for broken in ["a failed clone", "a broken migration", "the replay differs"] {
                let failed = unfolding("staged", Some(&line), Err(fail(broken))).unwrap_err();
                assert_eq!(failed.msg.as_deref(), Some(broken), "{broken} stays fatal");
            }
        }
        let unnamed = unfolding(
            "staged",
            Some("it stages state around the notary"),
            Ok(Folded::Matches),
        );
        assert!(
            unnamed
                .unwrap_err()
                .msg
                .unwrap()
                .contains("names how its fold fails")
        );
        assert!(unfolding("folded", None, Ok(Folded::Matches)).is_ok());
        for (_, folded) in ways() {
            assert!(unfolding("folded", None, Ok(folded)).is_err());
        }
        assert!(unfolding("folded", None, Err(fail("a failed clone"))).is_err());
    }

    #[test]
    fn a_scenario_failing_once_then_passing_alone_is_a_flake_and_twice_a_failure() {
        let first = vec![
            ("demo".to_owned(), vec!["webkit"]),
            ("disabled".to_owned(), vec!["chromium", "firefox"]),
            ("fold".to_owned(), vec![]),
        ];
        let mut ran = Vec::new();
        let (failed, flaky) = again(first, |name, browsers| {
            ran.push((name.to_owned(), browsers.to_vec()));
            // `disabled` fails again in Firefox alone; `demo` passes.
            (name == "disabled").then(|| vec!["firefox"])
        });
        // Each runs once more in the browsers it failed in alone, and a
        // failure no browser's runs no more.
        assert_eq!(
            ran,
            [
                ("demo".to_owned(), vec!["webkit"]),
                ("disabled".to_owned(), vec!["chromium", "firefox"]),
            ]
        );
        assert_eq!(flaky, [("demo".to_owned(), vec!["webkit"])]);
        assert_eq!(
            failed,
            [
                ("disabled".to_owned(), vec!["firefox"]),
                ("fold".to_owned(), vec![]),
            ]
        );
        // Every failure passing once more leaves none.
        let (failed, flaky) = again(vec![("demo".to_owned(), vec!["webkit"])], |_, _| None);
        assert!(failed.is_empty());
        assert_eq!(flaky.len(), 1);
    }

    #[test]
    fn a_failed_scenario_is_named_with_the_browsers_it_failed_in() {
        // TAP of `eachBrowser`'s nested tests, WebKit's failing.
        let tap = "# Subtest: in each browser\n    # Subtest: chromium\n    ok 1 - chromium\n    # Subtest: webkit\n        not ok 1 - signs in\n    not ok 2 - webkit\nnot ok 1 - in each browser\n";
        assert_eq!(failed_in(tap), ["webkit"]);
        // `inBrowsers`'s failure in two browsers at once, each browser's
        // line in TAP's block, as Node writes a message of many lines.
        let yaml = "not ok 3 - drafts a page\n  ---\n  error: |-\n    firefox: timed out\n    chromium: expected 2\n";
        assert_eq!(failed_in(yaml), ["chromium", "firefox"]);
        // Its failure in one browser, at once or one at a time: Node quotes
        // a one-line message on TAP's `error:` line, in double quotes where
        // it holds a single one, as `in-browsers.test.mjs` holds it does.
        let one = "not ok 1 - sees each other\n  ---\n  duration_ms: 31.2\n  error: 'firefox: timed out'\n  code: 'ERR_TEST_FAILURE'\n  ...\n";
        assert_eq!(failed_in(one), ["firefox"]);
        assert_eq!(
            failed_in("  error: \"webkit: can't see 'Ada'\"\n"),
            ["webkit"]
        );
        // The spec reporter's, under `--verbose`: a browser's test, and
        // `inBrowsers`'s message after the `Error:` naming its kind.
        assert_eq!(failed_in("  ✖ firefox (812ms)\n"), ["firefox"]);
        let spec = "✖ drafts a page (9ms)\n  Error: webkit: timed out\n";
        assert_eq!(failed_in(spec), ["webkit"]);
        let both = "  Error [AggregateError]: chromium: timed out\n  firefox: expected 2\n";
        assert_eq!(failed_in(both), ["chromium", "firefox"]);
        // A message that names a browser but not first.
        assert!(failed_in("  error: 'expected firefox: 2'\n").is_empty());
        // A failure no browser's, and a passing browser.
        assert!(failed_in("ok 1 - chromium\nnot ok 2 - folds the year\n").is_empty());
        assert!(failed_in("not ok 1 - chromiums\n").is_empty());
        assert_eq!(
            named("perf", &["firefox", "webkit"]),
            "perf (firefox, webkit)"
        );
        assert_eq!(named("fold", &[]), "fold");
    }

    #[test]
    fn a_scenario_walked_whole_runs_with_no_walk() {
        assert_eq!(handed(None), "unset");
    }

    #[test]
    fn a_walking_scenario_walks_what_it_was_handed_and_no_more() {
        let empty = Walked::default().json();
        assert_eq!(empty, r#"{"slices":[],"collections":[],"settings":[]}"#);
        assert_eq!(handed(Some(&empty)), empty);
        let one = Walked {
            slices: ["contact".to_owned()].into(),
            collections: ["contacts".to_owned()].into(),
            settings: Default::default(),
        }
        .json();
        assert_eq!(
            one,
            r#"{"slices":["contact"],"collections":["contacts"],"settings":[]}"#
        );
        assert_eq!(handed(Some(&one)), one);
    }

    fn kind(p: &str) -> Option<String> {
        classify(Path::new(p)).map(|k| match k {
            Kind::Slice(s) => format!("slice {s}"),
            Kind::E2e => "e2e".into(),
        })
    }

    #[test]
    fn a_test_file_is_placed_by_where_it_sits() {
        assert_eq!(
            kind("apps/org/feats/transaction/_tests/journal.test.ts").as_deref(),
            Some("slice transaction")
        );
        assert_eq!(
            kind("apps/org/grafts/membership-motion/_tests/procedure.test.ts").as_deref(),
            Some("slice membership-motion")
        );
        assert_eq!(
            kind("apps/org/core/feats/circle/_tests/mandate.test.ts").as_deref(),
            Some("slice circle")
        );
        assert_eq!(
            kind("apps/org/feats/expense/_tests/conformance.test.ts").as_deref(),
            Some("slice expense")
        );
        assert_eq!(
            kind("apps/org/feats/a/feats/b/_tests/x.test.ts").as_deref(),
            Some("slice b")
        );
        assert_eq!(
            kind("apps/org/core/libs/db/ts/_tests/money.test.ts").as_deref(),
            Some("slice db")
        );
        assert_eq!(
            kind("apps/org/core/shells/web/_e2e/admission.test.ts").as_deref(),
            Some("e2e")
        );
        assert_eq!(
            kind("apps/org/core/shells/mcp/_tests/call.test.ts").as_deref(),
            Some("slice mcp")
        );
    }

    #[test]
    fn the_workers_are_what_the_idle_cores_leave_room_for() {
        assert_eq!(jobs_for(false, 2.0, 8), 3);
        assert_eq!(jobs_for(false, 4.0, 8), 2);
        assert_eq!(jobs_for(false, 6.0, 8), 1);
        assert_eq!(jobs_for(false, 45.0, 8), 1);
        assert_eq!(jobs_for(false, 0.0, 8), JOBS);
        assert_eq!(jobs_for(false, 0.0, 1), 1);
    }

    /// A landing gate takes three workers whatever the load, as the box's
    /// load over fourteen on sixteen cores left every gate in the week to
    /// 1 Jan 2027 one.
    #[test]
    fn a_landing_gate_takes_three_workers_whatever_the_load() {
        assert_eq!(JOBS, 3);
        for load in [0.0, 14.5, 28.0, 61.0] {
            assert_eq!(jobs_for(true, load, 16), JOBS);
        }
        assert_eq!(jobs_for(false, 28.0, 16), 1);
    }

    #[test]
    fn a_contract_is_its_slices_by_where_it_sits() {
        assert_eq!(
            contract(Path::new(
                "apps/org/feats/expense/server/drivers/pg/analytics.sql"
            ))
            .as_deref(),
            Some("expense")
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/feats/party/feats/membership/server/drivers/pg/analytics.sql"
            ))
            .as_deref(),
            Some("membership")
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/core/feats/person/server/drivers/pg/analytics.sql"
            ))
            .as_deref(),
            Some("person")
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/grafts/account-transaction/server/drivers/pg/analytics.sql"
            ))
            .as_deref(),
            Some("account-transaction")
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/core/feats/circle/server/drivers/pg/analytics.sql"
            ))
            .as_deref(),
            Some("circle")
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/core/feats/analytics/server/drivers/pg/analytics.sql"
            )),
            None
        );
        assert_eq!(
            contract(Path::new(
                "apps/org/feats/account/server/drivers/pg/001-account.sql"
            )),
            None
        );
    }

    #[test]
    fn a_test_file_elsewhere_is_refused() {
        assert_eq!(
            kind("apps/org/core/shells/web/_tests/admission.test.ts"),
            None
        );
        assert_eq!(kind("apps/org/feats/transaction/_e2e/x.test.ts"), None);
        assert_eq!(kind("apps/org/core/libs/db/_tests/x.test.ts"), None);
        assert_eq!(kind("apps/org/feats/transaction/server/x.test.ts"), None);
    }

    #[test]
    fn a_scenario_the_smoke_set_leaves_out_stays_out_whatever_the_record_saw_it_read() {
        use crate::observed::Verdict;
        use std::collections::BTreeSet;
        let read = || {
            Some(Verdict {
                why: "the whole suite at abc1234 saw it load or read shell.ts".into(),
                whole: true,
            })
        };
        let smoked: BTreeSet<String> = ["signin".to_owned(), "own".to_owned()].into();
        // The diff reaches every scenario: the smoke set runs, and one whose
        // own file it changes, and the record adds back none it saw read it.
        let (left, whole) = judge(
            Ok("reaches all".into()),
            Some(&smoked),
            "front",
            false,
            read,
        );
        assert!(left.is_err_and(|why| why.contains("after merge")));
        assert!(!whole);
        let (kept, _) = judge(
            Ok("reaches all".into()),
            Some(&smoked),
            "signin",
            true,
            read,
        );
        assert_eq!(kept.as_deref(), Ok("of the smoke set, as reaches all"));
        let (kept, _) = judge(Ok("its own file".into()), Some(&smoked), "own", false, read);
        assert_eq!(kept.as_deref(), Ok("its own file"));
        // Where the smoke set does not run, the record still adds a scenario
        // the static map misses, whole for a file it read.
        let (added, whole) = judge(Err("reaches none".into()), None, "front", false, read);
        assert!(added.is_ok_and(|why| why.ends_with("which the static map misses")));
        assert!(whole);
        let (left, _) = judge(Err("reaches none".into()), None, "front", false, || None);
        assert_eq!(left, Err("reaches none".to_owned()));
    }
}
