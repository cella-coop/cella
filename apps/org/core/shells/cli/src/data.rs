use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::db::Dev;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line};
use crate::shell;

/// A command for a database: the dev cluster's by the PG* variables, or
/// any by URL through `DATABASE_URL`, which the node tools read.
pub fn on(dev: &Dev, url: Option<&str>, program: &str) -> Result<Command> {
    let Some(url) = url else {
        dev.up()?;
        return Ok(dev.cmd(program));
    };
    let mut cmd = dev.repo.cmd(program);
    cmd.env("DATABASE_URL", url);
    Ok(cmd)
}

pub fn migrate(repo: &Repo, steps: &Steps, url: Option<&str>) -> Result {
    repo.install(steps)?;
    let dev = Dev::new(repo);
    extend_key(&dev, url)?;
    let mut cmd = on(&dev, url, "node")?;
    cmd.arg(repo.root.join("tools/migrate.mjs"));
    steps.run("migrate", &mut [cmd], last_line)
}

/// Extends the notary's key file where it holds an Ed25519 seed alone, as
/// one made before signed heads does, so a deploy needs no step by hand: it
/// gains an ML-DSA-65 seed of its own and keeps its Ed25519 seed, so the
/// signer in office stays the one the log names. A file of any other length
/// is left as it is, and one this machine cannot see, a remote cluster's,
/// is its own host's migrate's to extend.
fn extend_key(dev: &Dev, url: Option<&str>) -> Result {
    let mut cmd = on(dev, url, "psql")?;
    if let Some(url) = url {
        cmd.args(["-d", url]);
    }
    cmd.args(["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c"])
        .arg("SELECT coalesce(current_setting('cella.key_file', true), '')");
    let path = Steps::read(&mut cmd)?;
    let path = Path::new(path.trim());
    if path.as_os_str().is_empty() {
        return Ok(());
    }
    match fs::metadata(path) {
        Ok(m) if m.len() == 32 => crate::key::extend(path),
        _ => Ok(()),
    }
}

/// Runs `cella.vault_rewrap()` as the cluster's superuser: every vault key
/// sealed under the current vault key file, those still under the previous
/// one moved; then the previous file may go.
pub fn rewrap(repo: &Repo, url: Option<&str>) -> Result {
    let mut cmd = on(&Dev::new(repo), url, "psql")?;
    if let Some(url) = url {
        cmd.args(["-d", url]);
    }
    cmd.args(["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c"])
        .arg("SELECT cella.vault_rewrap(), (SELECT count(*) FROM vault.key)");
    let out = Steps::read(&mut cmd)?;
    let (moved, all) = out.trim().split_once('|').unwrap_or((out.trim(), "?"));
    println!(
        "rewrapped: {moved} of {all} vault keys moved to cella.vault_key_file; the previous file now seals none"
    );
    Ok(())
}

/// A mock coop's directory under `apps/org/fixtures`, by its name.
pub fn fixture(repo: &Repo, name: &str) -> Result<PathBuf> {
    let fixtures = repo.root.join("apps/org/fixtures");
    let dir = fixtures.join(name);
    if name.contains('/') || !dir.is_dir() {
        let known: Vec<String> = fs::read_dir(&fixtures)
            .map(|d| {
                d.flatten()
                    .map(|e| e.file_name().to_string_lossy().into_owned())
                    .collect()
            })
            .unwrap_or_default();
        return Err(Fail::new(format!(
            "no fixture {name}; there are: {}",
            known.join(", ")
        )));
    }
    Ok(dir)
}

pub fn seed(
    repo: &Repo,
    steps: &Steps,
    fixture: &str,
    url: Option<&str>,
    scenarios: &[String],
) -> Result {
    if scenarios.len() > 1 {
        return Err(Fail::new(
            "seed one story at a time; run cella db reset before seeding another",
        ));
    }
    let dir = self::fixture(repo, fixture)?;
    repo.install(steps)?;
    // A story that drives the built shell, through `serve.ts`, needs it built,
    // as `cella test e2e` builds it first.
    if let Some(name) = scenarios.first()
        && drives_shell(
            &repo
                .root
                .join(format!("apps/org/core/shells/web/_e2e/{name}.test.ts")),
        )?
    {
        shell::build(repo, steps, None)?;
    }
    let mut cmd = on(&Dev::new(repo), url, "node")?;
    cmd.arg(repo.root.join("tools/seed.mjs")).arg(dir);
    if let Some(name) = scenarios.first() {
        cmd.arg("--scenario").arg(name);
    }
    steps.run(&format!("seed {fixture}"), &mut [cmd], last_line)
}

