//! A release candidate's qualification (`cella release qualify`): the heavy
//! suite judged against the last green commit the candidate descends from,
//! its verdict a git note on the candidate's commit, which `cella release`
//! reads (operations.md, Releases).

use std::io::{Read, Write};
use std::net::TcpStream;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

use crate::check;
use crate::cli::{Db, Release};
use crate::db::{self, Dev};
use crate::deploy::Follow;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line, quiet};
use crate::test;

/// Where the verdicts live: one note on each commit qualified.
pub const NOTES: &str = "refs/notes/qualify";

/// The flake's one check of the host a candidate passes, the module's,
/// which boots no VM: the flake keeps no other (operations.md, Releases).
const MODULE: &str = "module";

/// The release's package, the closure the module deploys, which a candidate
/// passes only where it builds (operations.md, Releases).
const PACKAGE: &str = "cella-org";

/// The part a cluster that will not start fails, before any part judges
/// the candidate: it records no verdict (operations.md, Releases).
const DB: &str = "db";

/// What the preview's sign-in must show: the heading it gives the fixture
/// members under `CELLA_DEV`, as `cella preview serve` serves it.
const PREVIEW_MARK: &str = "Test accounts";

pub fn run(repo: &Repo, steps: &Steps, command: Release) -> Result {
    match command {
        Release::Qualify {
            full,
            preview,
            remote,
            plan,
            follow,
            deploy,
            urls,
            scope,
            after,
        } => qualify(
            repo,
            steps,
            &Qualify {
                full,
                preview: preview.as_deref(),
                remote: remote.as_deref(),
                plan,
                follow: follow
                    .as_deref()
                    .zip(deploy.as_deref())
                    .map(|(host, deploy)| Follow {
                        deploy,
                        host,
                        urls: &urls,
                        scope,
                        after: after.as_deref(),
                    }),
            },
        ),
        Release::Verdict { rev } => {
            let rev = rev.as_deref().unwrap_or("HEAD");
            let sha = git(
                &repo.root,
                &["rev-parse", "--verify", &format!("{rev}^{{commit}}")],
            )?;
            match note(&repo.root, &sha)? {
                Some(text) => {
                    print!("{text}");
                    if passed(&text) {
                        Ok(())
                    } else {
                        Err(Fail {
                            code: 1,
                            msg: None,
                            failed: Vec::new(),
                        })
                    }
                }
                None => Err(Fail::new(format!("no verdict is recorded against {sha}"))),
            }
        }
        Release::Deploy {
            rev,
            deploy,
            host,
            urls,
            scope,
            after,
        } => crate::deploy::run(repo, &rev, &deploy, &host, &urls, scope, after.as_deref()),
        Release::Follow {
            deploy,
            host,
            urls,
            scope,
            remote,
            after,
        } => crate::deploy::follow(
            repo,
            &Follow {
                deploy: &deploy,
                host: &host,
                urls: &urls,
                scope,
                after: after.as_deref(),
            },
            remote.as_deref(),
        ),
        Release::Rollback { host, urls, scope } => {
            crate::deploy::roll_back(repo, &host, &urls, scope)
        }
        Release::Status {
            deploy,
            host,
            urls,
            remote,
            lag,
        } => crate::deploy::status(
            repo,
            &Follow {
                deploy: &deploy,
                host: &host,
                urls: &urls,
                scope: false,
                after: None,
            },
            remote.as_deref(),
            lag,
        ),
    }
}

struct Qualify<'a> {
    full: bool,
    preview: Option<&'a str>,
    remote: Option<&'a str>,
    plan: bool,
    follow: Option<Follow<'a>>,
}

