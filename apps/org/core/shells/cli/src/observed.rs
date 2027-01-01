//! What each e2e scenario was seen to reach in the whole e2e, kept between
//! runs, and what a landing gate reads of it beside the static map
//! ([`reach`]). A whole run, `cella test` or `cella test e2e` with no
//! `--since` and no scenario named, as `cella-test-all` runs after each
//! landing, traces each scenario (`_e2e/trace.ts`): the files of the
//! checkout its processes load as modules or read, the commands it writes,
//! the routes the shell serves it, and, from the database's own statistics
//! once it ends, each schema whose tables it changed, a plugin's or a
//! graft's write inside its own among them; what it only read is left out,
//! since the server's pages and the notary's checks read nearly every
//! schema for any scenario. Each scenario that passed is kept as
//! the files git tracks among those and the slices they come to, over what
//! an earlier run kept of it; each file or slice the static map misses is
//! said, so its reading is mended. A landing gate runs a scenario the
//! static map leaves out where the record says it loaded or read a file
//! the diff changes, a removed one among them, or reached a slice sharing
//! a feat with one the diff touches, and never runs one for the record's
//! absence ([tests](../../../../../../_corpus/doc/architecture/sql.md#tests)).
//!
//! The record is kept where every gate reads the same copy: a file named
//! by the commit it observed in the tree of [`REF`], a ref of cella's own
//! repository pushed to `origin`, and a gate reads the record of the
//! nearest observed ancestor of the commit it gates, fetched from
//! `origin` first, never a machine's own cache.

use std::collections::{BTreeMap, BTreeSet};
use std::fmt::Write as _;
use std::fs;
use std::io::Write as _;
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use crate::db::Dev;
use crate::fold::psql;
use crate::reach::{self, Reach, Scenario, Shell, Tree};
use crate::repo::Repo;
use crate::run::{Fail, Result};

/// What one scenario was seen to reach.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Seen {
    /// Each file of the checkout git tracks that it loaded or read, by its
    /// path from the repository's root.
    pub files: BTreeSet<String>,
    /// Each slice of the tree whose tables it changed, whose command it
    /// wrote, whose collection or settings page the shell served it, or
    /// whose package held a file it loaded or read.
    pub slices: BTreeSet<String>,
}

/// What the whole e2e was seen to reach, scenario by scenario, by the path
/// of each one's file from the repository's root, and the commit and time
/// it was last recorded at.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Record {
    pub at: String,
    pub when: u64,
    pub scenarios: BTreeMap<String, Seen>,
}

impl Record {
    /// The record of the nearest commit the whole e2e observed among
    /// `head`'s ancestors, `head` among them, in [`REF`] as the repository
    /// at `root` holds it.
    fn nearest(root: &Path, head: &str) -> Option<Self> {
        let at = nearest(root, head, &observed(root))?;
        Self::parse(&git(root, &["cat-file", "blob", &format!("{REF}:{at}")]).ok()?)
    }

    /// The record a gate at `head` reads, fetched from `origin` first, and
    /// whose copy it is; or why none is reachable.
    pub fn reachable(root: &Path, head: &str) -> std::result::Result<(Self, &'static str), String> {
        let from = fetch(root)?;
        Self::nearest(root, head).map(|r| (r, from)).ok_or_else(|| {
            format!(
                "{REF} on {from} holds no record of an ancestor of {}",
                short(head)
            )
        })
    }

    /// A record's text: a first line `at <commit> <unix seconds>`, then a
    /// line `<scenario> file <path>` or `<scenario> slice <name>` each.
    pub fn parse(text: &str) -> Option<Self> {
        let mut lines = text.lines();
        let (at, when) = lines.next()?.strip_prefix("at ")?.split_once(' ')?;
        let mut record = Self {
            at: at.to_owned(),
            when: when.trim().parse().ok()?,
            scenarios: BTreeMap::new(),
        };
        for line in lines {
            let mut words = line.splitn(3, ' ');
            let (Some(me), Some(kind), Some(what)) = (words.next(), words.next(), words.next())
            else {
                continue;
            };
            let seen = record.scenarios.entry(me.to_owned()).or_default();
            match kind {
                "file" => seen.files.insert(what.to_owned()),
                "slice" => seen.slices.insert(what.to_owned()),
                _ => false,
            };
        }
        Some(record)
    }