/// Whether a scenario drives the built shell: it imports `serve.ts`. One
/// that is not there is no story, which the seed tool says.
fn drives_shell(file: &Path) -> Result<bool> {
    if !file.exists() {
        return Ok(false);
    }
    let text =
        fs::read_to_string(file).map_err(|e| Fail::new(format!("{}: {e}", file.display())))?;
    Ok(text.contains("from './serve.ts'"))
}

/// Runs `cella.vault_sweep()` as the cluster's superuser, on the verdict
/// date: erases what the law kept once its clock has run out, and says
/// what for each subject and class.
pub fn sweep(repo: &Repo, url: Option<&str>) -> Result {
    let mut cmd = on(&Dev::new(repo), url, "psql")?;
    if let Some(url) = url {
        cmd.args(["-d", url]);
    }
    cmd.args([
        "-X",
        "-q",
        "-t",
        "-A",
        "-F",
        " ",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
    ])
    .arg("SELECT subject, class, keys, redacted FROM cella.vault_sweep()");
    let out = Steps::read(&mut cmd)?;
    let lines: Vec<&str> = out.lines().filter(|l| !l.trim().is_empty()).collect();
    for line in &lines {
        let f: Vec<&str> = line.split(' ').collect();
        if let [subject, class, keys, redacted] = f[..] {
            let done = if redacted == "t" {
                ", redacted"
            } else {
                ", restricted still"
            };
            println!("{subject} {class}: {keys} keys destroyed{done}");
        }
    }
    println!("swept: {} subject classes past their clock", lines.len());
    Ok(())
}

/// Runs `cella.verify_log()`; a broken log fails, with the notary's
/// warnings saying where it breaks.
pub fn verify(repo: &Repo, url: Option<&str>) -> Result {
    let mut cmd = on(&Dev::new(repo), url, "psql")?;
    if let Some(url) = url {
        cmd.args(["-d", url]);
    }
    cmd.args([
        "-X",
        "-q",
        "-t",
        "-A",
        "-F",
        " ",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
    ])
    .arg(
        "SELECT cella.verify_log(), (SELECT n FROM cella.head), encode(cella.notary_key(), 'hex')",
    );
    let out = Steps::read(&mut cmd)?;
    let mut fields = out.split_whitespace();
    let (Some(verified), Some(head), Some(public)) = (fields.next(), fields.next(), fields.next())
    else {
        return Err(Fail::new(format!(
            "unexpected answer from cella.verify_log(): {out}"
        )));
    };
    if verified != "t" {
        return Err(Fail::new(format!(
            "the log does not verify; its head is at {head}"
        )));
    }
    println!("log verifies: {head} entries, signed by {public}");
    Ok(())
}

/// A file from another tool to import, as whom, and whether only as a dry
/// run.
#[cfg(feature = "dev")]
pub struct Import<'a> {
    pub kind: &'a str,
    pub file: &'a Path,
    pub actor: &'a str,
    pub dry: bool,
}

/// Imports a file from another tool as a member (`tools/import.mjs`): each
/// record a signed write, or in a dry run every write made and undone;
/// prints what each line came to and records the run.
#[cfg(feature = "dev")]
pub fn import(repo: &Repo, steps: &Steps, import: &Import<'_>, url: Option<&str>) -> Result {
    let file = std::path::absolute(import.file)
        .map_err(|e| Fail::new(format!("{}: {e}", import.file.display())))?;
    if !file.is_file() {
        return Err(Fail::new(format!("no file {}", file.display())));
    }
    repo.install(steps)?;
    let mut cmd = on(&Dev::new(repo), url, "node")?;
    cmd.arg(repo.root.join("tools/import.mjs"))
        .arg(import.kind)
        .arg(&file)
        .arg(import.actor);
    if import.dry {
        cmd.arg("--dry-run");
    }
    Steps::exec(&mut cmd)
}

/// Whether `word` is a feat's name, lowercase letters alone, or with
/// `hyphens` a flag's, lowercase words joined by hyphens.
fn word(word: &str, hyphens: bool) -> bool {
    !word.is_empty()
        && word
            .split('-')
            .all(|w| !w.is_empty() && w.bytes().all(|b| b.is_ascii_lowercase()))
        && (hyphens || !word.contains('-'))
}

