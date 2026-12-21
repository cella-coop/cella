//! `cella release deploy`: a qualified release switched onto a host and
//! proven live, the host switched back a generation where the proof fails
//! (operations.md, Releases). Nothing records what runs: what the host runs
//! is read from what runs, and the systems it was switched back from from
//! its generations. A switch waits until every name the new system serves
//! resolves to the host, read again on each run and never kept. `--after`
//! runs a command once a switch is proven live, and never otherwise.
//! `cella release follow` deploys main's newest qualified commit where the
//! host runs another, comparing the two for equality alone.
//! `cella release status` says how long a host has been behind main's
//! newest release, from the verdicts' times, and why, derived as a deploy
//! would find it.
//! `cella release rollback` switches a host back a generation and proves it
//! live, so the system it left is one switched back from; a release writes
//! no commit and no tag.

use std::collections::BTreeSet;
use std::net::{IpAddr, ToSocketAddrs};
use std::path::Path;
use std::process::Command;
use std::thread::sleep;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use ureq::Agent;

use crate::release::{fetch, newest_passed, note, passed, recorded, verdicts};
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps};

/// How long a switched host's apps have to answer with the release.
const PATIENCE: Duration = Duration::from_secs(120);

/// The newest dumps kept on the host.
const DUMPS: usize = 3;

/// A host's system profile: its generations, oldest first, each its number
/// and its system; the profile's current generation; and the system that
/// runs, `/run/current-system`.
#[derive(Clone, Debug, PartialEq)]
pub struct Generations {
    pub list: Vec<(u32, String)>,
    pub current: u32,
    pub running: String,
}

impl Generations {
    /// The systems the host was switched back from: a generation whose
    /// next is the one before it again, as a deploy's switch back and
    /// `cella release rollback` leave it, or one above the profile's
    /// current, as `--rollback` leaves it.
    pub fn switched_back(&self) -> BTreeSet<&str> {
        let mut back = BTreeSet::new();
        for w in self.list.windows(3) {
            if w[2].1 == w[0].1 && w[1].1 != w[0].1 {
                back.insert(w[1].1.as_str());
            }
        }
        for (n, system) in &self.list {
            if *n > self.current {
                back.insert(system.as_str());
            }
        }
        back
    }

    /// The generation `cella release rollback` goes back to: the newest
    /// before the profile's current one whose system the host does not run
    /// and was not switched back from; none where the current generation is
    /// itself a switch back, its system the one two before it with another
    /// between, as a deploy's switch back and a rollback leave it.
    pub fn previous(&self) -> Option<&(u32, String)> {
        if let Some(at) = self.list.iter().position(|(n, _)| *n == self.current)
            && at >= 2
            && self.list[at - 2].1 == self.list[at].1
            && self.list[at - 1].1 != self.list[at].1
        {
            return None;
        }
        let back = self.switched_back();
        self.list.iter().rev().find(|(n, system)| {
            *n < self.current && *system != self.running && !back.contains(system.as_str())
        })
    }

    /// Reads what `READ` prints on the host: `system-<n>-link <system>`
    /// lines, `profile system-<n>-link` and `running <system>`.
    fn parse(text: &str) -> Result<Self> {
        let number = |link: &str| {
            link.strip_prefix("system-")
                .and_then(|l| l.strip_suffix("-link"))
                .and_then(|n| n.parse::<u32>().ok())
        };
        let (mut list, mut current, mut running) = (Vec::new(), None, None);
        for line in text.lines() {
            match line.split_once(' ') {
                Some(("profile", link)) => current = number(link.trim()),
                Some(("running", system)) => running = Some(system.trim().to_owned()),
                Some((link, system)) => {
                    if let Some(n) = number(link) {
                        list.push((n, system.trim().to_owned()));
                    }
                }
                None => {}
            }
        }
        list.sort_by_key(|(n, _)| *n);
        match (current, running) {
            (Some(current), Some(running)) => Ok(Self {
                list,
                current,
                running,
            }),
            _ => Err(Fail::new(format!(
                "the host's system profile reads as no profile and running system:\n{text}"
            ))),
        }
    }
}

/// What a deploy asks of a host and of the deployment that builds it: the
/// real one reaches them by nix and ssh, a test's stands in for both.
pub trait Host {
    /// The host's system profile.
    fn generations(&self) -> Result<Generations>;
    /// The commit the app at `url` reports at `/_cella/release`, where it
    /// answers.
    fn reports(&self, url: &str) -> Option<String>;
    /// The commit the host's running system was built from, its
    /// `/etc/cella/release`.
    fn built(&self) -> Option<String>;
    /// The commit `system`, one of the host's generations, was built from,
    /// its `/etc/cella/release`.
    fn release_of(&self, system: &str) -> Option<String>;
    /// The names `system`'s Caddy serves, its `/etc/cella/names`: none
    /// where it has no such file.
    fn names(&self, system: &str) -> Result<BTreeSet<String>>;
    /// The host's own addresses, its global ones.
    fn addresses(&self) -> Result<BTreeSet<IpAddr>>;
    /// The addresses `system` gives its interfaces statically, its
    /// `/etc/cella/addresses`: none where it has no such file.
    fn addresses_of(&self, system: &str) -> Result<BTreeSet<IpAddr>>;
    /// The addresses `name` resolves to, A and AAAA, none where it does not.
    fn resolve(&self, name: &str) -> BTreeSet<IpAddr>;
    /// Builds the host with cella at `rev`, saying its system's store path.
    fn build(&self, rev: &str) -> Result<String>;
    /// Copies `system` to the host.
    fn copy(&self, system: &str) -> Result;
    /// Dumps the host's cluster by `system`'s own dump, keeping the newest
    /// `DUMPS`, and says the file.
    fn dump(&self, system: &str) -> Result<String>;
    /// Makes `system` the profile's next generation and switches to it.
    fn switch(&self, system: &str) -> Result;
    /// `cella smoke` on `url`.
    fn smoke(&self, url: &str) -> Result;
    /// Runs `command` where the deploy runs, once `release` is proven live
    /// at `urls`.
    fn after(&self, command: &str, release: &str, urls: &[String]) -> Result;
}

/// A deploy's terms: the release and the URLs proving it live, how long
/// and how often their apps are asked, and the command run once it is.
pub struct Deploy<'a> {
    pub rev: &'a str,
    pub urls: &'a [String],
    pub after: Option<&'a str>,
    pub patience: Duration,
    pub pause: Duration,
}

/// How often a switched host's apps are asked for the release.
const PAUSE: Duration = Duration::from_secs(3);

pub fn run(
    repo: &Repo,
    rev: &str,
    deploy: &Path,
    host: &str,
    urls: &[String],
    scope: bool,
    after: Option<&str>,
) -> Result {
    repo.checkout("deploying a release")?;
    release(
        &repo.root,
        &Ssh::new(repo, Some(deploy), host, scope),
        &Deploy {
            rev,
            urls,
            after,
            patience: PATIENCE,
            pause: PAUSE,
        },
    )
}

/// The host a follow keeps on main's newest release, the deployment that
/// builds it, and the command run after each switch proven live.
pub struct Follow<'a> {
    pub deploy: &'a Path,
    pub host: &'a str,
    pub urls: &'a [String],
    pub scope: bool,
    pub after: Option<&'a str>,
}