    pub fn text(&self) -> String {
        let mut out = format!("at {} {}\n", self.at, self.when);
        for (me, seen) in &self.scenarios {
            for f in &seen.files {
                let _ = writeln!(out, "{me} file {f}");
            }
            for s in &seen.slices {
                let _ = writeln!(out, "{me} slice {s}");
            }
        }
        out
    }

    /// The record with `fresh` over what it kept of each scenario, those
    /// no longer in `suite` dropped, at the commit `at`.
    pub fn merged(
        mut self,
        fresh: BTreeMap<String, Seen>,
        suite: &[String],
        at: &str,
        when: u64,
    ) -> Self {
        self.scenarios.extend(fresh);
        self.scenarios.retain(|me, _| suite.contains(me));
        self.at = at.to_owned();
        self.when = when;
        self
    }

    /// Why the record says the scenario `me` reaches the diff's `files`,
    /// where it does: a file it loaded or read, which it runs whole for,
    /// or a slice it reached sharing a feat with one a file touches, which
    /// it walks as the static map's own reach would.
    pub fn reaches(&self, files: &[String], me: &str, tree: &Tree) -> Option<Verdict> {
        let seen = self.scenarios.get(me)?;
        if let Some(f) = files.iter().find(|f| seen.files.contains(*f)) {
            return Some(Verdict {
                why: format!(
                    "the whole suite at {} saw it load or read {f}",
                    short(&self.at)
                ),
                whole: true,
            });
        }
        for file in files {
            let Reach::Slices(touched) = reach::touched(file) else {
                continue;
            };
            for t in &touched {
                let theirs = reach::feats(t, tree);
                if let Some(s) = seen
                    .slices
                    .iter()
                    .find(|s| !reach::feats(s, tree).is_disjoint(&theirs))
                {
                    let shared = if s == t {
                        String::new()
                    } else {
                        format!(", which shares a feat with {t}")
                    };
                    return Some(Verdict {
                        why: format!(
                            "the whole suite at {} saw it reach {s}{shared}",
                            short(&self.at)
                        ),
                        whole: false,
                    });
                }
            }
        }
        None
    }

    /// Whether a scenario was seen to load or read `file`, so the record
    /// places it where the static map may not.
    pub fn places(&self, file: &str) -> bool {
        self.scenarios
            .values()
            .any(|seen| seen.files.contains(file))
    }

    /// How old the record is, in hours, at `now`.
    pub fn hours(&self, now: u64) -> u64 {
        now.saturating_sub(self.when) / 3600
    }
}

/// Why the record runs a scenario the static map leaves out, and whether it
/// runs whole, as it does for a file it was seen to read.
#[derive(Debug, PartialEq)]
pub struct Verdict {
    pub why: String,
    pub whole: bool,
}

/// The ref whose tree keeps the record, a file named by each commit the
/// whole e2e observed holding what it saw there.
pub const REF: &str = "refs/cella/e2e-observed";

/// How many observed commits [`REF`] keeps, the newest by when each was
/// recorded; a gate reads the nearest among its commit's ancestors.
const KEPT: usize = 30;

/// How far back from the commit it gates a gate looks for an observed one.
const DEPTH: &str = "5000";

/// A commit as a gate's lines name it.
fn short(commit: &str) -> &str {
    &commit[..9.min(commit.len())]
}

/// Runs git in `root` with `env` and `input` on its stdin, answering its
/// stdout, or its stderr where it fails.
fn git_with(
    root: &Path,
    args: &[&str],
    env: &[(&str, &std::ffi::OsStr)],
    input: Option<&str>,
) -> std::result::Result<String, String> {
    let mut cmd = Command::new("git");
    cmd.current_dir(root)
        .args(args)
        .envs(env.iter().copied())
        .stdin(if input.is_some() {
            Stdio::piped()
        } else {
            Stdio::null()
        })
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    let mut child = cmd.spawn().map_err(|e| format!("git: {e}"))?;
    if let (Some(text), Some(mut stdin)) = (input, child.stdin.take()) {
        stdin
            .write_all(text.as_bytes())
            .map_err(|e| format!("git {}: {e}", args[0]))?;
    }
    let out = child.wait_with_output().map_err(|e| format!("git: {e}"))?;
    if out.status.success() {
        Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned())
    } else {
        Err(format!(
            "git {}: {}",
            args[0],
            String::from_utf8_lossy(&out.stderr).trim()
        ))
    }
}

fn git(root: &Path, args: &[&str]) -> std::result::Result<String, String> {
    git_with(root, args, &[], None)
}

