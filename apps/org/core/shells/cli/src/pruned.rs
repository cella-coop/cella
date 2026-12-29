//! The org app of core alone: every slice above core pruned from the tree
//! and from the shell's composition root (`tools/prune.mjs`), so that a
//! core package or the shell depending on one fails to build, migrate or
//! sign in (architecture/dependencies.md, "Removing a feat"); and of each feat, and each
//! graft and plugin with exactly its feats, so that one reaching a slice it
//! does not join fails the same ("II. Grafting").

use std::fs;
use std::io::{self, Write};
use std::path::Path;
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::Instant;

use crate::db::Dev;
use crate::reach::{self, Reach};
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
/// (`tools/pruned.mjs`). On the dev cluster; each joint with exactly its
/// feats is served apart (`built`).
pub fn core(repo: &Repo, steps: &Steps) -> Result {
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

/// How many slices `alone` checks at once: each a svelte-check of its own.
const AT_ONCE: usize = 4;

/// Each feat of the org app on core alone, then each joint with exactly
/// its feats: for each feat, the tree pruned to core and that one feat
/// (`tools/prune.mjs --keep`), every other feat and every graft left out;
/// for each graft and plugin, the tree pruned to core, the joint, the
/// feats it joins and the grafts and plugins among them. Each composed by
/// the registry from the `app.toml` the pruning wrote, installed and
/// type-checked by svelte-check over the shell, whose `tsconfig.json`
/// takes in every package's sources, so a feat that builds on another
/// feat or a graft fails, and a joint that builds on a feat it does not
/// join (architecture/dependencies.md, "Removing a feat"). A few at a time; each tree
/// is removed after. Given what a diff touches (`cella check --since`),
/// only the trees keeping a slice it touches, each feat and joint printed
/// with why it is checked or left out ([`reach::pruned_reached`]).
pub fn alone(repo: &Repo, touched: Option<&Reach>) -> Result {
    let all = feats(repo)?;
    let feats = reached(&all, touched, "checked");
    each(
        "pruned feats",
        &feats,
        &said(&feats, &all, "feats", "type-checks on core alone"),
        AT_ONCE,
        |slice, _| checked(repo, slice),
    )?;
    let (all, whole) = joints(repo, "type-checks")?;
    let joints = reached(&all, touched, "checked");
    let said = if joints.len() == all.len() {
        whole
    } else {
        said(
            &joints,
            &all,
            "joints",
            "type-checks with exactly its feats",
        )
    };
    each("pruned joints", &joints, &said, AT_ONCE, |slice, _| {
        checked(repo, slice)
    })
}

/// The slices of `all` whose pruned trees keep a slice of `touched`, each
/// printed with why it is checked, or served, as `done` says, or left
/// out; every one where no diff was given, as without `--since`.
fn reached(all: &[String], touched: Option<&Reach>, done: &str) -> Vec<String> {
    let Some(touched) = touched else {
        return all.to_vec();
    };
    all.iter()
        .filter(|slice| match reach::pruned_reached(slice, touched) {
            Ok(why) => {
                println!("{:<22} {why}", format!("{done} pruned/{slice}"));
                true
            }
            Err(why) => {
                println!("{:<22} {why}", format!("left out pruned/{slice}"));
                false
            }
        })
        .cloned()
        .collect()
}

/// The line that says what `each` does with the `chosen` of `all` the
/// `kind` it checks.
fn said(chosen: &[String], all: &[String], kind: &str, does: &str) -> String {
    if chosen.len() == all.len() {
        format!("each of {} {kind} {does}", all.len())
    } else if chosen.is_empty() {
        format!("the diff reaches none of the {} {kind}", all.len())
    } else {
        format!(
            "each of the {} of {} {kind} the diff reaches {does}",
            chosen.len(),
            all.len()
        )
    }
}

/// How many joints `built` builds, migrates and signs in to at once: each
/// a production build and a server of its own.
const BUILT_AT_ONCE: usize = 6;

/// Each graft and plugin of the org app with exactly its feats installed,
/// as a coop installing them runs it: the tree pruned to the joint, its
/// feats and the grafts and plugins among them, composed by the registry,
/// installed and built as `cella build` builds the whole; a fresh
/// database migrated by that tree's migrate, which finds core's SQL and
/// the kept slices' alone; then the built server served on it and signed
/// in to (`tools/pruned.mjs`), so a joint whose build, migration or
/// sign-in needs a feat it does not join fails, naming it (architecture/axioms.md,
/// "II. Grafting"). On the dev cluster, a few at a time, each its own
/// database, `cella_pruned_<n>`, and tree, both removed after. The
/// joints are those [`serving`] picks.
pub fn built(repo: &Repo, joints: &[String], said: &str) -> Result {
    if !joints.is_empty() {
        Dev::new(repo).up()?;
    }
    each(
        "pruned joints served",
        joints,
        said,
        BUILT_AT_ONCE,
        |slice, n| served(repo, slice, n),
    )
}

/// The joints `built` serves and the line saying what it does: every one
/// where no diff was given, as main's whole suite serves them; given what
/// a diff touches (`cella test --since`), only those whose trees keep a
/// slice it touches, by the reach the pruned type-checks take
/// ([`reach::pruned_reached`]), each printed with why it is served or left
/// out, so a change in one feat serves the joints keeping it and one
/// reaching no slice serves none.
pub fn serving(repo: &Repo, touched: Option<&Reach>) -> Result<(Vec<String>, String)> {
    let does = "builds, migrates and signs in";
    let (all, whole) = joints(repo, does)?;
    let joints = reached(&all, touched, "served");
    let said = if joints.len() == all.len() {
        whole
    } else {
        said(
            &joints,
            &all,
            "joints",
            &format!("{does} with exactly its feats"),
        )
    };
    Ok((joints, said))
}

/// The org app's feats, by name.
fn feats(repo: &Repo) -> Result<Vec<String>> {
    names(&repo.root.join("apps/org/feats"), |p| {
        p.join("feat.toml").is_file()
    })
}

/// The org app's joints, its grafts and then its plugins, by name, and
/// the line that says what each does with exactly its feats.
fn joints(repo: &Repo, does: &str) -> Result<(Vec<String>, String)> {
    let mut joints = tracked(&repo.root, "apps/org/grafts")?;
    let plugins = tracked(&repo.root, "apps/org/plugins")?;
    let said = format!(
        "each of {} grafts and {} plugin{} {does} with exactly its feats",
        joints.len(),
        plugins.len(),
        if plugins.len() == 1 { "" } else { "s" }
    );
    joints.extend(plugins);
    Ok((joints, said))
}

/// The names of the directories in `dir` that `is` holds, sorted; none
/// where `dir` is not there.
fn names(dir: &Path, is: impl Fn(&Path) -> bool) -> Result<Vec<String>> {
    if !dir.is_dir() {
        return Ok(Vec::new());
    }
    let mut out: Vec<String> = fs::read_dir(dir)
        .map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?
        .filter_map(|e| e.ok())
        .filter(|e| is(&e.path()))
        .filter_map(|e| e.file_name().into_string().ok())
        .collect();
    out.sort();
    Ok(out)
}

/// The folders of `dir`, under `root`, holding a file git does not
/// ignore, tracked or not yet added, sorted: a folder a removed joint left
/// holding only ignored files, its `node_modules`, is none, as git leaves
/// one behind in a checkout that held it built.
fn tracked(root: &Path, dir: &str) -> Result<Vec<String>> {
    let out = Command::new("git")
        .current_dir(root)
        .args([
            "ls-files",
            "--cached",
            "--others",
            "--exclude-standard",
            "-z",
            "--",
            dir,
        ])
        .output()
        .map_err(|e| Fail::new(format!("git: {e}")))?;
    if !out.status.success() {
        return Err(Fail::new(format!(
            "git ls-files {dir} failed: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        )));
    }
    let prefix = format!("{dir}/");
    let mut found: Vec<String> = String::from_utf8_lossy(&out.stdout)
        .split('\0')
        .filter_map(|f| f.strip_prefix(&prefix)?.split_once('/'))
        .map(|(folder, _)| folder.to_owned())
        .collect();
    found.sort();
    found.dedup();
    Ok(found)
}

/// Each slice of `slices` run through `run`, `at_once` at a time, each
/// handed its place in the list, under one timed line.
fn each(
    label: &str,
    slices: &[String],
    said: &str,
    at_once: usize,
    run: impl Fn(&str, usize) -> std::result::Result<(), String> + Sync,
) -> Result {
    let start = Instant::now();
    print!("{label:<22} ");
    let _ = io::stdout().flush();
    let mut failed = Vec::new();
    for (b, batch) in slices.chunks(at_once).enumerate() {
        let outcomes: Vec<(String, std::result::Result<(), String>)> = thread::scope(|s| {
            let runs: Vec<_> = batch
                .iter()
                .enumerate()
                .map(|(i, slice)| {
                    let run = &run;
                    s.spawn(move || (slice.clone(), run(slice, b * at_once + i)))
                })
                .collect();
            runs.into_iter()
                .map(|r| r.join().expect("a slice's check panicked"))
                .collect()
        });
        failed.extend(
            outcomes
                .into_iter()
                .filter_map(|(slice, out)| out.err().map(|e| (slice, e))),
        );
    }
    let secs = start.elapsed().as_secs_f64();
    if failed.is_empty() {
        println!("ok {secs:>5.1}s  {said}");
        return Ok(());
    }
    println!("FAIL");
    for (slice, out) in &failed {
        eprintln!("== {slice}, pruned to it and its feats:\n{out}");
    }
    Err(Fail::new(format!(
        "{} slice(s) fail pruned to themselves and their feats: {}",
        failed.len(),
        failed
            .iter()
            .map(|(f, _)| f.as_str())
            .collect::<Vec<_>>()
            .join(", ")
    )))
}

/// Runs each command in turn, stopping at the first that fails; its
/// output where one does, naming the step.
fn in_turn(cmds: &mut [(&str, Command)]) -> std::result::Result<(), String> {
    for (step, cmd) in cmds.iter_mut() {
        match cmd.output() {
            Ok(o) if o.status.success() => {}
            Ok(o) => {
                return Err(format!(
                    "{step} failed:\n{}{}",
                    String::from_utf8_lossy(&o.stdout),
                    String::from_utf8_lossy(&o.stderr)
                ));
            }
            Err(e) => return Err(format!("{step}: {e}")),
        }
    }
    Ok(())
}

/// The tree pruned to `slice` and what it needs, `.data/<dir>`, and the
/// commands that make it and compose it: the pruning, the registry over
/// the `app.toml` it wrote, the offline install and `svelte-kit sync`.
fn kept(repo: &Repo, slice: &str, dir: &str) -> (Repo, Vec<(&'static str, Command)>) {
    let tree = repo.data().join(dir);
    let pruned = Repo {
        root: tree.clone(),
        packaged: false,
    };
    let mut prune = repo.node("prune.mjs");
    prune.arg(&repo.root).arg(&tree).args(["--keep", slice]);
    let mut registry = repo.node("registry.mjs");
    registry.arg(&tree);
    let mut install = pruned.cmd("pnpm");
    install.args(["install", "--offline", "--silent", "--no-frozen-lockfile"]);
    let mut sync = pruned.shell("svelte-kit");
    sync.arg("sync");
    (
        pruned,
        vec![
            ("pruning", prune),
            ("the registry", registry),
            ("the install", install),
            ("svelte-kit sync", sync),
        ],
    )
}

/// One feat on core alone, or one joint with exactly its feats: pruned,
/// composed, installed, synced and svelte-checked; its output where it
/// fails.
fn checked(repo: &Repo, slice: &str) -> std::result::Result<(), String> {
    let (pruned, mut cmds) = kept(repo, slice, &format!("pruned-{slice}"));
    let mut check = pruned.shell("svelte-check");
    check.args([
        "--tsconfig",
        "./tsconfig.json",
        "--fail-on-warnings",
        "--output",
        "machine",
    ]);
    cmds.push(("svelte-check", check));
    let out = in_turn(&mut cmds);
    let _ = fs::remove_dir_all(&pruned.root);
    out
}

/// Held while a joint's database migrates: its migrate grants to the
/// cluster's roles, which two migrations at once collide on.
static MIGRATING: Mutex<()> = Mutex::new(());

/// One joint with exactly its feats, the `n`th: pruned, composed,
/// installed and built, its database `cella_pruned_<n>` migrated by its
/// tree's migrate, then served and signed in to; its output where it
/// fails. The database and the tree are removed after, failed or not.
fn served(repo: &Repo, slice: &str, n: usize) -> std::result::Result<(), String> {
    let dev = Dev::new(repo);
    let db = format!("{DB}_{n}");
    let (pruned, mut cmds) = kept(repo, slice, &format!("pruned-built-{slice}"));
    let mut vite = pruned.shell("vite");
    vite.arg("build");
    cmds.push(("the build", vite));
    let mut migrate: Vec<_> = Dev::new(&pruned)
        .renew(&db, None, None)
        .into_iter()
        .map(|c| ("the migration", c))
        .collect();
    let mut sign_in = dev.on(&db, "node");
    sign_in
        .arg(repo.root.join("tools/pruned.mjs"))
        .arg(&pruned.root);
    let out = in_turn(&mut cmds)
        .and_then(|()| {
            let _one = MIGRATING
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner);
            in_turn(&mut migrate)
        })
        .and_then(|()| in_turn(&mut [("the sign-in", sign_in)]));
    let mut drop = dev.on("postgres", "dropdb");
    drop.args(["--if-exists", "--force", &db]);
    let _ = drop.output();
    let _ = fs::remove_dir_all(&pruned.root);
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Without `--since`, as main's check runs, every feat and joint is
    /// checked; with it, a change in one feat checks its tree and the
    /// joints keeping it, and one in core every tree.
    #[test]
    fn main_checks_every_tree_and_a_diff_those_it_reaches() {
        let all: Vec<String> = ["contact", "motion", "contact-invoice", "membership-motion"]
            .map(String::from)
            .into();
        assert_eq!(reached(&all, None, "checked"), all);
        let feat = reach::select(&["apps/org/feats/contact/client/Contact.svelte".into()]);
        assert_eq!(
            reached(&all, Some(&feat.slices), "checked"),
            ["contact", "contact-invoice"]
        );
        let core = reach::select(&["apps/org/core/shells/web/src/app.html".into()]);
        assert_eq!(reached(&all, Some(&core.slices), "checked"), all);
        assert_eq!(
            said(&all[..2], &all, "feats", "type-checks on core alone"),
            "each of the 2 of 4 feats the diff reaches type-checks on core alone"
        );
        assert_eq!(
            said(&[], &all, "joints", "type-checks"),
            "the diff reaches none of the 4 joints"
        );
    }

    /// Without `--since`, as `cella-test-all` runs over main, every joint
    /// is served; with it, a change in one feat serves the joints keeping
    /// it, one in core every joint, and one to `cella check`'s own code
    /// or the jurisdiction data none.
    #[test]
    fn main_serves_every_joint_and_a_diff_those_it_reaches() {
        let root = std::env::temp_dir().join(format!("cella-served-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        for joint in [
            "grafts/contact-invoice",
            "grafts/membership-motion",
            "plugins/contact-task",
        ] {
            let path = root.join("apps/org").join(joint).join("package.json");
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, "{}").unwrap();
        }
        let git = Command::new("git")
            .current_dir(&root)
            .args(["init", "-q"])
            .output();
        assert!(git.unwrap().status.success(), "git init");
        let repo = Repo {
            root: root.clone(),
            packaged: false,
        };
        let serve = |files: &[&str]| {
            let files: Vec<String> = files.iter().map(|f| f.to_string()).collect();
            serving(&repo, Some(&reach::select(&files).slices)).unwrap()
        };
        let every = serving(&repo, None).unwrap();
        let feat = serve(&["apps/org/feats/contact/client/Contact.svelte"]);
        let core = serve(&["apps/org/core/shells/web/src/app.html"]);
        let none = serve(&[
            "apps/org/core/shells/cli/src/check.rs",
            "apps/org/core/notary/jurisdiction-data.json",
        ]);
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(
            every,
            (
                vec![
                    "contact-invoice".to_owned(),
                    "membership-motion".to_owned(),
                    "contact-task".to_owned()
                ],
                "each of 2 grafts and 1 plugin builds, migrates and signs in with exactly its feats"
                    .to_owned()
            )
        );
        assert_eq!(feat.0, ["contact-invoice", "contact-task"]);
        assert_eq!(
            feat.1,
            "each of the 2 of 3 joints the diff reaches builds, migrates and signs in with exactly its feats"
        );
        assert_eq!(core, every);
        assert_eq!(none.0, Vec::<String>::new());
        assert_eq!(none.1, "the diff reaches none of the 3 joints");
    }

    /// A grafts folder a removed graft left holding only its
    /// `node_modules` is no joint; one holding a tracked file, or one not
    /// yet added, is.
    #[test]
    fn a_joint_is_a_folder_holding_a_file_git_does_not_ignore() {
        let root = std::env::temp_dir().join(format!("cella-joints-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let write = |rel: &str, text: &str| {
            let path = root.join(rel);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        };
        let git = |args: &[&str]| {
            let out = Command::new("git").current_dir(&root).args(args).output();
            assert!(out.unwrap().status.success(), "git {args:?}");
        };
        write(".gitignore", "node_modules/\n");
        git(&["init", "-q"]);
        write("apps/org/grafts/meeting-motion/package.json", "{}");
        git(&["add", "."]);
        write("apps/org/grafts/document-motion/package.json", "{}");
        write(
            "apps/org/grafts/motion-proposal/node_modules/x/package.json",
            "{}",
        );
        write("apps/org/grafts/README.md", "");
        let found = tracked(&root, "apps/org/grafts");
        let none = tracked(&root, "apps/org/plugins");
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(found.unwrap(), ["document-motion", "meeting-motion"]);
        assert_eq!(none.unwrap(), Vec::<String>::new());
    }
}