/// `cella release follow`: main and the verdicts read from the checkout,
/// or as `remote` holds them, fetched first.
pub fn follow(repo: &Repo, f: &Follow, remote: Option<&str>) -> Result {
    repo.checkout("following main's releases")?;
    let main = main(&repo.root, remote)?;
    pass(
        &repo.root,
        &Ssh::new(repo, Some(f.deploy), f.host, f.scope),
        &main,
        &Deploy {
            rev: "",
            urls: f.urls,
            after: f.after,
            patience: PATIENCE,
            pause: PAUSE,
        },
    )
}

/// Main as the checkout holds it, or as `remote` does, its verdicts and
/// main fetched first.
fn main(root: &Path, remote: Option<&str>) -> Result<String> {
    match remote {
        Some(remote) => {
            fetch(root, remote)?;
            git(root, &["fetch", "-q", remote, "main"])?;
            git(root, &["rev-parse", "--verify", "FETCH_HEAD^{commit}"])
        }
        None => Ok("main".to_owned()),
    }
}

/// One pass: the newest commit of `main` whose verdict is a pass deployed
/// where the host runs another commit, and nothing done where it runs that
/// one or where no commit of `main` has passed. The two are compared for
/// equality alone, so a commit a rewrite took off main is replaced as any
/// other is. `d.rev` is the newest's, whatever it was given.
pub fn pass(root: &Path, host: &dyn Host, main: &str, d: &Deploy) -> Result {
    let Some(newest) = newest_passed(root, main, 0)? else {
        say(
            "nothing to do",
            &format!("no commit of {main} has passed (cella release qualify)"),
        );
        return Ok(());
    };
    say("newest", &format!("{newest}, {main}'s newest release"));
    if let Some((commit, by)) = running(host, d.urls)
        && commit == newest
    {
        say("runs", &format!("{commit}, {by}"));
        say("nothing to do", "the host runs main's newest release");
        return Ok(());
    }
    release(
        root,
        host,
        &Deploy {
            rev: &newest,
            urls: d.urls,
            after: d.after,
            patience: d.patience,
            pause: d.pause,
        },
    )
}

fn say(step: &str, what: &str) {
    println!("{step:<22} {what}");
}

/// Deploys `d.rev` to `host`: exit 0 on a switch proven live or on nothing
/// to do, 1 on a refusal or a switch back. `d.after` runs after a switch
/// proven live alone, its failure said and the switch left standing.
pub fn release(root: &Path, host: &dyn Host, d: &Deploy) -> Result {
    let sha = git(
        root,
        &["rev-parse", "--verify", &format!("{}^{{commit}}", d.rev)],
    )?;
    match note(root, &sha)? {
        Some(text) if passed(&text) => say("release", &format!("{sha}, qualified")),
        Some(_) => {
            return Err(Fail::new(format!(
                "{sha}'s verdict is a failure, and only a passed commit is released (cella release verdict {sha})"
            )));
        }
        None => {
            return Err(Fail::new(format!(
                "no verdict is recorded against {sha}; qualify it first (cella release qualify)"
            )));
        }
    }
    match running(host, d.urls) {
        Some((commit, by)) => say("runs", &format!("{commit}, {by}")),
        None => say(
            "runs",
            "unknown: no app answers and the running system names no release",
        ),
    }
    let system = host.build(&sha)?;
    say("build", &system);
    let gens = host.generations()?;
    if system == gens.running {
        say("nothing to do", "the host runs this system");
        return Ok(());
    }
    if gens.switched_back().contains(system.as_str()) {
        say(
            "not tried again",
            "the host was switched back from this system; a new commit of cella or of the deployment is tried",
        );
        return Ok(());
    }
    if !resolved(host, &system, &gens.running)? {
        say(
            "waits",
            "on DNS: nothing is copied or switched, and the next run switches once every name resolves to the host",
        );
        return Ok(());
    }
    host.copy(&system)?;
    say("copy", &system);
    let file = host.dump(&system)?;
    say("dump", &file);
    let before = gens.running;
    let proven = host.switch(&system).and_then(|()| {
        say("switch", &system);
        prove(host, d, Some(&sha))
    });
    match proven {
        Ok(()) => {
            say("live", &format!("{sha} on {}", d.urls.join(", ")));
            if let Some(command) = d.after {
                match host.after(command, &sha, d.urls) {
                    Ok(()) => say("after", command),
                    Err(fail) => say(
                        "after FAILED",
                        &format!(
                            "{command}: {}; the switch stands",
                            fail.msg.unwrap_or_else(|| format!("exit {}", fail.code))
                        ),
                    ),
                }
            }
            Ok(())
        }
        Err(fail) => {
            let why = fail.msg.unwrap_or_else(|| "the switch failed".to_owned());
            say("FAIL", &why);
            host.switch(&before)?;
            say("switched back", &before);
            Err(Fail::new(format!(
                "{sha} was not proven live ({why}); the host is switched back to {before}, and this system is not tried again"
            )))
        }
    }
}

/// `cella release rollback`: the host reached by ssh, given no deployment,
/// since a rollback builds nothing.
pub fn roll_back(repo: &Repo, host: &str, urls: &[String], scope: bool) -> Result {
    repo.checkout("rolling back a release")?;
    rollback(
        &Ssh::new(repo, None, host, scope),
        &Deploy {
            rev: "",
            urls,
            after: None,
            patience: PATIENCE,
            pause: PAUSE,
        },
    )
}

/// Switches `host` back a generation, to `Generations::previous`, and
/// proves it live as a deploy proves a release, switching to what ran where
/// the proof fails, so the system it left is one switched back from either
/// way. Exit 0 on a switch proven live, 1 on a refusal or a switch back.
pub fn rollback(host: &dyn Host, d: &Deploy) -> Result {
    let gens = host.generations()?;
    match running(host, d.urls) {
        Some((commit, by)) => say("runs", &format!("{commit}, {by}")),
        None => say("runs", UNKNOWN),
    }
    let Some((n, system)) = gens.previous() else {
        return Err(Fail::new(
            "the host has no generation before its current one that it does not run and was not switched back from, so there is nothing to go back to; nothing is switched",
        ));
    };
    let sha = host.release_of(system);
    say(
        "back to",
        &format!(
            "generation {n}, {system}, {}",
            sha.as_deref().unwrap_or("naming no release")
        ),
    );
    let file = host.dump(&gens.running)?;
    say("dump", &file);
    let before = &gens.running;
    let proven = host.switch(system).and_then(|()| {
        say("switch", system);
        prove(host, d, sha.as_deref())
    });
    match proven {
        Ok(()) => {
            say(
                "live",
                &format!("generation {n}'s system on {}", d.urls.join(", ")),
            );
            Ok(())
        }
        Err(fail) => {
            let why = fail.msg.unwrap_or_else(|| "the switch failed".to_owned());
            say("FAIL", &why);
            host.switch(before)?;
            say("switched back", before);
            Err(Fail::new(format!(
                "generation {n}'s system was not proven live ({why}); the host is switched back to {before}"
            )))
        }
    }
}

/// What the host runs, read from what runs: the commit its app reports,
/// else the one its running system was built from.
pub fn running(host: &dyn Host, urls: &[String]) -> Option<(String, &'static str)> {
    urls.iter()
        .find_map(|url| host.reports(url))
        .map(|c| (c, "by its app"))
        .or_else(|| host.built().map(|c| (c, "by its running system")))
}