/// Brings [`REF`] from `origin` where the repository at `root` has one,
/// and says whose copy it now holds: `origin`'s, or where it has no
/// `origin`, as the forge's own repository has none, its own. An `origin`
/// holding none leaves none here, so no machine reads a copy of its own;
/// one that cannot be reached is said, and no copy is read.
fn fetch(root: &Path) -> std::result::Result<&'static str, String> {
    if git(root, &["remote", "get-url", "origin"]).is_err() {
        return Ok("this repository");
    }
    let mut last = String::new();
    // Runs at once fetch into the one ref; a lock another holds is waited
    // out.
    for _ in 0..3 {
        let held = match git(root, &["ls-remote", "origin", REF]) {
            Ok(held) => held,
            Err(e) => {
                last = format!("origin cannot be reached: {e}");
                continue;
            }
        };
        if held.is_empty() {
            let _ = git(root, &["update-ref", "-d", REF]);
            return Ok("origin");
        }
        match git(
            root,
            &[
                "fetch",
                "--quiet",
                "--no-tags",
                "origin",
                &format!("+{REF}:{REF}"),
            ],
        ) {
            Ok(_) => return Ok("origin"),
            Err(e) => last = format!("fetching {REF} from origin failed: {e}"),
        }
        std::thread::sleep(Duration::from_secs(1));
    }
    Err(last)
}

/// The commits [`REF`] holds a record of, as the repository at `root`
/// holds it.
fn observed(root: &Path) -> BTreeSet<String> {
    git(root, &["ls-tree", "--name-only", REF]).map_or_else(
        |_| BTreeSet::new(),
        |names| names.lines().map(str::to_owned).collect(),
    )
}

/// The nearest of `observed` among `head`'s ancestors, `head` among them.
fn nearest(root: &Path, head: &str, observed: &BTreeSet<String>) -> Option<String> {
    if observed.is_empty() {
        return None;
    }
    git(root, &["rev-list", "--max-count", DEPTH, head, "--"])
        .ok()?
        .lines()
        .find(|c| observed.contains(*c))
        .map(str::to_owned)
}

/// A commit of `tree` over `parent`, by the identity git is configured
/// with, or where it has none, the run's own.
fn commit(
    root: &Path,
    tree: &str,
    parent: Option<&str>,
    message: &str,
) -> std::result::Result<String, String> {
    let mut args = vec!["commit-tree", tree, "-m", message];
    if let Some(p) = parent {
        args.extend(["-p", p]);
    }
    let me = std::ffi::OsStr::new("cella test");
    let mail = std::ffi::OsStr::new("cella-test@localhost");
    let env: &[(&str, &std::ffi::OsStr)] = if git(root, &["var", "GIT_COMMITTER_IDENT"]).is_ok() {
        &[]
    } else {
        &[
            ("GIT_AUTHOR_NAME", me),
            ("GIT_AUTHOR_EMAIL", mail),
            ("GIT_COMMITTER_NAME", me),
            ("GIT_COMMITTER_EMAIL", mail),
        ]
    };
    git_with(root, &args, env, None)
}

/// [`REF`]'s next commit over `parent`: its tree with `record`, observed at
/// its `at`, beside the newest of the records it held, [`KEPT`] in all.
fn next(root: &Path, parent: Option<&str>, record: &Record) -> std::result::Result<String, String> {
    let index = std::env::temp_dir().join(format!("cella-observed-{}.index", std::process::id()));
    let env = [("GIT_INDEX_FILE", index.as_os_str())];
    let result = (|| {
        let blob = git_with(
            root,
            &["hash-object", "-w", "--stdin"],
            &[],
            Some(&record.text()),
        )?;
        match parent {
            Some(p) => git_with(root, &["read-tree", p], &env, None)?,
            None => git_with(root, &["read-tree", "--empty"], &env, None)?,
        };
        // The oldest beyond what it keeps go, by when each was recorded.
        let mut held: Vec<(u64, String)> = Vec::new();
        for name in parent.map_or_else(BTreeSet::new, |_| observed(root)) {
            if name == record.at {
                continue;
            }
            let when = git(root, &["cat-file", "blob", &format!("{REF}:{name}")])
                .ok()
                .and_then(|t| Record::parse(&t))
                .map_or(0, |r| r.when);
            held.push((when, name));
        }
        held.sort();
        let drop = held.len().saturating_sub(KEPT - 1);
        for (_, name) in &held[..drop] {
            git_with(root, &["update-index", "--force-remove", name], &env, None)?;
        }
        let entry = format!("100644,{blob},{}", record.at);
        git_with(
            root,
            &["update-index", "--add", "--cacheinfo", &entry],
            &env,
            None,
        )?;
        let tree = git_with(root, &["write-tree"], &env, None)?;
        commit(
            root,
            &tree,
            parent,
            &format!("e2e observed at {}", record.at),
        )
    })();
    let _ = fs::remove_file(&index);
    result
}