fn qualify(repo: &Repo, steps: &Steps, q: &Qualify) -> Result {
    repo.checkout("qualifying a candidate")?;
    let root = &repo.root;
    if std::env::var_os("BROWSERS").is_some_and(|b| !b.is_empty()) {
        return Err(Fail::new(
            "BROWSERS is set: a candidate is qualified in Chromium, Firefox and WebKit; unset it",
        ));
    }
    let changed = git(root, &["status", "--porcelain"])?;
    if !changed.is_empty() {
        return Err(Fail::new(format!(
            "the checkout has changes, and a verdict is recorded against a commit; commit or drop them:\n{changed}"
        )));
    }
    if let Some(remote) = q.remote {
        fetch(root, remote)?;
    }
    let head = git(root, &["rev-parse", "HEAD"])?;
    let against = if q.full { None } else { last_green(root)? };
    match &against {
        Some(green) => println!("{:<22} {head} against {green}", "qualify"),
        None if q.full => println!("{:<22} {head}, every scenario (--full)", "qualify"),
        None => println!(
            "{:<22} {head}, every scenario: no ancestor has passed",
            "qualify"
        ),
    }
    if q.plan {
        let names: Vec<_> = parts(
            repo,
            steps,
            against.as_deref(),
            q.preview,
            &test::Flakes::default(),
        )
        .into_iter()
        .map(|(name, _)| name)
        .collect();
        println!("{:<22} {}", "parts", names.join(", "));
        return match &against {
            Some(green) => test::reach(repo, green).map(|_| ()),
            None => Ok(()),
        };
    }
    let flakes = test::Flakes::default();
    let judged = clustered(repo, steps, || {
        judge(parts(repo, steps, against.as_deref(), q.preview, &flakes))
    });
    let record = Record {
        against: against.clone(),
        preview: q.preview.map(str::to_owned),
        failed: None,
        scenarios: Vec::new(),
        flaky: flakes.take(),
    };
    conclude(
        root,
        &head,
        record,
        q.remote,
        judged,
        q.follow
            .as_ref()
            .map(|f| || crate::deploy::follow(repo, f, q.remote)),
    )
}

/// Records a judgement as the candidate's note, naming the part that
/// failed and each scenario that failed in it, pushes it where a remote is
/// named, and answers as `settle` does. A cluster that would not start has
/// judged nothing, so it fails saying so and records no note, and the next
/// run qualifies the same commit again.
fn conclude(
    root: &Path,
    head: &str,
    mut record: Record,
    remote: Option<&str>,
    judged: Judged,
    follow: Option<impl FnOnce() -> Result>,
) -> Result {
    if let Err((DB, fail)) = judged {
        let why = fail.msg.map_or(String::new(), |m| format!(": {m}"));
        return Err(Fail {
            msg: Some(format!(
                "the cluster would not start{why}; that judges nothing of {head}, so no verdict is recorded and the next run qualifies it again"
            )),
            ..fail
        });
    }
    if let Err((part, fail)) = &judged {
        record.failed = Some((*part).to_owned());
        record.scenarios.clone_from(&fail.failed);
    }
    let text = record.text(&stamp()?);
    write_note(root, head, &text)?;
    if let Some(remote) = remote {
        push(root, remote, head, &text)?;
    }
    print!("{text}");
    settle(judged.map_err(|(_, fail)| fail), follow)
}

/// What a qualification answers: its judgement, and after a pass alone the
/// follow it was given, whose answer is then its own.
fn settle(judged: Result, follow: Option<impl FnOnce() -> Result>) -> Result {
    judged?;
    follow.map_or(Ok(()), |f| f())
}

