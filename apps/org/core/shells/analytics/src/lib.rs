//! The analytics shell: what starts, stops, checks and queries a scope's
//! DuckDB 2.0 server over the views the slices publish. The CLI starts it,
//! handing it the data directory, the port, the database it attaches and
//! how its token is made; it imports nothing of the CLI.

use std::env;
use std::fmt;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::os::unix::fs::{DirBuilderExt, OpenOptionsExt, PermissionsExt};
use std::os::unix::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;
use std::time::{Duration, Instant};

/// Why the shell did not do what it was asked, said as the CLI prints it.
#[derive(Debug)]
pub struct Error(pub String);

impl Error {
    pub fn new(msg: impl Into<String>) -> Self {
        Self(msg.into())
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Error {}

pub type Result<T = ()> = std::result::Result<T, Error>;

/// The extensions the shell loads: `httpfs`, whose crypto quack serves
/// with, `quack`, its server, and `postgres_scanner`, its attach.
const EXTENSIONS: [&str; 3] = ["httpfs", "quack", "postgres_scanner"];

/// How long a starting shell has to answer.
const READY: Duration = Duration::from_secs(30);

/// The analytics shell: a DuckDB 2.0 server per scope that attaches its
/// database read-only as `cella_analytics` and serves it over quack on
/// 127.0.0.1 alone, behind a token. Its state lives in `.data/analytics/<port>`:
/// the token, the SQL it starts with and a client attaches with, what it
/// attaches, its pid and its log.
pub struct Shell {
    pub port: u16,
    dir: PathBuf,
}

/// The database the shell reads: one on the dev cluster by its port and
/// name, or any by URL, which logs in as `cella_analytics`.
pub enum Target<'a> {
    Dev { port: &'a str, db: &'a str },
    Url(&'a str),
}

impl Shell {
    /// The shell on `port`, its state under the data directory `data`.
    pub fn new(data: &Path, port: u16) -> Self {
        Self {
            port,
            dir: data.join("analytics").join(port.to_string()),
        }
    }

    pub fn url(&self) -> String {
        format!("quack:127.0.0.1:{}", self.port)
    }

    pub fn token(&self) -> PathBuf {
        self.dir.join("token")
    }

    /// The shell's pid while it runs: the pid file's, if that process is
    /// DuckDB still, so a pid another process took since is never signalled.
    pub fn pid(&self) -> Option<u32> {
        let pid: u32 = fs::read_to_string(self.dir.join("pid"))
            .ok()?
            .trim()
            .parse()
            .ok()?;
        let cmdline = fs::read(Path::new("/proc").join(pid.to_string()).join("cmdline")).ok()?;
        String::from_utf8_lossy(&cmdline)
            .contains("duckdb")
            .then_some(pid)
    }

    pub fn running(&self) -> bool {
        self.pid().is_some()
    }

    /// Hands a server the shell: where it serves and its token's file,
    /// which the port reads with `CELLA_DUCKDB_EXTENSIONS`.
    pub fn env(&self, cmd: &mut Command) {
        cmd.env("CELLA_ANALYTICS", self.url())
            .env("CELLA_ANALYTICS_TOKEN_FILE", self.token());
    }

    /// What the running shell attaches, as its start recorded it, said
    /// without a password.
    pub fn attached(&self) -> String {
        fs::read_to_string(self.dir.join("attach"))
            .map_or_else(|_| "a database it did not record".to_owned(), |a| shown(&a))
    }

    /// Starts the shell on a database, or reuses the one that runs on its
    /// port where it attaches that database and refuses where it attaches
    /// any other; waits until it answers as `cella_analytics`, and stops
    /// it if it answers as any other role. Its token is made on first
    /// start by `mint`, an owner-only write never over an existing file.
    pub fn start(&self, target: &Target, mint: impl FnOnce(&Path) -> Result) -> Result {
        let attach = match target {
            Target::Dev { port, db } => {
                format!("host=127.0.0.1 port={port} dbname={db} user=cella_analytics")
            }
            Target::Url(url) => (*url).to_owned(),
        };
        if let Some(pid) = self.pid() {
            if fs::read_to_string(self.dir.join("attach")).is_ok_and(|a| a == attach) {
                println!(
                    "analytics shell runs already on {} (pid {pid}), attaching {}",
                    self.url(),
                    shown(&attach)
                );
                return Ok(());
            }
            return Err(Error::new(format!(
                "the analytics shell on {} (pid {pid}) attaches {}, not {}: stop it with `cella analytics stop --port {}`, or take another --port",
                self.url(),
                self.attached(),
                shown(&attach),
                self.port,
            )));
        }
        let extensions = extensions()?;
        group_dir(&self.dir)?;
        let token = self.token();
        if !token.exists() {
            mint(&token)?;
        }
        let secret = fs::read_to_string(&token).map_err(io(&token))?;
        let load = |names: &[&str]| -> String {
            names
                .iter()
                .map(|e| {
                    format!(
                        "LOAD {};\n",
                        literal(
                            &extensions
                                .join(format!("{e}.duckdb_extension"))
                                .to_string_lossy()
                        )
                    )
                })
                .collect()
        };
        // What the server runs before it serves: the scope attached
        // read-only, its catalog checked for a migration's changes, the
        // token it answers to, and then nothing outside: no file, no other
        // attach, no extension, no setting changed.
        let serve = format!(
            "{load}ATTACH {attach} AS scope (TYPE postgres, READ_ONLY);\n\
             SET pg_staleness_query_enabled = true;\n\
             CREATE SECRET shell (TYPE quack, TOKEN {token}, SCOPE {url});\n\
             SET enable_external_access = false;\n\
             SET lock_configuration = true;\n",
            load = load(&EXTENSIONS),
            attach = literal(&attach),
            token = literal(secret.trim()),
            url = literal(&self.url()),
        );
        let client = format!(
            "{load}ATTACH {url} AS shell (TYPE quack, TOKEN {token});\nCONNECT shell;\n",
            load = load(&EXTENSIONS[..2]),
            url = literal(&self.url()),
            token = literal(secret.trim()),
        );
        secret_file(&self.dir.join("serve.sql"), &serve)?;
        secret_file(&self.dir.join("client.sql"), &client)?;
        secret_file(&self.dir.join("attach"), &attach)?;
        // The server reads its stdin until it ends: a fifo it holds open
        // for writing too never does, so it serves until stopped.
        let fifo = self.dir.join("stdin");
        if !fifo.exists() {
            run(Command::new("mkfifo").arg("-m").arg("600").arg(&fifo))?;
        }
        let stdin = OpenOptions::new()
            .read(true)
            .write(true)
            .open(&fifo)
            .map_err(io(&fifo))?;
        let log_path = self.dir.join("log");
        let log = OpenOptions::new()
            .create(true)
            .append(true)
            .mode(0o600)
            .open(&log_path)
            .map_err(io(&log_path))?;
        let mut cmd = Command::new("duckdb");
        cmd.current_dir(&self.dir)
            .args(["-no-agent", "-no-init", "-cmd"])
            .arg(format!(".read {}", self.dir.join("serve.sql").display()))
            .args(["-serve", "quack:shell"])
            .stdin(stdin)
            .stdout(log.try_clone().map_err(io(&log_path))?)
            .stderr(log)
            .process_group(0);
        let mut child = cmd
            .spawn()
            .map_err(|e| Error::new(format!("duckdb: {e}; run cella inside `nix develop`")))?;
        fs::write(self.dir.join("pid"), child.id().to_string()).map_err(io(&self.dir))?;
        let start = Instant::now();
        loop {
            if let Ok(Some(status)) = child.try_wait() {
                let said = fs::read_to_string(&log_path).unwrap_or_default();
                let tail: Vec<&str> = said.lines().rev().take(12).collect();
                return Err(Error::new(format!(
                    "the analytics shell exited ({status}):\n{}",
                    tail.into_iter().rev().collect::<Vec<_>>().join("\n")
                )));
            }
            if let Some(role) = self
                .ask("SELECT * FROM postgres_query('scope', 'SELECT current_user::text AS role')")
            {
                if role != "cella_analytics" {
                    self.stop()?;
                    return Err(Error::new(format!(
                        "the analytics shell logs in as {role}: it reads only as cella_analytics"
                    )));
                }
                break;
            }
            if start.elapsed() > READY {
                self.stop()?;
                return Err(Error::new(format!(
                    "the analytics shell did not answer within {}s; see {}",
                    READY.as_secs(),
                    log_path.display()
                )));
            }
            thread::sleep(Duration::from_millis(250));
        }
        let on = match target {
            Target::Dev { db, .. } => format!("database {db}"),
            Target::Url(_) => "the database --url names".to_owned(),
        };
        println!(
            "analytics shell on {}, {on} as cella_analytics, read-only",
            self.url()
        );
        Ok(())
    }

    /// One value the shell answers, or none while it does not.
    fn ask(&self, sql: &str) -> Option<String> {
        let out = self
            .client(&["-csv", "-noheader"])
            .arg("-c")
            .arg(sql)
            .stdin(Stdio::null())
            .output()
            .ok()?;
        out.status
            .success()
            .then(|| String::from_utf8_lossy(&out.stdout).trim().to_owned())
    }

    /// The DuckDB CLI as the shell's client, connected to it, printing in
    /// `mode`, such as `-box` or `-json`.
    pub fn client(&self, mode: &[&str]) -> Command {
        let mut cmd = Command::new("duckdb");
        cmd.args(["-no-agent", "-no-init"])
            .args(mode)
            .arg("-cmd")
            .arg(format!(".read {}", self.dir.join("client.sql").display()));
        cmd
    }

    pub fn stop(&self) -> Result {
        let Some(pid) = self.pid() else {
            println!("analytics shell stopped already");
            return Ok(());
        };
        let alive = || Path::new("/proc").join(pid.to_string()).exists();
        run(Command::new("kill").arg("-TERM").arg(pid.to_string()))?;
        let start = Instant::now();
        while alive() && start.elapsed() < Duration::from_secs(10) {
            thread::sleep(Duration::from_millis(100));
        }
        if alive() {
            run(Command::new("kill").arg("-KILL").arg(pid.to_string()))?;
        }
        let _ = fs::remove_file(self.dir.join("pid"));
        let _ = fs::remove_file(self.dir.join("attach"));
        println!("analytics shell on {} stopped", self.url());
        Ok(())
    }
}

/// The directory DuckDB's extensions are in, for this DuckDB's version and
/// platform: the one under `CELLA_DUCKDB_EXTENSIONS` that holds them.
fn extensions() -> Result<PathBuf> {
    let root = env::var("CELLA_DUCKDB_EXTENSIONS").map_err(|_| {
        Error::new("CELLA_DUCKDB_EXTENSIONS is unset; run cella inside `nix develop`")
    })?;
    let versions = fs::read_dir(&root).map_err(|e| Error::new(format!("{root}: {e}")))?;
    versions
        .flatten()
        .filter_map(|v| fs::read_dir(v.path()).ok())
        .flatten()
        .flatten()
        .map(|p| p.path())
        .find(|p| {
            EXTENSIONS
                .iter()
                .all(|e| p.join(format!("{e}.duckdb_extension")).is_file())
        })
        .ok_or_else(|| Error::new(format!("{root} holds no {}", EXTENSIONS.join(", "))))
}

/// What a shell attaches as it may be said: a URL without the password in
/// its user info or its query, a keyword string without its `password`.
fn shown(attach: &str) -> String {
    if let Some((scheme, rest)) = attach.split_once("://") {
        let (rest, query) = rest
            .split_once('?')
            .map_or((rest, None), |(r, q)| (r, Some(q)));
        let host = rest.find('/').unwrap_or(rest.len());
        let rest = match rest[..host].rfind('@') {
            Some(at) => format!(
                "{}{}",
                rest[..at].split(':').next().unwrap_or_default(),
                &rest[at..]
            ),
            None => rest.to_owned(),
        };
        let query: Vec<&str> = query
            .into_iter()
            .flat_map(|q| q.split('&'))
            .filter(|p| !p.starts_with("password="))
            .collect();
        return if query.is_empty() {
            format!("{scheme}://{rest}")
        } else {
            format!("{scheme}://{rest}?{}", query.join("&"))
        };
    }
    // Each `key = value`, a value quoted in single quotes with backslash
    // escapes, or bare to the next space.
    let s = attach.as_bytes();
    let (mut kept, mut i) = (Vec::new(), 0);
    while i < s.len() {
        while i < s.len() && s[i].is_ascii_whitespace() {
            i += 1;
        }
        let start = i;
        while i < s.len() && s[i] != b'=' && !s[i].is_ascii_whitespace() {
            i += 1;
        }
        let key = &attach[start..i];
        while i < s.len() && (s[i] == b'=' || s[i].is_ascii_whitespace()) {
            i += 1;
        }
        if s.get(i) == Some(&b'\'') {
            i += 1;
            while i < s.len() && s[i] != b'\'' {
                i += if s[i] == b'\\' { 2 } else { 1 };
            }
            i += 1;
        } else {
            while i < s.len() && !s[i].is_ascii_whitespace() {
                i += 1;
            }
        }
        i = i.min(s.len());
        if !key.is_empty() && key != "password" {
            kept.push(attach[start..i].trim_end());
        }
    }
    kept.join(" ")
}

/// A SQL string literal.
fn literal(s: &str) -> String {
    format!("'{}'", s.replace('\'', "''"))
}

/// Makes a port's directory and the `analytics` one above it, each its
/// group's to write as the rest of `.data` is, so whoever clears a
/// checkout removes them; the secrets in it are owner-only files. The
/// mode is set, not only asked of `mkdir`, so neither the umask nor a
/// default ACL's mask leaves the group out, and a directory an earlier
/// start made owner-only is opened to the group too.
fn group_dir(dir: &Path) -> Result {
    fs::DirBuilder::new()
        .recursive(true)
        .mode(0o770)
        .create(dir)
        .map_err(io(dir))?;
    for d in [dir, dir.parent().unwrap_or(dir)] {
        fs::set_permissions(d, fs::Permissions::from_mode(0o770)).map_err(io(d))?;
    }
    Ok(())
}

/// Writes a file only its owner reads, as one holding the token.
fn secret_file(path: &Path, text: &str) -> Result {
    let mut file = OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .mode(0o600)
        .open(path)
        .map_err(io(path))?;
    file.write_all(text.as_bytes()).map_err(io(path))
}

fn io(path: &Path) -> impl Fn(std::io::Error) -> Error + '_ {
    move |e| Error::new(format!("{}: {e}", path.display()))
}

/// Runs a tool to its end, its output kept; a failure says what it wrote
/// to its standard error.
fn run(cmd: &mut Command) -> Result {
    let tool = cmd.get_program().to_string_lossy().into_owned();
    let out = cmd
        .output()
        .map_err(|e| Error::new(format!("{tool}: {e}; run cella inside `nix develop`")))?;
    if out.status.success() {
        return Ok(());
    }
    Err(Error::new(format!(
        "{tool} exited ({}): {}",
        out.status,
        String::from_utf8_lossy(&out.stderr).trim()
    )))
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::os::unix::fs::{DirBuilderExt, PermissionsExt};
    use std::path::Path;

    use super::{group_dir, secret_file, shown};

    #[test]
    fn a_shell_s_directories_are_its_group_s_and_its_secrets_its_owner_s() {
        let root = std::env::temp_dir().join(format!("cella-analytics-{}", std::process::id()));
        let analytics = root.join("analytics");
        let port = analytics.join("54343");
        // A directory an earlier start made owner-only is opened too.
        fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(&analytics)
            .unwrap();
        assert!(group_dir(&port).is_ok());
        assert!(secret_file(&port.join("token"), "s3cret").is_ok());
        let mode = |p: &Path| fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&analytics), 0o770);
        assert_eq!(mode(&port), 0o770);
        assert_eq!(mode(&port.join("token")), 0o600);
        fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    fn what_a_shell_attaches_is_said_without_a_password() {
        assert_eq!(
            shown("postgresql://cella_analytics:s3cret@db.example:5432/scope"),
            "postgresql://cella_analytics@db.example:5432/scope"
        );
        assert_eq!(
            shown("postgres://cella_analytics@db.example/scope?sslmode=require&password=s3cret"),
            "postgres://cella_analytics@db.example/scope?sslmode=require"
        );
        assert_eq!(
            shown("postgres://db.example/scope"),
            "postgres://db.example/scope"
        );
        let dev = "host=127.0.0.1 port=54342 dbname=cella user=cella_analytics";
        assert_eq!(shown(dev), dev);
        assert_eq!(
            shown("host=db password=s3cret dbname=scope"),
            "host=db dbname=scope"
        );
        assert_eq!(
            shown(r"host=db password = 's3 cr\'et' dbname=scope"),
            "host=db dbname=scope"
        );
    }
}