/// Keeps what the whole e2e saw at `head`, `fresh`, over the record of the
/// nearest observed ancestor, those no longer in `suite` dropped, in
/// [`REF`], and pushes it to `origin` where the repository at `root` has
/// one; where another run pushed first it is kept over theirs. Answers the
/// record kept and whose copy holds it.
pub fn keep(
    root: &Path,
    fresh: &BTreeMap<String, Seen>,
    suite: &[String],
    head: &str,
    now: u64,
) -> std::result::Result<(Record, &'static str), String> {
    let mut last = String::new();
    for _ in 0..3 {
        let from = fetch(root)?;
        let parent = git(root, &["rev-parse", "-q", "--verify", REF]).ok();
        let record =
            Record::nearest(root, head)
                .unwrap_or_default()
                .merged(fresh.clone(), suite, head, now);
        let commit = next(root, parent.as_deref(), &record)?;
        git(root, &["update-ref", REF, &commit])?;
        if from != "origin" {
            return Ok((record, from));
        }
        match git(
            root,
            &["push", "--quiet", "origin", &format!("{REF}:{REF}")],
        ) {
            Ok(_) => return Ok((record, from)),
            Err(e) => last = e,
        }
    }
    Err(format!(
        "pushing {REF} to origin failed three times: {last}"
    ))
}

/// The slice whose schema is `schema`: a feat's is its name, a graft's its
/// name with `_` for `-`.
fn schema_of<'a>(schema: &str, tree: &'a Tree) -> Option<&'a String> {
    tree.keys().find(|s| s.replace('-', "_") == schema)
}

/// What a scenario's trace comes to: the files git tracks (`tracked`) among
/// those its processes loaded or read, each by its path from `root`, and
/// the slices of `tree` it reached, by a file of a slice's package, a
/// change to its schema's tables, a command of its, or a route naming its
/// collection or its settings page; a relation a query named, which any
/// scenario's pages name of nearly every slice, comes to none.
pub fn seen(
    text: &str,
    root: &Path,
    tracked: &BTreeSet<String>,
    tree: &Tree,
    shell: &Shell,
) -> Seen {
    let mut out = Seen::default();
    let mut slice = |s: Option<&String>| {
        if let Some(s) = s {
            out.slices.insert(s.clone());
        }
    };
    let mut files = BTreeSet::new();
    for line in text.lines() {
        let Some((kind, what)) = line.split_once(' ') else {
            continue;
        };
        match kind {
            "file" => {
                let rel = reach::rel(root, Path::new(what));
                if tracked.contains(&rel) {
                    if let Reach::Slices(s) = reach::touched(&rel) {
                        for name in s {
                            slice(tree.get_key_value(&name).map(|(k, _)| k));
                        }
                    }
                    files.insert(rel);
                }
            }
            "schema" => slice(schema_of(what, tree)),
            "command" => slice(
                what.split(':')
                    .next()
                    .and_then(|s| tree.get_key_value(s).map(|(k, _)| k)),
            ),
            "route" => {
                let path = what.split_once(' ').map_or(what, |(_, p)| p);
                for segment in path.split('/') {
                    slice(
                        shell
                            .collections
                            .get(segment)
                            .or_else(|| shell.settings.get(segment)),
                    );
                }
            }
            _ => {}
        }
    }
    out.files = files;
    out
}