/// A judgement: the part that failed first, and how.
type Judged = std::result::Result<(), (&'static str, Fail)>;

/// Judges on the dev cluster at the run's ports (`CELLA_PGPORT`,
/// `CELLA_ANALYTICS_PORT`), started on the candidate's own extension, or
/// restarted on it where one runs, so a checkout with no cluster, as the
/// box's release checkout is, judges as a lane's gates do. A cluster it
/// found stopped it stops again after, pass or fail; one that will not
/// start fails the part `db`.
fn clustered(repo: &Repo, steps: &Steps, judge: impl FnOnce() -> Judged) -> Judged {
    let ran = Dev::new(repo).running().map_err(|f| (DB, f))?;
    let judged = db::run(repo, steps, Db::Start)
        .map_err(|f| (DB, f))
        .and_then(|()| judge());
    if !ran {
        // Its failure is said by its step, and judges nothing of the candidate.
        let _ = db::run(repo, steps, Db::Stop);
    }
    judged
}

/// A part of a qualification: its name, as a failure names it, and its run.
type Part<'a> = (&'static str, Box<dyn FnOnce() -> Result + 'a>);

/// The heavy suite's parts, in order: what `--plan` names and what `judge`
/// runs are this one list.
fn parts<'a>(
    repo: &'a Repo,
    steps: &'a Steps,
    against: Option<&'a str>,
    preview: Option<&'a str>,
    flakes: &'a test::Flakes,
) -> Vec<Part<'a>> {
    let mut parts: Vec<Part<'a>> = vec![
        (
            "check",
            Box::new(|| check::run(repo, steps, None, false, None)),
        ),
        (
            "test",
            Box::new(move || test::qualify(repo, steps, against, flakes)),
        ),
        (
            MODULE,
            Box::new(|| {
                let mut cmd = repo.cmd("nix");
                let check = format!(".#checks.{}.{MODULE}", system());
                cmd.args(["build", "--no-link", &check]);
                steps.run(MODULE, &mut [cmd], quiet)
            }),
        ),
        // Every time: nix takes it from its store where nothing it holds
        // changed, so a pass is a commit a host can be switched to.
        (
            "package",
            Box::new(|| {
                let mut cmd = repo.cmd("nix");
                let package = format!(".#{PACKAGE}");
                cmd.args(["build", "--no-link", "--print-out-paths", &package]);
                steps.run("package", &mut [cmd], last_line)
            }),
        ),
    ];
    if let Some(url) = preview {
        parts.push((
            "preview",
            Box::new(move || {
                smoke(url)?;
                println!(
                    "{:<22} {url}/sign-in offers the fixture members",
                    "ok preview"
                );
                Ok(())
            }),
        ));
    }
    parts
}

/// Runs the parts in order, the first to fail stopping it and named.
fn judge(parts: Vec<Part>) -> Judged {
    for (name, part) in parts {
        part().map_err(|f| (name, f))?;
    }
    Ok(())
}

/// What a verdict records, as `key: value` lines.
struct Record {
    against: Option<String>,
    preview: Option<String>,
    failed: Option<String>,
    /// Each e2e scenario that failed again when run once more, with the
    /// browsers it failed in.
    scenarios: Vec<String>,
    /// Each e2e scenario that failed and then passed when run once more,
    /// with the browsers it failed in.
    flaky: Vec<String>,
}

impl Record {
    fn text(&self, at: &str) -> String {
        let verdict = if self.failed.is_some() {
            "fail"
        } else {
            "pass"
        };
        let against = self
            .against
            .as_deref()
            .unwrap_or("none, every scenario ran");
        let preview = self.preview.as_deref().unwrap_or("not checked");
        let mut text = format!(
            "verdict: {verdict}\nagainst: {against}\nbrowsers: chromium, firefox, webkit\nhost check: {MODULE}\npackage: {PACKAGE}\npreview: {preview}\n"
        );
        if let Some(part) = &self.failed {
            text.push_str(&format!("failed: {part}\n"));
        }
        if !self.scenarios.is_empty() {
            text.push_str(&format!(
                "failed scenarios: {}\n",
                self.scenarios.join("; ")
            ));
        }
        if !self.flaky.is_empty() {
            text.push_str(&format!("flaky: {}\n", self.flaky.join("; ")));
        }
        text.push_str(&format!("at: {at}\n"));
        text
    }
}