/// Turns a feat's change flag on or off for the scope the database is
/// (`cella.turn`), as its owner: the operator's act, outside the log,
/// since a change flag governs no one's rights. A flag the build does not
/// declare is refused, naming those it does.
pub fn turn(repo: &Repo, feat: &str, name: &str, on: bool, url: Option<&str>) -> Result {
    if !word(feat, false) || !word(name, true) {
        return Err(Fail::new(format!(
            "no flag {name} of {feat}: a feat is named in lowercase letters, a flag in lowercase words joined by hyphens"
        )));
    }
    let mut cmd = on_db(repo, url)?;
    cmd.args(["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c"])
        .arg(format!("SELECT cella.turn('{feat}', '{name}', {on})"));
    Steps::read(&mut cmd)?;
    println!("{feat} {name}: {}", if on { "on" } else { "off" });
    Ok(())
}

/// Each change flag the build declares, by feat, on or off for the scope
/// the database is.
pub fn flags(repo: &Repo, url: Option<&str>) -> Result {
    let mut cmd = on_db(repo, url)?;
    cmd.args([
        "-X",
        "-q",
        "-t",
        "-A",
        "-F",
        " ",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
    ])
    .arg("SELECT feat, name, CASE WHEN \"on\" THEN 'on' ELSE 'off' END FROM cella.flag ORDER BY feat, name");
    let out = Steps::read(&mut cmd)?;
    let lines: Vec<&str> = out.lines().filter(|l| !l.trim().is_empty()).collect();
    for line in &lines {
        println!("{line}");
    }
    if lines.is_empty() {
        println!("no change flags: no feat of the build declares one");
    }
    Ok(())
}

/// The algorithms a device may sign in, which a scope's list names.
const ALGORITHMS: [&str; 2] = ["ed25519", "p256"];

/// Accepts a device's algorithm for enrolling a key and signing a new
/// write in the scope the database is, through its last day `until` or
/// with none, or with `until` absent and `accept` false takes it off the
/// list (`cella.accept`, `cella.refuse`), as its owner: the operator's
/// act, outside the log. A change leaving the scope accepting none is
/// refused.
pub fn accept(
    repo: &Repo,
    alg: &str,
    accept: bool,
    until: Option<&str>,
    url: Option<&str>,
) -> Result {
    if !ALGORITHMS.contains(&alg) {
        return Err(Fail::new(format!(
            "no algorithm {alg}: a scope accepts {}",
            ALGORITHMS.join(" or ")
        )));
    }
    let day = |d: &str| {
        let b = d.as_bytes();
        b.len() == 10
            && b[4] == b'-'
            && b[7] == b'-'
            && b.iter()
                .enumerate()
                .all(|(i, c)| i == 4 || i == 7 || c.is_ascii_digit())
    };
    let sql = match (accept, until) {
        (true, Some(d)) if !day(d) => {
            return Err(Fail::new(format!(
                "no day {d}: name the last day accepted as YYYY-MM-DD"
            )));
        }
        (true, Some(d)) => format!("SELECT cella.accept('{alg}', '{d}')"),
        (true, None) => format!("SELECT cella.accept('{alg}', NULL)"),
        (false, _) => format!("SELECT cella.refuse('{alg}')"),
    };
    let mut cmd = on_db(repo, url)?;
    cmd.args(["-X", "-q", "-t", "-A", "-v", "ON_ERROR_STOP=1", "-c"])
        .arg(sql);
    Steps::read(&mut cmd)?;
    match (accept, until) {
        (true, Some(d)) => println!("{alg}: accepted through {d}"),
        (true, None) => println!("{alg}: accepted"),
        (false, _) => println!("{alg}: refused"),
    }
    Ok(())
}

/// Each algorithm the scope the database is accepts, and its last day.
pub fn algorithms(repo: &Repo, url: Option<&str>) -> Result {
    let mut cmd = on_db(repo, url)?;
    cmd.args([
        "-X",
        "-q",
        "-t",
        "-A",
        "-F",
        " ",
        "-v",
        "ON_ERROR_STOP=1",
        "-c",
    ])
    .arg("SELECT alg, coalesce('through ' || to_char(until, 'YYYY-MM-DD'), 'with no last day') FROM cella.accepted ORDER BY alg");
    let out = Steps::read(&mut cmd)?;
    for line in out.lines().filter(|l| !l.trim().is_empty()) {
        println!("{line}");
    }
    Ok(())
}

/// psql on the dev database, or the one `url` names.
fn on_db(repo: &Repo, url: Option<&str>) -> Result<Command> {
    let mut cmd = on(&Dev::new(repo), url, "psql")?;
    if let Some(url) = url {
        cmd.args(["-d", url]);
    }
    Ok(cmd)
}