/// What the static map misses of what the scenario `me` was seen to reach:
/// each slice sharing no feat with one it reaches, each file in `_e2e/` it
/// loaded but imports by no path the map reads, and each file the map
/// holds no test reads or places nowhere, though it read it.
pub fn missed(seen: &Seen, scenario: &Scenario, tree: &Tree) -> Vec<String> {
    let mut out = Vec::new();
    if let Reach::Slices(mine) = &scenario.reach {
        for s in &seen.slices {
            let theirs = reach::feats(s, tree);
            if !mine
                .iter()
                .any(|m| !reach::feats(m, tree).is_disjoint(&theirs))
            {
                out.push(format!(
                    "reached {s}, no slice of its static reach sharing a feat with it"
                ));
            }
        }
    }
    for f in &seen.files {
        if reach::in_e2e(f) && !scenario.reads.contains(f) {
            out.push(format!(
                "loaded {f}, which it imports by no path the map reads"
            ));
        } else if reach::unread(f) {
            out.push(format!("read {f}, which the map holds no test reads"));
        } else if !reach::mapped(f) && !reach::in_e2e(f) {
            out.push(format!("read {f}, which the map places nowhere"));
        }
    }
    out
}

/// How long [`stats`] waits for a scenario's sessions to end, each flushing
/// its statistics as it does.
const SETTLE: Duration = Duration::from_secs(10);

/// Adds to a scenario's trace, once its sessions on `db` ended, a line
/// `schema <name>` for each schema whose tables it changed, by the
/// database's own statistics, so a plugin's or a graft's write inside the
/// scenario's is seen with it. What it scanned is left out: the server's
/// pages and the notary's checks read nearly every schema for any
/// scenario, `signin` among them.
pub fn stats(dev: &Dev, db: &str, dir: &Path, name: &str) -> Result {
    let literal = format!("'{}'", db.replace('\'', "''"));
    let start = Instant::now();
    loop {
        let left = psql(
            dev,
            "postgres",
            &format!(
                "SELECT count(*) FROM pg_stat_activity WHERE datname = {literal} AND pid <> pg_backend_pid()"
            ),
        )?;
        if left.trim() == "0" || start.elapsed() > SETTLE {
            break;
        }
        std::thread::sleep(Duration::from_millis(200));
    }
    let schemas = psql(
        dev,
        db,
        "SELECT DISTINCT schemaname FROM pg_stat_user_tables \
         WHERE n_tup_ins + n_tup_upd + n_tup_del > 0",
    )?;
    let mut lines = String::new();
    for s in schemas.lines().filter(|l| !l.is_empty()) {
        let _ = writeln!(lines, "schema {s}");
    }
    let file = dir.join(name);
    let mut text = fs::read_to_string(&file).unwrap_or_default();
    text.push_str(&lines);
    fs::write(&file, text).map_err(|e| Fail::new(format!("{}: {e}", file.display())))
}

/// Whether a scenario's trace says it passed: its minutes, which the run
/// adds only once its steps passed.
fn passed(text: &str) -> bool {
    text.lines().any(|l| l.starts_with("minutes "))
}

/// The files git tracks, by their paths from `root`.
fn tracked(root: &Path) -> Result<BTreeSet<String>> {
    let out = Command::new("git")
        .current_dir(root)
        .args(["ls-files", "-z"])
        .output()
        .map_err(|e| Fail::new(format!("git: {e}")))?;
    if !out.status.success() {
        return Err(Fail::new("git ls-files failed"));
    }
    Ok(String::from_utf8_lossy(&out.stdout)
        .split('\0')
        .filter(|f| !f.is_empty())
        .map(str::to_owned)
        .collect())
}