/// Whether a verdict's text records a pass.
pub fn passed(text: &str) -> bool {
    text.lines().any(|l| l.trim() == "verdict: pass")
}

/// The verdict recorded against a commit, if any.
pub fn note(root: &Path, sha: &str) -> Result<Option<String>> {
    let out = Command::new("git")
        .current_dir(root)
        .args(["notes", "--ref", NOTES, "show", sha])
        .output()
        .map_err(|e| Fail::new(format!("git: {e}")))?;
    Ok(out
        .status
        .success()
        .then(|| String::from_utf8_lossy(&out.stdout).into_owned()))
}

/// The nearest proper ancestor of `HEAD` whose verdict is a pass.
pub fn last_green(root: &Path) -> Result<Option<String>> {
    newest_passed(root, "HEAD", 1)
}

/// The newest commit of `rev`'s history whose verdict is a pass, in
/// `rev`'s order, the first `skip` passed over.
pub fn newest_passed(root: &Path, rev: &str, skip: usize) -> Result<Option<String>> {
    Ok(verdicts(root, rev, skip)?
        .into_iter()
        .find_map(|(sha, text)| passed(&text).then_some(sha)))
}

/// Every commit of `rev`'s history with its verdict's text, empty where it
/// has none, in `rev`'s order, the first `skip` passed over.
pub fn verdicts(root: &Path, rev: &str, skip: usize) -> Result<Vec<(String, String)>> {
    let log = git(
        root,
        &[
            "log",
            "--topo-order",
            &format!("--skip={skip}"),
            "--no-notes",
            &format!("--notes={NOTES}"),
            "--format=%H%x1f%N%x1e",
            rev,
        ],
    )?;
    Ok(log
        .split('\x1e')
        .filter_map(|entry| {
            let (sha, text) = entry.trim_start().split_once('\x1f')?;
            Some((sha.to_owned(), text.to_owned()))
        })
        .collect())
}

/// When a verdict was recorded, its `at:`, in seconds since the epoch.
pub fn recorded(text: &str) -> Option<i64> {
    text.lines()
        .find_map(|l| l.trim().strip_prefix("at: "))
        .and_then(epoch)
}

/// `YYYY-MM-DDTHH:MM:SSZ`, as `stamp` writes it, in seconds since the
/// epoch.
pub fn epoch(at: &str) -> Option<i64> {
    let (date, time) = at.trim().strip_suffix('Z')?.split_once('T')?;
    let mut d = date.splitn(3, '-').map(|n| n.parse::<i64>().ok());
    let (y, m, day) = (d.next()??, d.next()??, d.next()??);
    let mut t = time.splitn(3, ':').map(|n| n.parse::<i64>().ok());
    let (h, min, sec) = (t.next()??, t.next()??, t.next()??);
    if !(1..=12).contains(&m) || !(1..=31).contains(&day) || h > 23 || min > 59 || sec > 60 {
        return None;
    }
    // The days since the epoch of a date of the proleptic Gregorian
    // calendar, its years counted from March so a leap day ends one.
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let doy = (153 * ((m + 9) % 12) + 2) / 5 + day - 1;
    let days = era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468;
    Some(days * 86_400 + h * 3_600 + min * 60 + sec)
}

fn write_note(root: &Path, sha: &str, text: &str) -> Result {
    git(
        root,
        &["notes", "--ref", NOTES, "add", "-f", "-m", text, sha],
    )
    .map(|_| ())
}

/// Takes the remote's verdicts in place of the checkout's, where it has any.
pub fn fetch(root: &Path, remote: &str) -> Result {
    if git(root, &["ls-remote", remote, NOTES])?.is_empty() {
        return Ok(());
    }
    git(root, &["fetch", "-q", remote, &format!("+{NOTES}:{NOTES}")]).map(|_| ())
}