/// Whether every name `system` serves that `running` does not yet resolves
/// to the host, each saying where it does not; a name served already that
/// does not is said too, and holds nothing back.
fn resolved(host: &dyn Host, system: &str, running: &str) -> Result<bool> {
    let mut ready = true;
    for u in unresolved(host, system, running)? {
        say(
            if u.new { "waits" } else { "dns" },
            &format!(
                "{}{}",
                u.said,
                if u.new {
                    ""
                } else {
                    "; served already, it holds nothing back"
                }
            ),
        );
        ready &= !u.new;
    }
    Ok(ready)
}

/// A name `system` serves that does not resolve to the host alone: what it
/// resolves to, said, and whether the running system does not serve it yet.
struct Unresolved {
    said: String,
    new: bool,
}

fn unresolved(host: &dyn Host, system: &str, running: &str) -> Result<Vec<Unresolved>> {
    let names: BTreeSet<String> = host.names(system)?.iter().filter_map(|n| dns(n)).collect();
    if names.is_empty() {
        return Ok(Vec::new());
    }
    let served: BTreeSet<String> = host.names(running)?.iter().filter_map(|n| dns(n)).collect();
    // An address the switch gives the host counts as the host's before it
    // holds it, so a name resolving to it does not wait on the switch.
    let mut own = host.addresses()?;
    own.extend(host.addresses_of(system)?);
    let list = |a: &BTreeSet<IpAddr>| {
        a.iter()
            .map(IpAddr::to_string)
            .collect::<Vec<_>>()
            .join(", ")
    };
    Ok(names
        .iter()
        .filter_map(|name| {
            let at = host.resolve(name);
            if !at.is_empty() && at.is_subset(&own) {
                return None;
            }
            let said = if at.is_empty() {
                "nothing".to_owned()
            } else {
                list(&at)
            };
            Some(Unresolved {
                said: format!(
                    "{name} resolves to {said}, not only to the host's {}",
                    list(&own)
                ),
                new: !served.contains(name),
            })
        })
        .collect())
}

/// `cella release status`: what the host runs against main's newest
/// release, every line of it, or with `lag` one line only where the host
/// has been behind for `lag` hours or more.
pub fn status(repo: &Repo, f: &Follow, remote: Option<&str>, lag: Option<u64>) -> Result {
    repo.checkout("reading a host's release")?;
    let main = main(&repo.root, remote)?;
    let host = Ssh::new(repo, Some(f.deploy), f.host, f.scope);
    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs() as i64);
    let b = behind(&repo.root, &host, &main, f.urls)?;
    match lag {
        Some(hours) => {
            if let Some(line) = lagging(&host, f.host, &b, hours, now) {
                println!("{line}");
            }
        }
        None => {
            match &b.runs {
                Some((commit, by)) => say("runs", &format!("{commit}, {by}")),
                None => say("runs", UNKNOWN),
            }
            match (&b.newest, b.since) {
                (None, _) => say(
                    "newest",
                    &format!("none: no commit of {main} has passed (cella release qualify)"),
                ),
                (Some(newest), None) => {
                    say("newest", &format!("{newest}, {main}'s newest release"));
                    say("current", "the host runs main's newest release");
                }
                (Some(newest), Some(since)) => {
                    say("newest", &format!("{newest}, {main}'s newest release"));
                    say("behind", &format!("for {}", hours(now - since)));
                    for why in why(&host, newest, b.runs.is_some()) {
                        say("why", &why);
                    }
                }
            }
        }
    }
    Ok(())
}

const UNKNOWN: &str = "unknown: no app answers and the running system names no release";

/// What a host runs against main's newest release.
pub struct Behind {
    /// What the host runs, as a deploy reads it.
    pub runs: Option<(String, &'static str)>,
    /// The newest commit of main whose verdict is a pass.
    pub newest: Option<String>,
    /// Where the host runs another, since when it has been behind: the
    /// earliest of main's passes recorded after the verdict of what the
    /// host runs, else the newest's own, in seconds since the epoch.
    pub since: Option<i64>,
}

/// Reads what `host` runs against `main`'s newest release, deriving how
/// long it has been behind from the verdicts' times alone.
pub fn behind(root: &Path, host: &dyn Host, main: &str, urls: &[String]) -> Result<Behind> {
    let passes: Vec<(String, Option<i64>)> = verdicts(root, main, 0)?
        .into_iter()
        .filter(|(_, text)| passed(text))
        .map(|(sha, text)| (sha, recorded(&text)))
        .collect();
    let runs = running(host, urls);
    let Some((newest, newest_at)) = passes.first().cloned() else {
        return Ok(Behind {
            runs,
            newest: None,
            since: None,
        });
    };
    if runs.as_ref().is_some_and(|(c, _)| *c == newest) {
        return Ok(Behind {
            runs,
            newest: Some(newest),
            since: None,
        });
    }
    let ran_at = match &runs {
        Some((commit, _)) => note(root, commit).ok().flatten().and_then(|t| recorded(&t)),
        None => None,
    };
    let since = ran_at
        .and_then(|ran| {
            passes
                .iter()
                .filter_map(|(_, at)| *at)
                .filter(|at| *at > ran)
                .min()
        })
        .or(newest_at);
    Ok(Behind {
        runs,
        newest: Some(newest),
        since,
    })
}

/// The one line `--lag` prints, where the host has been behind main's
/// newest release for `lag` hours or more.
pub fn lagging(host: &dyn Host, name: &str, b: &Behind, lag: u64, now: i64) -> Option<String> {
    let (newest, since) = (b.newest.as_deref()?, b.since?);
    if now - since < lag as i64 * 3_600 {
        return None;
    }
    let runs = b
        .runs
        .as_ref()
        .map_or("an unknown commit", |(c, _)| c.as_str());
    Some(format!(
        "{name} runs {runs}, behind {newest}, main's newest release, for {}: {}",
        hours(now - since),
        why(host, newest, b.runs.is_some()).join("; ")
    ))
}

fn hours(seconds: i64) -> String {
    match seconds / 3_600 {
        1 => "1 hour".to_owned(),
        n => format!("{n} hours"),
    }
}

/// Why follow has not moved the host to `newest`, derived as it is said,
/// as a deploy would find it: what runs unknown, a system that does not
/// build, one the host was switched back from, or a name new to it that
/// does not resolve to the host; else that nothing derived holds it back.
fn why(host: &dyn Host, newest: &str, known: bool) -> Vec<String> {
    let mut why = Vec::new();
    if !known {
        why.push(format!("what the host runs is {UNKNOWN}"));
    }
    let system = match host.build(newest) {
        Ok(system) => system,
        Err(fail) => {
            let msg = fail.msg.unwrap_or_default();
            why.push(format!(
                "its system does not build: {}",
                msg.lines().next().unwrap_or("the build failed")
            ));
            return why;
        }
    };
    let gens = match host.generations() {
        Ok(gens) => gens,
        Err(fail) => {
            why.push(format!(
                "the host's generations do not read: {}",
                fail.msg.unwrap_or_default().lines().next().unwrap_or("")
            ));
            return why;
        }
    };
    if system == gens.running {
        why.push(
            "the host runs its system, yet neither its app nor its running system says the release"
                .to_owned(),
        );
    } else if gens.switched_back().contains(system.as_str()) {
        why.push(format!(
            "the host was switched back from its system {system}, which follow does not try again; a new commit of cella or of the deployment is tried"
        ));
    } else {
        match unresolved(host, &system, &gens.running) {
            Ok(names) => {
                for u in names.into_iter().filter(|u| u.new) {
                    why.push(format!("follow waits on DNS: {}", u.said));
                }
            }
            Err(fail) => why.push(format!(
                "its names do not read: {}",
                fail.msg.unwrap_or_default()
            )),
        }
    }
    if why.is_empty() {
        why.push(
            "nothing derived holds it back: follow has not run since, or its last pass failed before it switched"
                .to_owned(),
        );
    }
    why
}

/// The DNS name a Caddy site address names: its scheme, port and path left
/// off, and none for an address, a wildcard or a bare port.
fn dns(site: &str) -> Option<String> {
    let s = site.trim();
    let s = s.split_once("://").map_or(s, |(_, rest)| rest);
    let s = s.split(['/', ':']).next()?.trim_end_matches('.');
    (s.contains('.')
        && !s.contains('*')
        && s.parse::<IpAddr>().is_err()
        && s.chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.'))
    .then(|| s.to_ascii_lowercase())
}

/// Each URL's app answering the release, asked again while its servers
/// start, then `cella smoke` on each once; `cella smoke` alone where the
/// system names no release.
fn prove(host: &dyn Host, d: &Deploy, sha: Option<&str>) -> Result {
    let Some(sha) = sha else {
        say(
            "runs",
            "unknown: the system names no release, so cella smoke alone proves it",
        );
        return d.urls.iter().try_for_each(|url| host.smoke(url));
    };
    for url in d.urls {
        let start = Instant::now();
        loop {
            let said = host.reports(url);
            if said.as_deref() == Some(sha) {
                break;
            }
            if start.elapsed() >= d.patience {
                return Err(Fail::new(match said {
                    Some(other) => format!(
                        "{url}/_cella/release answers {other}, not {sha}, after {}s",
                        d.patience.as_secs()
                    ),
                    None => format!(
                        "{url}/_cella/release did not answer in {}s",
                        d.patience.as_secs()
                    ),
                }));
            }
            sleep(d.pause);
        }
        say("runs", &format!("{sha} at {url}"));
    }
    for url in d.urls {
        host.smoke(url)?;
    }
    Ok(())
}

/// What the host prints of its system profile, for `Generations::parse`.
const READ: &str = r#"cd /nix/var/nix/profiles && for l in system-*-link; do echo "$l $(readlink -f "$l")"; done; echo "profile $(readlink system)"; echo "running $(readlink -f /run/current-system)""#;

/// The host reached by ssh as root, built from the deployment's flake,
/// which a rollback, building nothing, is not given.
struct Ssh<'a> {
    repo: &'a Repo,
    deploy: Option<&'a Path>,
    host: &'a str,
    scope: bool,
    agent: Agent,
}

impl<'a> Ssh<'a> {
    fn new(repo: &'a Repo, deploy: Option<&'a Path>, host: &'a str, scope: bool) -> Self {
        Self {
            repo,
            deploy,
            host,
            scope,
            agent: Agent::config_builder()
                .http_status_as_error(false)
                .timeout_global(Some(Duration::from_secs(10)))
                .build()
                .new_agent(),
        }
    }