/// Keeps what the whole e2e's traces in `dir` saw of each scenario that
/// passed over the record, each by `scenarios`' name and file, reading each
/// against `judge`'s tree and shell and its static reading, and says each
/// file and slice the static map misses and the record it kept.
pub fn record<'a>(
    repo: &Repo,
    dir: &Path,
    scenarios: &[(String, String)],
    judge: impl Fn(&str) -> Option<(&'a Tree, &'a Shell, &'a Scenario)>,
) -> Result {
    let root = fs::canonicalize(&repo.root).unwrap_or_else(|_| repo.root.clone());
    let tracked = tracked(&repo.root)?;
    let mut fresh = BTreeMap::new();
    let mut misses = 0;
    for (name, me) in scenarios {
        let Ok(text) = fs::read_to_string(dir.join(name)) else {
            continue;
        };
        let Some((tree, shell, scenario)) = judge(me).filter(|_| passed(&text)) else {
            continue;
        };
        let seen = seen(&text, &root, &tracked, tree, shell);
        for miss in missed(&seen, scenario, tree) {
            println!("{:<22} {miss}", format!("missed e2e/{name}"));
            misses += 1;
        }
        fresh.insert(me.clone(), seen);
    }
    let seen = fresh.len();
    // What it saw is a commit's only where the checkout holds no change
    // of a tracked file; a run over one keeps nothing.
    let changed = git(
        &repo.root,
        &["status", "--porcelain", "--untracked-files=no"],
    )
    .unwrap_or_default();
    if !changed.is_empty() {
        let first: Vec<&str> = changed
            .lines()
            .take(3)
            .map(|l| l.get(3..).unwrap_or(l))
            .collect();
        println!(
            "{:<22} {seen} scenarios seen, none kept: the checkout changes {}, which no commit holds; the static map misses {misses} of what they reached",
            "e2e observed",
            first.join(", ")
        );
        return Ok(());
    }
    let head = git(&repo.root, &["rev-parse", "HEAD"]).map_err(Fail::new)?;
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs());
    let all: Vec<String> = scenarios.iter().map(|(_, me)| me.clone()).collect();
    // A record that cannot be kept is said and fails no run: the whole
    // suite's verdict is its scenarios', and a gate without a record
    // selects by the static map.
    match keep(&repo.root, &fresh, &all, &head, now) {
        Ok((record, from)) => println!(
            "{:<22} {seen} scenarios seen at {}, {} kept in {REF} on {from}; the static map misses {misses} of what they reached",
            "e2e observed",
            short(&head),
            record.scenarios.len()
        ),
        Err(e) => println!(
            "{:<22} {seen} scenarios seen at {}, none kept: {e}; the static map misses {misses} of what they reached",
            "e2e observed",
            short(&head)
        ),
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{KEPT, REF, Record, Seen, Verdict, keep, missed, observed, seen};
    use crate::reach::{Reach, Scenario, Shell, Tree};
    use std::collections::{BTreeMap, BTreeSet};
    use std::path::Path;

    fn tree() -> Tree {
        let mut t = Tree::new();
        for f in ["motion", "membership", "contact", "invoice"] {
            t.insert(f.into(), [f.to_owned()].into());
        }
        t.insert(
            "contact-invoice".into(),
            ["contact".into(), "invoice".into()].into(),
        );
        t
    }

    fn set(names: &[&str]) -> BTreeSet<String> {
        names.iter().map(|n| (*n).to_owned()).collect()
    }

    const X: &str = "apps/org/core/shells/web/_e2e/x.test.ts";

    /// A trace's lines come to the files git tracks, by their paths from
    /// the root, and the slices its files, changed schemas, commands and
    /// routes name; a relation read, and what the tree lacks, the core's
    /// schemas and an untracked or outside file among them, come to
    /// nothing.
    #[test]
    fn a_trace_comes_to_the_tracked_files_and_the_slices_it_names() {
        let t = tree();
        let shell = Shell {
            collections: [("invoices".to_owned(), "invoice".to_owned())].into(),
            settings: [("members".to_owned(), "membership".to_owned())].into(),
            ..Shell::default()
        };
        let tracked = set(&[
            "apps/org/core/shells/web/_e2e/walk.ts",
            "apps/org/feats/contact/shared/models/index.ts",
            "apps/org/fixtures/lanterne/seed.json",
        ]);
        let text = "\
file /r/apps/org/core/shells/web/_e2e/walk.ts
file /r/apps/org/feats/contact/shared/models/index.ts
file /r/apps/org/fixtures/lanterne/seed.json
file /r/apps/org/core/shells/web/build/index.js
file /elsewhere/x.ts
schema contact_invoice
schema circle
schema cella
read motion.motion
read pg_catalog.pg_class
command membership:member:admit
command circle:circle:amend
route GET /c/invoices
route GET /settings/members
route GET /c/:id
minutes 0.20
";
        let s = seen(text, Path::new("/r"), &tracked, &t, &shell);
        assert_eq!(s.files, tracked);
        assert_eq!(
            s.slices,
            set(&["contact", "contact-invoice", "invoice", "membership"])
        );
    }

    fn scenario(reach: Reach, reads: &[&str]) -> Scenario {
        Scenario {
            reach,
            reads: set(reads),
            walks: None,
            smoke: false,
        }
    }

    /// What the static map misses: a slice sharing no feat with one the
    /// scenario reaches, a helper loaded by no import the map reads, and a
    /// file the map holds unread or places nowhere; a slice of a graft it
    /// reaches, a helper it imports, a global file and any slice where it
    /// reaches every one are no miss.
    #[test]
    fn what_the_static_map_misses_is_said() {
        let t = tree();
        let helper = "apps/org/core/shells/web/_e2e/walk.ts";
        let clock = "apps/org/core/shells/web/_e2e/clock.ts";
        let s = Seen {
            files: set(&[
                X,
                helper,
                clock,
                "apps/org/core/libs/db/ts/src/index.ts",
                "apps/org/feats/motion/index.md",
                "corpus.toml",
            ]),
            slices: set(&["contact", "invoice", "motion"]),
        };
        let narrow = scenario(Reach::Slices(set(&["contact-invoice"])), &[X, helper]);
        assert_eq!(
            missed(&s, &narrow, &t),
            [
                "reached motion, no slice of its static reach sharing a feat with it",
                "loaded apps/org/core/shells/web/_e2e/clock.ts, which it imports by no path the map reads",
                "read apps/org/feats/motion/index.md, which the map holds no test reads",
                "read corpus.toml, which the map places nowhere",
            ]
        );
        let all = scenario(
            Reach::All("its covers line says all".into()),
            &[X, helper, clock],
        );
        assert_eq!(missed(&s, &all, &t).len(), 2);
    }

    fn record() -> Record {
        let seen = Seen {
            files: set(&[X, "apps/org/core/shells/web/_e2e/gone.ts", "corpus.toml"]),
            slices: set(&["contact-invoice"]),
        };
        Record {
            at: "abc".into(),
            when: 0,
            scenarios: [(X.to_owned(), seen)].into(),
        }
    }

    /// The record runs a scenario for a file it loaded or read, a removed
    /// one among them, whole, and for a slice sharing a feat with one it
    /// reached, walked; a file or slice it never saw, and a scenario it
    /// does not hold, run nothing.
    #[test]
    fn the_record_reaches_what_a_scenario_was_seen_to_reach() {
        let t = tree();
        let r = record();
        let files = |f: &[&str]| f.iter().map(|s| (*s).to_owned()).collect::<Vec<_>>();
        assert_eq!(
            r.reaches(&files(&["apps/org/core/shells/web/_e2e/gone.ts"]), X, &t),
            Some(Verdict {
                why: "the whole suite at abc saw it load or read apps/org/core/shells/web/_e2e/gone.ts".into(),
                whole: true,
            })
        );
        assert!(
            r.reaches(&files(&["corpus.toml"]), X, &t)
                .is_some_and(|v| v.whole)
        );
        assert_eq!(
            r.reaches(&files(&["apps/org/feats/invoice/server/api/x.ts"]), X, &t),
            Some(Verdict {
                why: "the whole suite at abc saw it reach contact-invoice, which shares a feat with invoice".into(),
                whole: false,
            })
        );
        assert_eq!(
            r.reaches(&files(&["apps/org/feats/motion/server/api/x.ts"]), X, &t),
            None
        );
        assert_eq!(r.reaches(&files(&["LICENSE"]), X, &t), None);
        assert_eq!(r.reaches(&files(&["corpus.toml"]), "y", &t), None);
    }

    /// The record places a file a scenario loaded or read, one the static
    /// map places nowhere among them, and no file none was seen to.
    #[test]
    fn the_record_places_what_a_scenario_read() {
        let r = record();
        assert!(r.places("corpus.toml"));
        assert!(r.places("apps/org/core/shells/web/_e2e/gone.ts"));
        assert!(!r.places("LICENSE"));
        assert!(!Record::default().places("corpus.toml"));
    }

    /// A record reads back as it was written; a run keeps each scenario it
    /// saw over what the record held, the rest as they were, and drops a
    /// scenario the suite no longer holds.
    #[test]
    fn a_record_is_kept_across_runs() {
        let r = record();
        assert_eq!(Record::parse(&r.text()), Some(r.clone()));
        assert_eq!(Record::parse("nothing"), None);
        let y = "apps/org/core/shells/web/_e2e/y.test.ts".to_owned();
        let fresh: BTreeMap<String, Seen> = [(y.clone(), Seen::default())].into();
        let kept = r
            .clone()
            .merged(fresh.clone(), &[X.to_owned(), y.clone()], "def", 7200);
        assert_eq!(kept.at, "def");
        assert_eq!(kept.scenarios[X], r.scenarios[X]);
        assert_eq!(kept.scenarios[&y], Seen::default());
        assert_eq!(kept.hours(7200 + 3 * 3600), 3);
        let dropped = r.merged(fresh, &[y.clone()], "def", 0);
        assert_eq!(dropped.scenarios.keys().collect::<Vec<_>>(), [&y]);
    }

    /// Runs git in `dir` as a test's own identity, answering its stdout.
    fn run(dir: &Path, args: &[&str]) -> String {
        let out = std::process::Command::new("git")
            .current_dir(dir)
            .args([
                "-c",
                "user.name=t",
                "-c",
                "user.email=t@t",
                "-c",
                "init.defaultBranch=main",
            ])
            .args(args)
            .output()
            .unwrap();
        assert!(
            out.status.success(),
            "git {args:?}: {}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8_lossy(&out.stdout).trim().to_owned()
    }

    /// A commit on `dir`'s branch, answering its sha.
    fn commit(dir: &Path, n: usize) -> String {
        run(
            dir,
            &["commit", "--allow-empty", "-q", "-m", &format!("c{n}")],
        );
        run(dir, &["rev-parse", "HEAD"])
    }

    /// The whole e2e keeps its record in a ref pushed to origin, keyed by
    /// the commit it observed, over the record of the nearest observed
    /// ancestor; a gate on another machine reads the nearest observed
    /// ancestor's record fetched from origin, an origin holding none
    /// leaves none to read though a copy was kept before, and a repository
    /// with no origin keeps and reads its own, the newest KEPT records.
    #[test]
    fn the_record_lives_in_a_ref_every_gate_reads_alike() {
        let root = std::env::temp_dir().join(format!("cella-observed-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&root);
        std::fs::create_dir_all(&root).unwrap();
        run(&root, &["init", "-q", "--bare", "origin.git"]);
        run(&root, &["clone", "-q", "origin.git", "a"]);
        let a = root.join("a");
        let c1 = commit(&a, 1);
        run(&a, &["push", "-q", "origin", "HEAD:main"]);
        let suite = [X.to_owned(), "y".to_owned()];
        let x: BTreeMap<String, Seen> = [(
            X.to_owned(),
            Seen {
                files: set(&["corpus.toml"]),
                slices: set(&[]),
            },
        )]
        .into();
        let (kept, from) = keep(&a, &x, &suite, &c1, 100).unwrap();
        assert_eq!((kept.at.as_str(), from), (c1.as_str(), "origin"));
        // A second whole run, at a later commit, keeps its scenarios over
        // the first's.
        let c2 = commit(&a, 2);
        run(&a, &["push", "-q", "origin", "HEAD:main"]);
        let y: BTreeMap<String, Seen> = [("y".to_owned(), Seen::default())].into();
        let (kept, _) = keep(&a, &y, &suite, &c2, 200).unwrap();
        assert_eq!(kept.scenarios.len(), 2);
        assert_eq!(
            run(&root.join("origin.git"), &["ls-tree", "--name-only", REF])
                .lines()
                .count(),
            2
        );
        // Another machine gating a commit above c1 reads c1's record from
        // origin.
        run(&root, &["clone", "-q", "origin.git", "b"]);
        let b = root.join("b");
        run(&b, &["reset", "-q", "--hard", &c1]);
        let c3 = commit(&b, 3);
        let (read, from) = Record::reachable(&b, &c3).unwrap();
        assert_eq!(
            (read.at.as_str(), from, read.scenarios.len()),
            (c1.as_str(), "origin", 1)
        );
        // Origin losing the ref leaves no copy to read.
        run(&root.join("origin.git"), &["update-ref", "-d", REF]);
        let why = Record::reachable(&b, &c3).unwrap_err();
        assert!(why.contains("holds no record"), "{why}");
        assert!(observed(&b).is_empty());
        // No origin: the repository's own, the newest KEPT.
        run(&root, &["init", "-q", "c"]);
        let c = root.join("c");
        let first = commit(&c, 0);
        keep(&c, &x, &suite, &first, 0).unwrap();
        let mut last = first.clone();
        for n in 1..=KEPT {
            last = commit(&c, n);
            let (_, from) = keep(&c, &BTreeMap::new(), &suite, &last, n as u64).unwrap();
            assert_eq!(from, "this repository");
        }
        let held = observed(&c);
        assert_eq!(held.len(), KEPT);
        assert!(!held.contains(&first) && held.contains(&last));
        let (read, _) = Record::reachable(&c, "HEAD").unwrap();
        assert_eq!((read.at, read.scenarios.len()), (last, 1));
        let _ = std::fs::remove_dir_all(&root);
    }
}