/// Pushes the verdicts; where another push came first, takes its notes and
/// adds this one again, once.
fn push(root: &Path, remote: &str, sha: &str, text: &str) -> Result {
    if git(root, &["push", "-q", remote, NOTES]).is_ok() {
        return Ok(());
    }
    fetch(root, remote)?;
    write_note(root, sha, text)?;
    git(root, &["push", "-q", remote, NOTES]).map(|_| ())
}

/// GETs the preview's sign-in, which must answer 200 and show its
/// `Test accounts` list; `url` is `http://HOST:PORT`.
fn smoke(url: &str) -> Result {
    let host = url
        .strip_prefix("http://")
        .ok_or_else(|| {
            Fail::new(format!(
                "--preview {url}: an http:// URL, such as http://127.0.0.1:4173"
            ))
        })?
        .trim_end_matches('/');
    let fail = |e: std::io::Error| Fail::new(format!("the preview at {url}: {e}"));
    let mut stream = TcpStream::connect(host).map_err(fail)?;
    stream
        .set_read_timeout(Some(Duration::from_secs(30)))
        .map_err(fail)?;
    write!(
        stream,
        "GET /sign-in HTTP/1.0\r\nHost: {host}\r\nConnection: close\r\n\r\n"
    )
    .map_err(fail)?;
    let mut body = String::new();
    stream.read_to_string(&mut body).map_err(fail)?;
    sign_in(url, &body)
}

/// Judges the preview's answer to `GET /sign-in`: a 200 whose page shows
/// the `Test accounts` list.
fn sign_in(url: &str, response: &str) -> Result {
    let status = response.lines().next().unwrap_or("");
    if !status.split_whitespace().nth(1).is_some_and(|c| c == "200") {
        return Err(Fail::new(format!(
            "the preview's sign-in at {url} answered {status:?}, not 200"
        )));
    }
    if !response.contains(PREVIEW_MARK) {
        return Err(Fail::new(format!(
            "the preview's sign-in at {url} shows no {PREVIEW_MARK:?} list, so it offers no fixture members"
        )));
    }
    Ok(())
}

/// The nix system this runs on, as the flake's checks are keyed.
fn system() -> String {
    format!("{}-{}", std::env::consts::ARCH, std::env::consts::OS)
}

/// The time now in UTC, to the second.
fn stamp() -> Result<String> {
    Steps::read(Command::new("date").args(["-u", "+%Y-%m-%dT%H:%M:%SZ"]))
}

fn git(root: &Path, args: &[&str]) -> Result<String> {
    let out = Command::new("git")
        .current_dir(root)
        .args(args)
        .output()
        .map_err(|e| Fail::new(format!("git: {e}")))?;
    if !out.status.success() {
        return Err(Fail::new(format!(
            "git {}: {}",
            args.join(" "),
            String::from_utf8_lossy(&out.stderr).trim()
        )));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_owned())
}

#[cfg(test)]
mod tests {
    use super::{
        DB, NOTES, Part, Record, conclude, git, judge, last_green, note, parts, passed, settle,
        write_note,
    };
    use crate::repo::Repo;
    use crate::run::{Fail, Steps};
    use std::cell::Cell;
    use std::fs;
    use std::path::{Path, PathBuf};

    fn scratch(name: &str) -> PathBuf {
        let root =
            std::env::temp_dir().join(format!("cella-release-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        fs::create_dir_all(&root).unwrap();
        for args in [
            &["init", "-q", "-b", "main"][..],
            &["config", "user.email", "test@cella.coop"],
            &["config", "user.name", "test"],
        ] {
            git(&root, args).unwrap();
        }
        root
    }

    fn commit(root: &Path, file: &str) -> String {
        let path = root.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, file).unwrap();
        git(root, &["add", "."]).unwrap();
        git(root, &["commit", "-q", "-m", file]).unwrap();
        git(root, &["rev-parse", "HEAD"]).unwrap()
    }

    fn verdict(failed: Option<&str>) -> String {
        Record {
            against: None,
            preview: None,
            failed: failed.map(str::to_owned),
            scenarios: Vec::new(),
            flaky: Vec::new(),
        }
        .text("2026-11-22T00:00:00Z")
    }

    /// Serves one request with `response` and says the URL it listens on.
    fn preview(response: &'static str) -> String {
        use std::io::{BufRead, BufReader, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            // The whole request head, so closing resets nothing unread.
            let mut head = BufReader::new(&stream);
            let mut line = String::new();
            while head.read_line(&mut line).unwrap() > 0 && line != "\r\n" {
                line.clear();
            }
            stream.write_all(response.as_bytes()).unwrap();
        });
        url
    }