    fn ssh(&self, script: &str) -> Command {
        let mut cmd = via("ssh");
        cmd.args(["-o", "BatchMode=yes", self.host, script]);
        cmd
    }

    /// `system`'s `/etc/cella/<name>`, empty where it has none. A store path
    /// holds the same wherever it is: the system built here is read here,
    /// the one the host runs on the host.
    fn etc(&self, system: &str, name: &str) -> Result<String> {
        let file = format!("{system}/etc/cella/{name}");
        if Path::new(system).exists() {
            Ok(std::fs::read_to_string(&file).unwrap_or_default())
        } else {
            Steps::read(&mut self.ssh(&format!("cat {file} 2>/dev/null || true")))
        }
    }
}

impl Host for Ssh<'_> {
    fn generations(&self) -> Result<Generations> {
        Generations::parse(&Steps::read(&mut self.ssh(READ))?)
    }

    fn reports(&self, url: &str) -> Option<String> {
        let at = format!("{}/_cella/release", url.trim_end_matches('/'));
        let answer = self.agent.get(&at).call().ok()?;
        if answer.status().as_u16() != 200 {
            return None;
        }
        commit(&answer.into_body().read_to_string().ok()?)
    }

    fn built(&self) -> Option<String> {
        self.release_of("/run/current-system")
    }

    fn release_of(&self, system: &str) -> Option<String> {
        let out = self
            .ssh(&format!("cat {system}/etc/cella/release"))
            .output()
            .ok()?;
        out.status
            .success()
            .then(|| commit(&String::from_utf8_lossy(&out.stdout)))
            .flatten()
    }

    fn names(&self, system: &str) -> Result<BTreeSet<String>> {
        Ok(self
            .etc(system, "names")?
            .split_whitespace()
            .map(str::to_owned)
            .collect())
    }

    fn addresses(&self) -> Result<BTreeSet<IpAddr>> {
        let text = Steps::read(&mut self.ssh("ip -o addr show scope global"))?;
        Ok(text
            .lines()
            .filter_map(|l| {
                let mut words = l.split_whitespace();
                words.find(|w| *w == "inet" || *w == "inet6")?;
                words.next()?.split('/').next()?.parse().ok()
            })
            .collect())
    }

    fn addresses_of(&self, system: &str) -> Result<BTreeSet<IpAddr>> {
        Ok(self
            .etc(system, "addresses")?
            .split_whitespace()
            .filter_map(|a| a.parse().ok())
            .collect())
    }

    fn resolve(&self, name: &str) -> BTreeSet<IpAddr> {
        (name, 443)
            .to_socket_addrs()
            .map(|a| a.map(|a| a.ip()).collect())
            .unwrap_or_default()
    }

    fn build(&self, rev: &str) -> Result<String> {
        let Some(deploy) = self.deploy else {
            return Err(Fail::new("no deployment is given to build the host from"));
        };
        let changed = git(deploy, &["status", "--porcelain"])?;
        if !changed.is_empty() {
            return Err(Fail::new(format!(
                "the deployment at {} has changes, and a deploy builds a commit; commit or drop them:\n{changed}",
                deploy.display()
            )));
        }
        let flake = format!(
            "{}#nixosConfigurations.\"{}\".config.system.build.toplevel",
            deploy.display(),
            self.host
        );
        let cella = format!("git+file://{}?rev={rev}", self.repo.root.display());
        Steps::read(Command::new("nix").args([
            "build",
            "--no-link",
            "--print-out-paths",
            &flake,
            "--override-input",
            "cella",
            &cella,
        ]))
    }

    fn copy(&self, system: &str) -> Result {
        Steps::read(via("nix").args(["copy", "--to", &format!("ssh://{}", self.host), system]))
            .map(|_| ())
    }

    fn dump(&self, system: &str) -> Result<String> {
        let script = format!(
            r#"set -e; test -x {system}/etc/cella/dump || {{ echo "{system} has no /etc/cella/dump: its cella predates cella release deploy" >&2; exit 1; }}; f=/root/pre-deploy-$(date -u +%Y-%m-%dT%H%M%SZ).sql.zst; {system}/etc/cella/dump "$f"; ls -1t /root/pre-deploy-*.sql.zst | tail -n +{} | xargs -r rm -f --; echo "$f""#,
            DUMPS + 1
        );
        Steps::read(&mut self.ssh(&script))
    }

    fn switch(&self, system: &str) -> Result {
        Steps::read(&mut self.ssh(&format!(
            "nix-env -p /nix/var/nix/profiles/system --set {system} && {system}/bin/switch-to-configuration switch"
        )))
        .map(|_| ())
    }

