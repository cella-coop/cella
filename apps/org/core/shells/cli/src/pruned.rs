//! The org app of core alone: every slice above core pruned from the tree
//! and from the shell's composition root (`tools/prune.mjs`), so that a
//! core package or the shell depending on one fails to build, migrate or
//! sign in (architecture.md, "Removing a feat").

use std::fs;
use std::io::{self, Write};
use std::thread;
use std::time::Instant;

use crate::db::Dev;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line, quiet};

/// The database the pruned tree migrates, on the dev cluster, fresh each
/// time and dropped after.
const DB: &str = "cella_pruned";

/// Prunes the tree into `.data/pruned` and builds it as `cella build`
/// builds the whole: the install, svelte-check over the shell and the
/// production build. No database.
pub fn build(repo: &Repo, steps: &Steps) -> Result<Repo> {
    let tree = repo.data().join("pruned");
    let mut prune = repo.node("prune.mjs");
    prune.arg(&repo.root).arg(&tree);
    steps.run("pruned tree", &mut [prune], last_line)?;
    let pruned = Repo {
        root: tree,
        packaged: false,
    };
    // The lockfile still names the pruned packages, which the install drops.
    let mut install = pruned.cmd("pnpm");
    install.args(["install", "--offline", "--silent", "--no-frozen-lockfile"]);
    let mut sync = pruned.shell("svelte-kit");
    sync.arg("sync");
    let mut check = pruned.shell("svelte-check");
    check.args([
        "--tsconfig",
        "./tsconfig.json",
        "--fail-on-warnings",
        "--output",
        "machine",
    ]);
    steps.run("pruned shell", &mut [install, sync, check], last_line)?;
    let mut vite = pruned.shell("vite");
    vite.arg("build");
    steps.run("pruned build", &mut [vite], quiet)?;
    Ok(pruned)
}

/// Builds the pruned tree, migrates a fresh database with its migrate,
/// which finds core's SQL alone, then serves it and signs in
/// (`tools/pruned.mjs`); on the dev cluster.
pub fn serve(repo: &Repo, steps: &Steps) -> Result {
    let dev = Dev::new(repo);
    dev.up()?;
    repo.install(steps)?;
    let pruned = build(repo, steps)?;
    steps.run(
        "pruned db",
        &mut Dev::new(&pruned).renew(DB, None, None),
        quiet,
    )?;
    let mut sign_in = dev.on(DB, "node");
    sign_in
        .arg(repo.root.join("tools/pruned.mjs"))
        .arg(&pruned.root);
    let served = steps.run("pruned sign-in", &mut [sign_in], last_line);
    let mut drop = dev.on("postgres", "dropdb");
    drop.args(["--if-exists", "--force", DB]);
    steps.run("unprune db", &mut [drop], quiet)?;
    served
}

/// How many feats `alone` checks at once: each a svelte-check of its own.
const AT_ONCE: usize = 4;

/// Each feat of the org app on core alone: for each, the tree pruned to
/// core and that one feat (`tools/prune.mjs --keep`), every other feat and
/// every graft left out, installed and type-checked by svelte-check over
/// the shell, whose `tsconfig.json` takes in every package's sources, so a
/// feat that builds on another feat or a graft fails (architecture.md,
/// "Removing a feat"). A few at a time; each tree is removed after.
pub fn alone(repo: &Repo) -> Result {
    let start = Instant::now();
    let dir = repo.root.join("apps/org/feats");
    let mut feats: Vec<String> = fs::read_dir(&dir)
        .map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?
        .filter_map(|e| e.ok())
        .filter(|e| e.path().join("feat.toml").is_file())
        .filter_map(|e| e.file_name().into_string().ok())
        .collect();
    feats.sort();
    let label = "pruned feats";
    print!("{label:<22} ");
    let _ = io::stdout().flush();
    let mut failed = Vec::new();
    for batch in feats.chunks(AT_ONCE) {
        let outcomes: Vec<(String, std::result::Result<(), String>)> = thread::scope(|s| {
            let runs: Vec<_> = batch
                .iter()
                .map(|feat| s.spawn(move || (feat.clone(), one(repo, feat))))
                .collect();
            runs.into_iter()
                .map(|r| r.join().expect("a feat's check panicked"))
                .collect()
        });
        failed.extend(
            outcomes
                .into_iter()
                .filter_map(|(feat, out)| out.err().map(|e| (feat, e))),
        );
    }
    let secs = start.elapsed().as_secs_f64();
    if failed.is_empty() {
        println!(
            "ok {secs:>5.1}s  each of {} feats type-checks on core alone",
            feats.len()
        );
        return Ok(());
    }
    println!("FAIL");
    for (feat, out) in &failed {
        eprintln!("== {feat}, on core alone:\n{out}");
    }
    Err(Fail::new(format!(
        "{} feat(s) fail on core alone: {}",
        failed.len(),
        failed
            .iter()
            .map(|(f, _)| f.as_str())
            .collect::<Vec<_>>()
            .join(", ")
    )))
}

/// One feat on core alone: pruned, installed, synced and svelte-checked;
/// its output where it fails.
fn one(repo: &Repo, feat: &str) -> std::result::Result<(), String> {
    let tree = repo.data().join(format!("pruned-{feat}"));
    let pruned = Repo {
        root: tree.clone(),
        packaged: false,
    };
    let mut prune = repo.node("prune.mjs");
    prune.arg(&repo.root).arg(&tree).args(["--keep", feat]);
    let mut install = pruned.cmd("pnpm");
    install.args(["install", "--offline", "--silent", "--no-frozen-lockfile"]);
    let mut sync = pruned.shell("svelte-kit");
    sync.arg("sync");
    let mut check = pruned.shell("svelte-check");
    check.args([
        "--tsconfig",
        "./tsconfig.json",
        "--fail-on-warnings",
        "--output",
        "machine",
    ]);
    let mut out = Ok(());
    for cmd in [&mut prune, &mut install, &mut sync, &mut check] {
        match cmd.output() {
            Ok(o) if o.status.success() => {}
            Ok(o) => {
                out = Err(format!(
                    "{}{}",
                    String::from_utf8_lossy(&o.stdout),
                    String::from_utf8_lossy(&o.stderr)
                ));
                break;
            }
            Err(e) => {
                out = Err(e.to_string());
                break;
            }
        }
    }
    let _ = fs::remove_dir_all(&tree);
    out
}