    #[test]
    fn the_smoke_check_passes_a_sign_in_that_shows_its_test_accounts() {
        // The sign-in as SignIn.svelte renders it under CELLA_DEV.
        let url = preview(
            "HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n\r\n\
             <aside class=\"dev svelte-1x\" aria-labelledby=\"fx\"><div class=\"head svelte-1x\">\
             <h2 id=\"fx\" class=\"label svelte-1x\">Test accounts</h2></div>\
             <p class=\"hint svelte-1x\">Pick anyone to look around.</p></aside>",
        );
        super::smoke(&url).unwrap();
    }

    #[test]
    fn the_smoke_check_fails_a_sign_in_that_offers_no_one() {
        let url = preview(
            "HTTP/1.1 200 OK\r\ncontent-type: text/html\r\n\r\n\
             <section><h1>Sign in</h1></section>",
        );
        let msg = super::smoke(&url).unwrap_err().msg.unwrap();
        assert!(msg.contains("\"Test accounts\""), "{msg}");

        let url = preview("HTTP/1.1 502 Bad Gateway\r\n\r\n");
        let msg = super::smoke(&url).unwrap_err().msg.unwrap();
        assert!(msg.contains("not 200"), "{msg}");
    }

    #[test]
    fn a_candidate_is_judged_against_its_nearest_passed_ancestor() {
        let root = scratch("green");
        let a = commit(&root, "apps/org/core/a");
        let b = commit(&root, "apps/org/feats/contact/b");
        write_note(&root, &a, &verdict(None)).unwrap();
        write_note(&root, &b, &verdict(Some("test"))).unwrap();
        commit(&root, "apps/org/feats/contact/c");
        assert_eq!(last_green(&root).unwrap(), Some(a.clone()));
        let c = commit(&root, "apps/org/feats/contact/d");
        write_note(&root, &c, &verdict(None)).unwrap();
        assert_eq!(
            last_green(&root).unwrap(),
            Some(a),
            "HEAD's own verdict never judges it"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn with_no_passed_ancestor_every_scenario_runs() {
        let root = scratch("none");
        let a = commit(&root, "a");
        write_note(&root, &a, &verdict(Some("module"))).unwrap();
        commit(&root, "b");
        assert_eq!(last_green(&root).unwrap(), None);
        assert!(
            note(&root, &a)
                .unwrap()
                .is_some_and(|t| t.contains("failed: module"))
        );
        assert!(git(&root, &["show-ref", NOTES]).is_ok());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_pass_runs_the_follow_and_a_failure_does_not() {
        let ran = Cell::new(0);
        let follow = || {
            ran.set(ran.get() + 1);
            Ok(())
        };
        settle(Ok(()), Some(follow)).unwrap();
        assert_eq!(ran.get(), 1, "a pass runs the follow once");
        let failed = settle(Err(Fail::new("module")), Some(follow)).unwrap_err();
        assert_eq!(failed.msg.as_deref(), Some("module"));
        assert_eq!(ran.get(), 1, "a failure runs no follow");
        let fell = settle(
            Ok(()),
            Some(|| {
                Err(Fail {
                    code: 1,
                    msg: None,
                    failed: Vec::new(),
                })
            }),
        )
        .unwrap_err();
        assert_eq!(fell.code, 1, "a pass answers as its follow does");
        settle(Ok(()), None::<fn() -> crate::run::Result>).unwrap();
    }

    #[test]
    fn a_verdict_says_when_it_was_recorded() {
        assert_eq!(super::epoch("1970-01-01T00:00:00Z"), Some(0));
        assert_eq!(super::epoch("2000-03-01T00:00:00Z"), Some(951_868_800));
        assert_eq!(super::epoch("2026-12-20T01:02:03Z"), Some(1_797_728_523));
        assert_eq!(
            super::recorded(&verdict(None)),
            super::epoch("2026-11-22T00:00:00Z")
        );
        for bad in ["2026-12-20", "2026-13-01T00:00:00Z", "2026-12-20T00:00:00"] {
            assert_eq!(super::epoch(bad), None, "{bad}");
        }
    }

    #[test]
    fn a_verdict_says_what_it_was_judged_against() {
        let text = Record {
            against: Some("abc".into()),
            preview: Some("http://127.0.0.1:4173".into()),
            failed: None,
            scenarios: Vec::new(),
            flaky: Vec::new(),
        }
        .text("2026-11-22T00:00:00Z");
        assert!(passed(&text));
        assert!(text.contains("against: abc\n"));
        assert!(text.contains("preview: http://127.0.0.1:4173\n"));
        assert!(!passed(&verdict(Some("check"))));
        assert!(verdict(None).contains("against: none, every scenario ran\n"));
        assert!(text.contains("package: cella-org\n"));
    }

    #[test]
    fn a_candidate_passes_only_where_its_package_builds() {
        // A candidate whose flake's package fails to build, as cella-org's
        // did on 21 Dec: its builder exits 1.
        let root = scratch("package");
        let flake = format!(
            "{{ outputs = {{ self }}: {{ packages.{system}.cella-org = derivation {{ \
             name = \"cella-org\"; system = \"{system}\"; builder = \"/bin/sh\"; \
             args = [ \"-c\" \"echo the package fails to build; exit 1\" ]; }}; }}; }}\n",
            system = super::system()
        );
        fs::write(root.join("flake.nix"), flake).unwrap();
        let head = commit(&root, "a");
        let repo = Repo {
            root: root.clone(),
            packaged: false,
        };
        let steps = Steps { verbose: false };
        let preview = Some("http://127.0.0.1:4173");
        let flakes = crate::test::Flakes::default();
        let names: Vec<_> = parts(&repo, &steps, None, preview, &flakes)
            .into_iter()
            .map(|(name, _)| name)
            .collect();
        assert_eq!(names, ["check", "test", "module", "package", "preview"]);
        // The heavy parts before it pass; the package's is the real build.
        let mut judged: Vec<Part> = parts(&repo, &steps, None, None, &flakes);
        for part in &mut judged[..3] {
            part.1 = Box::new(|| Ok(()));
        }
        let ran = Cell::new(0);
        let record = Record {
            against: None,
            preview: None,
            failed: None,
            scenarios: Vec::new(),
            flaky: Vec::new(),
        };
        let follow = || {
            ran.set(ran.get() + 1);
            Ok(())
        };
        let answer = conclude(&root, &head, record, None, judge(judged), Some(follow));
        assert!(answer.is_err(), "a package that fails to build fails it");
        assert_eq!(ran.get(), 0, "a failed package runs no follow");
        let text = note(&root, &head).unwrap().unwrap();
        assert!(!passed(&text), "{text}");
        assert!(text.contains("verdict: fail\n"), "{text}");
        assert!(text.contains("failed: package\n"), "{text}");
        assert!(!text.contains("failed scenarios:"), "{text}");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_cluster_that_will_not_start_records_no_verdict_and_a_test_failure_does() {
        let root = scratch("db");
        let head = commit(&root, "a");
        let record = || Record {
            against: None,
            preview: None,
            failed: None,
            scenarios: Vec::new(),
            flaky: Vec::new(),
        };
        // As clustered() answers where pg_ctl could not start the server.
        let judged = Err((DB, Fail::new("pg_ctl: could not start server")));
        let answer = conclude(
            &root,
            &head,
            record(),
            None,
            judged,
            None::<fn() -> crate::run::Result>,
        );
        let msg = answer.unwrap_err().msg.unwrap();
        assert!(msg.contains("could not start server"), "{msg}");
        assert!(msg.contains("no verdict is recorded"), "{msg}");
        assert_eq!(
            note(&root, &head).unwrap(),
            None,
            "a db failure notes nothing"
        );
        // A part that judged the candidate and failed records its verdict.
        let judged = judge(vec![("test", Box::new(|| Err(Fail::new("e2e failed"))))]);
        let answer = conclude(
            &root,
            &head,
            record(),
            None,
            judged,
            None::<fn() -> crate::run::Result>,
        );
        assert!(answer.is_err());
        let text = note(&root, &head).unwrap().unwrap();
        assert!(text.contains("failed: test\n"), "{text}");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_failed_verdict_names_every_scenario_that_failed() {
        let root = scratch("scenarios");
        let head = commit(&root, "a");
        let record = Record {
            against: None,
            preview: None,
            failed: None,
            scenarios: Vec::new(),
            flaky: Vec::new(),
        };
        let fail = Fail {
            failed: vec!["fold".into(), "perf (firefox, webkit)".into()],
            ..Fail::new("e2e failed: fold; perf (firefox, webkit)")
        };
        let judged = judge(vec![
            ("check", Box::new(|| Ok(()))),
            ("test", Box::new(move || Err(fail))),
        ]);
        assert!(
            conclude(
                &root,
                &head,
                record,
                None,
                judged,
                None::<fn() -> crate::run::Result>
            )
            .is_err()
        );
        let text = note(&root, &head).unwrap().unwrap();
        assert!(text.contains("failed: test\n"), "{text}");
        assert!(
            text.contains("failed scenarios: fold; perf (firefox, webkit)\n"),
            "{text}"
        );
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_verdict_names_each_flake_and_a_flake_alone_is_a_pass() {
        let root = scratch("flaky");
        let head = commit(&root, "a");
        let record = Record {
            against: None,
            preview: None,
            failed: None,
            scenarios: Vec::new(),
            flaky: vec!["demo (webkit)".into()],
        };
        let judged = judge(vec![("test", Box::new(|| Ok(())))]);
        conclude(
            &root,
            &head,
            record,
            None,
            judged,
            None::<fn() -> crate::run::Result>,
        )
        .unwrap();
        let text = note(&root, &head).unwrap().unwrap();
        assert!(passed(&text), "{text}");
        assert!(text.contains("flaky: demo (webkit)\n"), "{text}");
        assert!(!text.contains("failed"), "{text}");
        // One failing again fails it, its flakes named beside it.
        let head = commit(&root, "b");
        let record = Record {
            against: None,
            preview: None,
            failed: None,
            scenarios: Vec::new(),
            flaky: vec!["demo (webkit)".into()],
        };
        let fail = Fail {
            failed: vec!["disabled (chromium)".into()],
            ..Fail::new("e2e failed: disabled (chromium)")
        };
        let judged = judge(vec![("test", Box::new(move || Err(fail)))]);
        let failed = conclude(
            &root,
            &head,
            record,
            None,
            judged,
            None::<fn() -> crate::run::Result>,
        );
        assert!(failed.is_err());
        let text = note(&root, &head).unwrap().unwrap();
        assert!(!passed(&text), "{text}");
        assert!(
            text.contains("failed scenarios: disabled (chromium)\n"),
            "{text}"
        );
        assert!(text.contains("flaky: demo (webkit)\n"), "{text}");
        let _ = fs::remove_dir_all(&root);
    }
}