    fn smoke(&self, url: &str) -> Result {
        let mut cmd = self.repo.node("smoke.mjs");
        cmd.arg(url);
        if self.scope {
            cmd.arg("--scope");
        }
        Steps::exec(&mut cmd).map_err(|f| {
            Fail::new(
                f.msg
                    .unwrap_or_else(|| format!("cella smoke on {url} failed, exit {}", f.code)),
            )
        })
    }

    fn after(&self, command: &str, release: &str, urls: &[String]) -> Result {
        Steps::exec(
            Command::new("sh")
                .args(["-c", command])
                .env("CELLA_RELEASE", release)
                .env("CELLA_RELEASE_HOST", self.host)
                .env("CELLA_RELEASE_URLS", urls.join(" ")),
        )
    }
}

/// A commit as an app or a system says it: one word on its first line,
/// never a page.
fn commit(text: &str) -> Option<String> {
    let word = text.lines().next()?.trim();
    (!word.is_empty()
        && word.len() <= 64
        && !word.contains(char::is_whitespace)
        && !word.contains('<'))
    .then(|| word.to_owned())
}

/// A program the host is reached by, ssh and the copy over it, as the path
/// finds it; a test's stand-in host puts its own ssh first (`standin`).
fn via(program: &str) -> Command {
    #[cfg(test)]
    if let Some(cmd) = standin::via(program) {
        return cmd;
    }
    Command::new(program)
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
        Deploy, Generations, Host, behind, commit, dns, git, lagging, pass, release, rollback,
        running,
    };
    use crate::release::{NOTES, epoch, passed};
    use crate::run::{Fail, Result};
    use std::cell::{Cell, RefCell};
    use std::collections::{BTreeMap, BTreeSet};
    use std::fs;
    use std::net::IpAddr;
    use std::path::{Path, PathBuf};
    use std::time::Duration;

    /// A host standing in for a real one: each system is `/nix/store/<rev>`,
    /// and its app, once switched to, reports the system's commit where
    /// `live`, and nothing otherwise.
    struct Fake {
        gens: RefCell<Generations>,
        app: RefCell<Option<String>>,
        live: bool,
        builds: Cell<u32>,
        steps: RefCell<Vec<String>>,
        /// The names each system serves, by its commit.
        serves: BTreeMap<String, Vec<String>>,
        /// The addresses each system gives its interfaces statically, by
        /// its commit.
        declares: BTreeMap<String, Vec<String>>,
        /// What each name resolves to.
        records: RefCell<BTreeMap<String, BTreeSet<IpAddr>>>,
        /// Whether the command run after a proven switch fails.
        after_fails: bool,
        /// A commit whose app never answers, even switched back to.
        dead: Option<String>,
    }

    impl Fake {
        fn on(rev: &str, live: bool) -> Self {
            Self {
                gens: RefCell::new(Generations {
                    list: vec![(1, system(rev))],
                    current: 1,
                    running: system(rev),
                }),
                app: RefCell::new(Some(rev.to_owned())),
                live,
                builds: Cell::new(0),
                steps: RefCell::new(Vec::new()),
                serves: BTreeMap::new(),
                declares: BTreeMap::new(),
                records: RefCell::new(BTreeMap::new()),
                after_fails: false,
                dead: None,
            }
        }

        fn step(&self, s: String) {
            self.steps.borrow_mut().push(s);
        }

        fn record(&self, name: &str, at: &[&str]) {
            self.records.borrow_mut().insert(
                name.to_owned(),
                at.iter().map(|a| a.parse().unwrap()).collect(),
            );
        }
    }

    fn system(rev: &str) -> String {
        format!("/nix/store/{rev}")
    }

    impl Host for Fake {
        fn generations(&self) -> Result<Generations> {
            Ok(self.gens.borrow().clone())
        }
        fn reports(&self, _: &str) -> Option<String> {
            self.app.borrow().clone()
        }
        fn built(&self) -> Option<String> {
            self.gens
                .borrow()
                .running
                .strip_prefix("/nix/store/")
                .map(str::to_owned)
        }
        fn release_of(&self, system: &str) -> Option<String> {
            system.strip_prefix("/nix/store/").map(str::to_owned)
        }
        fn names(&self, system: &str) -> Result<BTreeSet<String>> {
            let rev = system.strip_prefix("/nix/store/").unwrap();
            Ok(self
                .serves
                .get(rev)
                .into_iter()
                .flatten()
                .cloned()
                .collect())
        }
        fn addresses(&self) -> Result<BTreeSet<IpAddr>> {
            Ok(["203.0.113.7", "2001:db8::7"]
                .iter()
                .map(|a| a.parse().unwrap())
                .collect())
        }
        fn addresses_of(&self, system: &str) -> Result<BTreeSet<IpAddr>> {
            let rev = system.strip_prefix("/nix/store/").unwrap();
            Ok(self
                .declares
                .get(rev)
                .into_iter()
                .flatten()
                .map(|a| a.parse().unwrap())
                .collect())
        }
        fn resolve(&self, name: &str) -> BTreeSet<IpAddr> {
            self.records.borrow().get(name).cloned().unwrap_or_default()
        }
        fn build(&self, rev: &str) -> Result<String> {
            self.builds.set(self.builds.get() + 1);
            Ok(system(rev))
        }
        fn copy(&self, system: &str) -> Result {
            self.step(format!("copy {system}"));
            Ok(())
        }
        fn dump(&self, _: &str) -> Result<String> {
            self.step("dump".into());
            Ok("/root/pre-deploy-2026-12-19T000000Z.sql.zst".into())
        }
        fn switch(&self, to: &str) -> Result {
            self.step(format!("switch {to}"));
            let mut gens = self.gens.borrow_mut();
            let next = gens.list.last().map_or(1, |(n, _)| n + 1);
            gens.list.push((next, to.to_owned()));
            gens.current = next;
            gens.running = to.to_owned();
            let rev = to.strip_prefix("/nix/store/").unwrap().to_owned();
            // A switch back runs what ran, whose app answers again.
            let back = gens.list.len() > 2 && gens.list[gens.list.len() - 3].1 == to;
            *self.app.borrow_mut() =
                ((self.live || back) && self.dead.as_deref() != Some(rev.as_str())).then_some(rev);
            Ok(())
        }
        fn smoke(&self, url: &str) -> Result {
            self.step(format!("smoke {url}"));
            Ok(())
        }
        fn after(&self, command: &str, release: &str, urls: &[String]) -> Result {
            self.step(format!("after {command} {release} {}", urls.join(" ")));
            if self.after_fails {
                return Err(Fail::new("the check found nothing to read"));
            }
            Ok(())
        }
    }

    fn scratch(name: &str) -> PathBuf {
        let root = std::env::temp_dir().join(format!("cella-deploy-{name}-{}", std::process::id()));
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

    fn commit_file(root: &Path, file: &str) -> String {
        fs::write(root.join(file), file).unwrap();
        git(root, &["add", "."]).unwrap();
        git(root, &["commit", "-q", "-m", file]).unwrap();
        git(root, &["rev-parse", "HEAD"]).unwrap()
    }

    fn verdict(root: &Path, sha: &str, verdict: &str) {
        verdict_at(root, sha, verdict, "2026-12-19T00:00:00Z");
    }

    fn verdict_at(root: &Path, sha: &str, verdict: &str, at: &str) {
        let text = format!("verdict: {verdict}\nat: {at}\n");
        assert_eq!(passed(&text), verdict == "pass");
        git(
            root,
            &["notes", "--ref", NOTES, "add", "-f", "-m", &text, sha],
        )
        .unwrap();
    }

    fn urls() -> Vec<String> {
        vec!["https://demo.cella.coop".to_owned()]
    }

    fn deploy<'a>(rev: &'a str, urls: &'a [String]) -> Deploy<'a> {
        Deploy {
            rev,
            urls,
            after: None,
            patience: Duration::ZERO,
            pause: Duration::ZERO,
        }
    }

    /// The checkout as it was: a deploy writes nothing into it, no state
    /// directory among it.
    fn untouched(root: &Path) {
        assert_eq!(
            git(root, &["status", "--porcelain", "--ignored"]).unwrap(),
            ""
        );
    }

    #[test]
    fn a_qualified_release_is_switched_to_and_proven_live() {
        let root = scratch("live");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let host = Fake::on(&a, true);
        let urls = urls();
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        let gens = host.gens.borrow();
        assert_eq!(gens.running, system(&b));
        assert_eq!(gens.list, vec![(1, system(&a)), (2, system(&b))]);
        assert_eq!(
            *host.steps.borrow(),
            vec![
                format!("copy {}", system(&b)),
                "dump".to_owned(),
                format!("switch {}", system(&b)),
                "smoke https://demo.cella.coop".to_owned(),
            ],
            "the cluster is dumped before the switch, and smoked once after"
        );
        drop(gens);
        // A second run finds the host running it, and does nothing.
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert_eq!(host.steps.borrow().len(), 4);
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_failed_proof_switches_back_a_generation_and_is_not_tried_again() {
        let root = scratch("back");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let host = Fake::on(&a, false);
        let urls = urls();
        let fail = release(&root, &host, &deploy(&b, &urls)).unwrap_err();
        assert_eq!(fail.code, 1);
        let msg = fail.msg.unwrap();
        assert!(
            msg.contains("did not answer") && msg.contains("switched back"),
            "{msg}"
        );
        let gens = host.gens.borrow().clone();
        assert_eq!(gens.running, system(&a), "the host runs what it ran");
        assert_eq!(
            gens.list,
            vec![(1, system(&a)), (2, system(&b)), (3, system(&a))]
        );
        assert!(gens.switched_back().contains(system(&b).as_str()));
        assert!(
            !host.steps.borrow().iter().any(|s| s.starts_with("smoke")),
            "a host whose app does not say the release is not smoked"
        );
        // Tried again, it is passed over, read from the generations alone.
        let steps = host.steps.borrow().len();
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert_eq!(
            host.steps.borrow().len(),
            steps,
            "nothing copied, dumped or switched"
        );
        assert_eq!(*host.gens.borrow(), gens);
        // A new commit is a new system, and tried.
        let c = commit_file(&root, "c");
        verdict(&root, &c, "pass");
        assert!(release(&root, &host, &deploy(&c, &urls)).is_err());
        assert_eq!(host.gens.borrow().list.len(), 5);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_unqualified_commit_is_refused_before_anything_is_built() {
        let root = scratch("unqualified");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        let host = Fake::on(&a, true);
        let urls = urls();
        let msg = release(&root, &host, &deploy(&b, &urls))
            .unwrap_err()
            .msg
            .unwrap();
        assert!(msg.contains("no verdict is recorded"), "{msg}");
        verdict(&root, &b, "fail");
        let msg = release(&root, &host, &deploy(&b, &urls))
            .unwrap_err()
            .msg
            .unwrap();
        assert!(msg.contains("verdict is a failure"), "{msg}");
        assert_eq!(host.builds.get(), 0);
        assert!(host.steps.borrow().is_empty());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn what_runs_is_read_from_the_app_else_the_running_system() {
        let host = Fake::on("abc", true);
        *host.app.borrow_mut() = Some("def".into());
        assert_eq!(running(&host, &urls()), Some(("def".into(), "by its app")));
        *host.app.borrow_mut() = None;
        assert_eq!(
            running(&host, &urls()),
            Some(("abc".into(), "by its running system"))
        );
        assert_eq!(commit("0123abc\n"), Some("0123abc".into()));
        assert_eq!(
            commit("<!doctype html>\n<html>"),
            None,
            "a page is no commit"
        );
        assert_eq!(commit(""), None);
    }

    #[test]
    fn a_system_was_switched_back_from_by_its_generations_alone() {
        let read = "system-3-link /nix/store/c\nsystem-1-link /nix/store/a\nsystem-2-link /nix/store/b\nprofile system-2-link\nrunning /nix/store/b\n";
        let gens = Generations::parse(read).unwrap();
        assert_eq!(gens.list[0], (1, "/nix/store/a".into()));
        assert_eq!(gens.current, 2);
        // Generation 3 stands above the current one, as --rollback leaves it.
        assert_eq!(
            gens.switched_back().into_iter().collect::<Vec<_>>(),
            vec!["/nix/store/c"]
        );
        let gens = Generations {
            list: vec![
                (1, "a".into()),
                (2, "b".into()),
                (3, "a".into()),
                (4, "c".into()),
                (5, "c".into()),
            ],
            current: 5,
            running: "c".into(),
        };
        assert_eq!(
            gens.switched_back().into_iter().collect::<Vec<_>>(),
            vec!["b"]
        );
        assert!(Generations::parse("system-1-link /nix/store/a\n").is_err());
    }

    #[test]
    fn a_rollback_goes_back_to_the_newest_system_neither_run_nor_switched_back_from() {
        let gens = |list: &[&str], current: u32| Generations {
            list: (1..).zip(list.iter().map(|s| (*s).to_owned())).collect(),
            current,
            running: list[current as usize - 1].to_owned(),
        };
        let previous = |g: &Generations| g.previous().map(|(n, _)| *n);
        assert_eq!(previous(&gens(&["a", "b"], 2)), Some(1));
        // b was switched back from, and a runs: c goes on to a.
        assert_eq!(previous(&gens(&["x", "a", "b", "a", "c"], 5)), Some(4));
        // After a deploy's switch back the host runs the last system proven
        // live, and there is nothing to go back to.
        assert_eq!(previous(&gens(&["a", "b", "a"], 3)), None);
        // Nor where an older generation proven live stands before it: c
        // failed and b was switched back to, so a is not gone back to.
        assert_eq!(previous(&gens(&["a", "b", "c", "b"], 4)), None);
        // A rollback leaves the same generations, so a second one refuses.
        assert_eq!(previous(&gens(&["x", "a", "b", "a"], 4)), None);
        assert_eq!(previous(&gens(&["a"], 1)), None);
        // Below a --rollback, the generations above the current are not
        // gone back to.
        assert_eq!(previous(&gens(&["a", "b", "c"], 2)), Some(1));
    }

    /// The tags of the checkout: a release writes none.
    fn tags(root: &Path) -> String {
        git(root, &["for-each-ref", "refs/tags"]).unwrap()
    }

    #[test]
    fn a_rollback_switches_back_a_generation_proven_live_and_no_deploy_undoes_it() {
        let root = scratch("rollback");
        let a = commit_file(&root, "a");
        verdict(&root, &a, "pass");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let host = Fake::on(&a, true);
        let urls = urls();
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        host.steps.borrow_mut().clear();
        rollback(&host, &deploy("", &urls)).unwrap();
        assert_eq!(
            host.gens.borrow().list,
            vec![(1, system(&a)), (2, system(&b)), (3, system(&a))],
            "the host is on its previous generation's system, as the profile's next"
        );
        assert_eq!(host.gens.borrow().running, system(&a));
        assert_eq!(host.app.borrow().as_deref(), Some(a.as_str()));
        assert_eq!(
            *host.steps.borrow(),
            vec![
                "dump".to_owned(),
                format!("switch {}", system(&a)),
                "smoke https://demo.cella.coop".to_owned(),
            ],
            "the cluster is dumped before the switch, and smoked once after"
        );
        // The system it left is one switched back from: neither a deploy
        // nor follow tries it again.
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        pass(&root, &host, "main", &deploy("", &urls)).unwrap();
        assert_eq!(host.steps.borrow().len(), 3);
        assert_eq!(host.builds.get(), 3);
        // Nothing is left to go back to, and nothing is switched.
        let fail = rollback(&host, &deploy("", &urls)).unwrap_err();
        assert_eq!(fail.code, 1);
        assert!(fail.msg.unwrap().contains("nothing to go back to"));
        assert_eq!(host.steps.borrow().len(), 3);
        untouched(&root);
        assert_eq!(tags(&root), "", "a release writes no tag");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_rollback_not_proven_live_switches_to_what_ran() {
        let root = scratch("rollback-back");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let mut host = Fake::on(&a, true);
        host.dead = Some(a.clone());
        let urls = urls();
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        let fail = rollback(&host, &deploy("", &urls)).unwrap_err();
        assert_eq!(fail.code, 1);
        let msg = fail.msg.unwrap();
        assert!(
            msg.contains("did not answer") && msg.contains("switched back"),
            "{msg}"
        );
        let gens = host.gens.borrow();
        assert_eq!(gens.running, system(&b), "the host runs what it ran");
        assert_eq!(
            gens.list,
            vec![
                (1, system(&a)),
                (2, system(&b)),
                (3, system(&a)),
                (4, system(&b))
            ]
        );
        assert_eq!(host.app.borrow().as_deref(), Some(b.as_str()));
        drop(gens);
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_deploy_waits_until_every_new_name_resolves_to_the_host() {
        let root = scratch("dns");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let mut host = Fake::on(&a, true);
        host.serves.insert(a.clone(), vec!["cella.coop".into()]);
        host.serves.insert(
            b.clone(),
            vec!["cella.coop".into(), "demo.cella.coop".into()],
        );
        host.record("cella.coop", &["203.0.113.7"]);
        let urls = urls();
        let before = host.gens.borrow().clone();
        // demo.cella.coop is new to b and resolves to nothing, then to an
        // address not the host's alone: each run waits, exits 0 and does
        // nothing, the pair never switched to nor back from.
        for at in [&[][..], &["198.51.100.1"], &["203.0.113.7", "198.51.100.1"]] {
            host.record("demo.cella.coop", at);
            release(&root, &host, &deploy(&b, &urls)).unwrap();
            assert!(
                host.steps.borrow().is_empty(),
                "nothing copied, dumped or switched"
            );
            assert_eq!(*host.gens.borrow(), before);
            assert!(before.switched_back().is_empty());
        }
        untouched(&root);
        // Once it resolves to the host, A and AAAA, the next run switches.
        host.record("demo.cella.coop", &["203.0.113.7", "2001:db8::7"]);
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert_eq!(host.gens.borrow().running, system(&b));
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn an_address_the_new_system_declares_counts_as_the_host_s_before_it_holds_it() {
        let root = scratch("declared");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let mut host = Fake::on(&a, true);
        host.serves.insert(b.clone(), vec!["cella.coop".into()]);
        // The host holds 203.0.113.7 and 2001:db8::7; cella.coop's AAAA
        // names 2001:db8::8, which the running system does not give it.
        host.record("cella.coop", &["203.0.113.7", "2001:db8::8"]);
        let urls = urls();
        let before = host.gens.borrow().clone();
        // Only the running system declares it, whose addresses are read
        // from the host alone: the deploy waits, switching nothing.
        host.declares.insert(a.clone(), vec!["2001:db8::8".into()]);
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert!(host.steps.borrow().is_empty());
        assert_eq!(*host.gens.borrow(), before);
        // The new system declares it: it counts as the host's, and the
        // deploy switches to the system that gives it.
        host.declares
            .insert(b.clone(), vec!["203.0.113.7".into(), "2001:db8::8".into()]);
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert_eq!(host.gens.borrow().running, system(&b));
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_name_served_already_that_stops_resolving_holds_nothing_back() {
        let root = scratch("served");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let mut host = Fake::on(&a, true);
        for rev in [&a, &b] {
            host.serves
                .insert(rev.clone(), vec!["app.cella.coop".into(), ":80".into()]);
        }
        let urls = urls();
        release(&root, &host, &deploy(&b, &urls)).unwrap();
        assert_eq!(host.gens.borrow().running, system(&b));
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_site_address_names_its_dns_name_alone() {
        assert_eq!(dns("Demo.Cella.coop"), Some("demo.cella.coop".into()));
        assert_eq!(dns("https://cella.coop:443/x"), Some("cella.coop".into()));
        assert_eq!(dns("http://www.cella.coop"), Some("www.cella.coop".into()));
        for none in [
            ":80",
            "localhost",
            "*.cella.coop",
            "203.0.113.7",
            "[2001:db8::7]",
            "",
        ] {
            assert_eq!(dns(none), None, "{none}");
        }
    }

    #[test]
    fn a_follow_deploys_main_s_newest_release_where_the_host_runs_another() {
        let root = scratch("follow");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        let c = commit_file(&root, "c");
        verdict(&root, &a, "pass");
        verdict(&root, &b, "pass");
        verdict(&root, &c, "fail");
        // A pass off main is no release of it.
        git(&root, &["checkout", "-q", "-b", "side"]).unwrap();
        let side = commit_file(&root, "side");
        verdict(&root, &side, "pass");
        git(&root, &["checkout", "-q", "main"]).unwrap();
        let host = Fake::on(&a, true);
        let urls = urls();
        pass(&root, &host, "main", &deploy("", &urls)).unwrap();
        assert_eq!(host.gens.borrow().running, system(&b));
        assert_eq!(host.builds.get(), 1);
        // A second pass finds the host on it, and builds nothing.
        let steps = host.steps.borrow().len();
        pass(&root, &host, "main", &deploy("", &urls)).unwrap();
        assert_eq!(host.builds.get(), 1, "nothing built");
        assert_eq!(host.steps.borrow().len(), steps, "nothing switched");
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_follow_moves_a_host_off_a_commit_main_no_longer_holds() {
        let root = scratch("rewritten");
        let a = commit_file(&root, "a");
        // The commit the host runs, taken off main by a rewrite: it keeps
        // its passing verdict, and no ancestry is asked of it.
        let gone = commit_file(&root, "gone");
        verdict(&root, &gone, "pass");
        git(&root, &["reset", "-q", "--hard", &a]).unwrap();
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let host = Fake::on(&gone, true);
        let urls = urls();
        pass(&root, &host, "main", &deploy("", &urls)).unwrap();
        assert_eq!(host.gens.borrow().running, system(&b));
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_follow_with_no_release_on_main_does_nothing() {
        let root = scratch("unreleased");
        let a = commit_file(&root, "a");
        verdict(&root, &a, "fail");
        let host = Fake::on("74b70ce7", true);
        let urls = urls();
        pass(&root, &host, "main", &deploy("", &urls)).unwrap();
        assert_eq!(host.builds.get(), 0);
        assert!(host.steps.borrow().is_empty());
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    fn afters(host: &Fake) -> Vec<String> {
        host.steps
            .borrow()
            .iter()
            .filter(|s| s.starts_with("after "))
            .cloned()
            .collect()
    }

    #[test]
    fn after_runs_once_after_a_switch_proven_live_and_never_otherwise() {
        let root = scratch("after");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let urls = urls();
        let qa = Deploy {
            after: Some("qa"),
            ..deploy(&b, &urls)
        };
        // A switch proven live runs it once, after the smoke, with the
        // release and each URL.
        let host = Fake::on(&a, true);
        release(&root, &host, &qa).unwrap();
        assert_eq!(
            host.steps.borrow().last().unwrap(),
            &format!("after qa {b} https://demo.cella.coop")
        );
        // Nothing to do runs nothing.
        release(&root, &host, &qa).unwrap();
        assert_eq!(afters(&host).len(), 1);
        // A switch back runs nothing, nor does the pass over that follows.
        let host = Fake::on(&a, false);
        assert!(release(&root, &host, &qa).is_err());
        release(&root, &host, &qa).unwrap();
        assert!(afters(&host).is_empty());
        // A wait on DNS runs nothing.
        let mut host = Fake::on(&a, true);
        host.serves
            .insert(b.clone(), vec!["demo.cella.coop".into()]);
        release(&root, &host, &qa).unwrap();
        assert!(host.steps.borrow().is_empty());
        // A follow runs it after the pass that switches, and not again on
        // the next, which finds the host on the release.
        let host = Fake::on(&a, true);
        let follow = Deploy {
            after: Some("qa"),
            ..deploy("", &urls)
        };
        pass(&root, &host, "main", &follow).unwrap();
        pass(&root, &host, "main", &follow).unwrap();
        assert_eq!(
            afters(&host),
            vec![format!("after qa {b} https://demo.cella.coop")]
        );
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn a_failed_after_leaves_the_switch_standing() {
        let root = scratch("after-fails");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        verdict(&root, &b, "pass");
        let urls = urls();
        let mut host = Fake::on(&a, true);
        host.after_fails = true;
        let qa = Deploy {
            after: Some("qa"),
            ..deploy(&b, &urls)
        };
        release(&root, &host, &qa).unwrap();
        let gens = host.gens.borrow();
        assert_eq!(gens.running, system(&b), "the host runs the release");
        assert_eq!(gens.list.len(), 2, "nothing switched back");
        assert!(gens.switched_back().is_empty());
        drop(gens);
        assert_eq!(afters(&host).len(), 1);
        let _ = fs::remove_dir_all(&root);
    }

    fn at(time: &str) -> i64 {
        epoch(time).unwrap()
    }

    #[test]
    fn status_says_a_host_a_day_behind_main_s_newest_release_and_why() {
        let root = scratch("lag");
        let a = commit_file(&root, "a");
        let b = commit_file(&root, "b");
        let c = commit_file(&root, "c");
        let d = commit_file(&root, "d");
        verdict_at(&root, &a, "pass", "2026-12-17T00:00:00Z");
        // b is the first release after what runs: the host is behind since
        // it, not since c, main's newest.
        verdict_at(&root, &b, "pass", "2026-12-18T00:00:00Z");
        verdict_at(&root, &c, "pass", "2026-12-18T20:00:00Z");
        verdict_at(&root, &d, "fail", "2026-12-18T22:00:00Z");
        let mut host = Fake::on(&a, true);
        let urls = urls();
        let read = |host: &Fake| behind(&root, host, "main", &urls).unwrap();
        let b0 = read(&host);
        assert_eq!(b0.newest.as_deref(), Some(c.as_str()));
        assert_eq!(b0.since, Some(at("2026-12-18T00:00:00Z")));
        assert_eq!(
            lagging(&host, "production", &b0, 24, at("2026-12-18T23:59:59Z")),
            None,
            "none before 24 hours"
        );
        assert_eq!(host.builds.get(), 0, "nothing built before the line is due");
        let line = lagging(&host, "production", &b0, 24, at("2026-12-19T00:00:00Z"))
            .expect("a line at 24 hours");
        assert!(
            line.starts_with(&format!("production runs {a}, behind {c}")),
            "{line}"
        );
        assert!(line.contains("for 24 hours"), "{line}");
        assert!(line.contains("nothing derived holds it back"), "{line}");
        assert!(host.steps.borrow().is_empty(), "nothing copied or switched");

        // A name new to c's system that does not resolve is named.
        host.serves
            .insert(c.clone(), vec!["demo.cella.coop".into()]);
        let line = lagging(&host, "production", &b0, 24, at("2026-12-20T00:00:00Z")).unwrap();
        assert!(line.contains("for 48 hours"), "{line}");
        assert!(
            line.contains("follow waits on DNS: demo.cella.coop resolves to nothing"),
            "{line}"
        );

        // A system the host was switched back from is named.
        host.gens.borrow_mut().list = vec![(1, system(&a)), (2, system(&c)), (3, system(&a))];
        host.gens.borrow_mut().current = 3;
        let line = lagging(&host, "production", &b0, 24, at("2026-12-20T00:00:00Z")).unwrap();
        assert!(line.contains("switched back from its system"), "{line}");
        assert!(!line.contains("DNS"), "{line}");

        // What runs unknown is behind since main's newest, and said.
        *host.app.borrow_mut() = None;
        host.gens.borrow_mut().running = "/run/unnamed".to_owned();
        let unknown = read(&host);
        assert_eq!(unknown.runs, None);
        assert_eq!(unknown.since, Some(at("2026-12-18T20:00:00Z")));
        let line = lagging(
            &host,
            "production",
            &unknown,
            24,
            at("2026-12-19T20:00:00Z"),
        )
        .unwrap();
        assert!(
            line.contains("an unknown commit") && line.contains("unknown: no app"),
            "{line}"
        );

        // A host on main's newest release is behind nothing.
        let host = Fake::on(&c, true);
        let current = read(&host);
        assert_eq!(current.since, None);
        assert_eq!(
            lagging(
                &host,
                "production",
                &current,
                24,
                at("2027-01-01T00:00:00Z")
            ),
            None
        );
        untouched(&root);
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn status_measures_a_rewritten_commit_from_its_own_verdict() {
        let root = scratch("lag-rewritten");
        let a = commit_file(&root, "a");
        verdict_at(&root, &a, "pass", "2026-11-29T00:00:00Z");
        let gone = commit_file(&root, "gone");
        verdict_at(&root, &gone, "pass", "2026-11-30T00:00:00Z");
        git(&root, &["reset", "-q", "--hard", &a]).unwrap();
        let b = commit_file(&root, "b");
        verdict_at(&root, &b, "pass", "2026-12-01T00:00:00Z");
        let host = Fake::on(&gone, true);
        let urls = urls();
        let read = behind(&root, &host, "main", &urls).unwrap();
        assert_eq!(read.newest.as_deref(), Some(b.as_str()));
        assert_eq!(read.since, Some(at("2026-12-01T00:00:00Z")));
        let line = lagging(&host, "production", &read, 24, at("2026-12-16T00:00:00Z")).unwrap();
        assert!(line.contains(&format!("runs {gone}, behind {b}")), "{line}");
        assert!(line.contains("for 360 hours"), "{line}");
        let _ = fs::remove_dir_all(&root);
    }
}

#[cfg(test)]
mod standin;
