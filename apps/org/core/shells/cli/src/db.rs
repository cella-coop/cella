use std::env;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::time::{Duration, Instant, SystemTime};

use cella_analytics::{Shell, Target};

use crate::cli::Analytics;
use crate::key;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, quiet};

/// The dev cluster: Postgres 18 in .data/pg, owned by the user, on
/// 127.0.0.1 at [`pg_port`] and no socket, its database `CELLA_DB` (cella).
pub struct Dev<'a> {
    pub repo: &'a Repo,
    pub port: String,
    pub db: String,
}

/// The dev cluster's port: `CELLA_PGPORT`, else the first of the block a
/// corpus worker is handed, `CORPUS_PORT`, else 54342.
pub fn pg_port() -> u16 {
    port(
        env::var("CELLA_PGPORT").ok(),
        env::var("CORPUS_PORT").ok(),
        0,
        54342,
    )
}

/// The analytics shell's port: `CELLA_ANALYTICS_PORT`, else the one after
/// `CORPUS_PORT`, else 54343.
pub fn analytics_port() -> u16 {
    port(
        env::var("CELLA_ANALYTICS_PORT").ok(),
        env::var("CORPUS_PORT").ok(),
        1,
        54343,
    )
}

/// The analytics shell on `port`, else on [`analytics_port`], its state in
/// the repository's data directory.
pub fn shell(repo: &Repo, port: Option<u16>) -> Shell {
    Shell::new(&repo.data(), port.unwrap_or_else(analytics_port))
}

/// Makes the analytics shell's token as a key is made: owner-only, never
/// over an existing file.
fn mint(path: &Path) -> cella_analytics::Result {
    key::token(path).map_err(|f| cella_analytics::Error::new(f.msg.unwrap_or_default()))
}

/// Starts the analytics shell on a database, its token minted on first
/// start, or reuses the one that runs on its port and attaches it.
pub fn start(shell: &Shell, target: &Target) -> Result {
    Ok(shell.start(target, mint)?)
}

/// `cella analytics`: starts, stops and checks the shell through its crate,
/// and runs SQL or a report in it.
pub fn analytics(repo: &Repo, command: Analytics) -> Result {
    match command {
        Analytics::Start { db, url, port } => {
            let shell = shell(repo, port);
            match url.as_deref() {
                Some(url) => start(&shell, &Target::Url(url)),
                None => {
                    let dev = Dev::new(repo);
                    dev.up()?;
                    dev.analytics(&shell, db.as_deref().unwrap_or(&dev.db))
                }
            }
        }
        Analytics::Stop { port } => Ok(shell(repo, port).stop()?),
        Analytics::Status { port } => {
            let shell = shell(repo, port);
            if let Some(pid) = shell.pid() {
                println!(
                    "running on {} (pid {pid}), attaching {}",
                    shell.url(),
                    shell.attached()
                );
                return Ok(());
            }
            println!("stopped");
            Err(Fail {
                code: 3,
                msg: None,
                failed: Vec::new(),
            })
        }
        #[cfg(feature = "dev")]
        Analytics::Query {
            sql,
            report,
            json,
            port,
        } => {
            let shell = shell(repo, port);
            if !shell.running() {
                return Err(Fail::new(
                    "the analytics shell is stopped; run `cella analytics start`",
                ));
            }
            if let Some(file) = report {
                let mut node = repo.node("report.mjs");
                node.arg(file);
                shell.env(&mut node);
                return Steps::exec(&mut node);
            }
            let sql = sql.ok_or_else(|| Fail::new("give the SQL to run, or --report FILE"))?;
            Steps::exec(
                shell
                    .client(&[if json { "-json" } else { "-box" }])
                    .current_dir(&repo.root)
                    .arg("-c")
                    .arg(sql),
            )
        }
    }
}

/// A port: cella's own variable's, else the worker's block's first plus
/// `offset`, else `fallback`; a value that is no port is passed over.
fn port(own: Option<String>, corpus: Option<String>, offset: u16, fallback: u16) -> u16 {
    let parsed = |v: Option<String>| v?.trim().parse::<u16>().ok();
    parsed(own)
        .or_else(|| parsed(corpus)?.checked_add(offset))
        .unwrap_or(fallback)
}

impl<'a> Dev<'a> {
    pub fn new(repo: &'a Repo) -> Self {
        Self {
            repo,
            port: pg_port().to_string(),
            db: env::var("CELLA_DB").unwrap_or_else(|_| "cella".into()),
        }
    }

    fn pg(&self) -> PathBuf {
        self.repo.data().join("pg")
    }

    /// A command connecting to a database on the cluster by the PG* variables.
    pub fn on(&self, db: &str, program: &str) -> Command {
        let mut cmd = self.repo.cmd(program);
        cmd.env("PGHOST", "127.0.0.1")
            .env("PGPORT", &self.port)
            .env("PGUSER", "postgres")
            .env("PGDATABASE", db)
            .env_remove("DATABASE_URL");
        cmd
    }

    pub fn cmd(&self, program: &str) -> Command {
        self.on(&self.db, program)
    }

    pub fn running(&self) -> Result<bool> {
        let mut cmd = self.repo.cmd("pg_ctl");
        cmd.arg("-D").arg(self.pg()).arg("status");
        Steps::ok(&mut cmd)
    }

    /// Starts the analytics shell on the cluster's database `db`, or reuses
    /// the one that runs on its port and attaches it.
    pub fn analytics(&self, shell: &Shell, db: &str) -> Result {
        start(
            shell,
            &Target::Dev {
                port: &self.port,
                db,
            },
        )
    }

    /// Fails unless the cluster runs, saying how to start it.
    pub fn up(&self) -> Result {
        if self.running()? {
            return Ok(());
        }
        Err(Fail::new(
            "the dev cluster is stopped; run `cella db start`",
        ))
    }

    /// Drops a database if it exists, creates it and migrates it: the whole
    /// tree, or one slice's part of it, unbound; then seeds it from a
    /// fixture's directory, if one is given. A fixture that holds its own
    /// `app.toml` is migrated under it, its jurisdiction record and data
    /// that file's. Never an unmigrated database.
    pub fn renew(&self, db: &str, slice: Option<&str>, fixture: Option<&Path>) -> Vec<Command> {
        let mut drop = self.on(db, "dropdb");
        drop.args(["--if-exists", "--force", db]);
        let mut create = self.on(db, "createdb");
        create.arg(db);
        let mut migrate = self.on(db, "node");
        migrate.arg(self.repo.root.join("tools/migrate.mjs"));
        if let Some(slice) = slice {
            migrate.args(["--slice", slice]);
        }
        if let Some(app) = fixture
            .map(|dir| dir.join("app.toml"))
            .filter(|app| app.is_file())
        {
            migrate.arg("--app").arg(app);
        }
        let mut cmds = vec![drop, create, migrate];
        if slice.is_some() {
            // A slice's tests test its SQL below the notary, writing its
            // rows as they need them, so its database is unbound.
            let mut unbind = self.on(db, "psql");
            unbind.args([
                "-qc",
                &format!("ALTER DATABASE {db} SET cella.unbound = on"),
            ]);
            cmds.push(unbind);
            // Every record names its owning circle, the root's where its
            // write names none: the slice's database holds the root, as a
            // founded scope does.
            let mut root = self.on(db, "psql");
            root.args([
                "-qc",
                "INSERT INTO circle.circle (id, name, assembly) VALUES ('ag', 'Assembly', true)",
            ]);
            cmds.push(root);
        }
        if let Some(dir) = fixture {
            cmds.push(self.seed(db, dir));
        }
        cmds
    }

    /// The turn to migrate a database on the cluster, held until the file
    /// it locks is dropped: a migration sets the cluster's roles, which two
    /// at once would update together and one of them fail on, as the e2e
    /// workers and the folds they run would.
    pub fn migrating(&self) -> Result<fs::File> {
        let at = self.repo.data().join("migrate.lock");
        fs::create_dir_all(self.repo.data())
            .and_then(|()| fs::File::create(&at))
            .and_then(|f| f.lock().map(|()| f))
            .map_err(|e| Fail::new(format!("{}: {e}", at.display())))
    }

    /// Seeds a migrated database from a fixture's directory.
    pub fn seed(&self, db: &str, dir: &Path) -> Command {
        let mut seed = self.on(db, "node");
        seed.arg(self.repo.root.join("tools/seed.mjs")).arg(dir);
        seed
    }

    /// The command that clones `template` into `db`, dropped first where it
    /// exists, in one psql: Postgres copies no `ALTER DATABASE` setting with
    /// a template, so the clone takes the template's before anything
    /// connects to it, `cella.unbound` among them only where `unbound`, as a
    /// slice test's clone takes it and a scenario's, which writes through the
    /// notary, does not. Nothing may be connected to the template; callers
    /// cloning one template from several workers hold the cluster's
    /// migration turn ([`migrating`](Self::migrating)).
    pub fn copy(&self, template: &str, db: &str, unbound: bool) -> Vec<Command> {
        let ident = |name: &str| format!("\"{}\"", name.replace('"', "\"\""));
        let literal = |text: &str| format!("'{}'", text.replace('\'', "''"));
        let mut clone = self.on("postgres", "psql");
        clone
            .args(["-X", "-q", "-v", "ON_ERROR_STOP=1", "-c"])
            .arg(format!("DROP DATABASE IF EXISTS {} WITH (FORCE)", ident(db)))
            .arg("-c")
            .arg(format!(
                "CREATE DATABASE {} TEMPLATE {}",
                ident(db),
                ident(template)
            ))
            .arg("-c")
            .arg(format!(
                "DO $clone$ DECLARE s text; BEGIN
                   FOR s IN SELECT unnest(d.setconfig) FROM pg_db_role_setting d
                     WHERE d.setdatabase = (SELECT oid FROM pg_database WHERE datname = {template})
                       AND d.setrole = 0
                   LOOP
                     CONTINUE WHEN NOT {unbound} AND split_part(s, '=', 1) = 'cella.unbound';
                     EXECUTE format('ALTER DATABASE %I SET %s TO %L', {db}, split_part(s, '=', 1), substr(s, strpos(s, '=') + 1));
                   END LOOP;
                 END $clone$",
                template = literal(template),
                db = literal(db),
            ));
        vec![clone]
    }

    /// Stops the cluster, where it runs.
    pub fn stop(&self, steps: &Steps) -> Result {
        if !self.running()? {
            println!("stopped already");
            return Ok(());
        }
        let mut ctl = self.repo.cmd("pg_ctl");
        ctl.arg("-D").arg(self.pg()).args(["-m", "fast", "stop"]);
        steps.run("stop", &mut [ctl], quiet)
    }

    pub fn start(&self, steps: &Steps) -> Result {
        let dir = ext_build(self.repo, steps)?;
        self.load(steps, &dir)
    }

    /// Starts the cluster, or restarts it, on the extension packaged in
    /// `dir`, as [`start`](Self::start) does once it has built it.
    pub fn load(&self, steps: &Steps, dir: &Path) -> Result {
        let pg = self.pg();
        let data = self.repo.data();
        if !pg.exists() {
            let mut initdb = self.repo.cmd("initdb");
            initdb
                .arg("-D")
                .arg(&pg)
                .args(["-U", "postgres", "--auth=trust"]);
            steps.run("initdb", &mut [initdb], quiet)?;
            let mut conf = OpenOptions::new()
                .append(true)
                .open(pg.join("postgresql.conf"))
                .map_err(io(&pg))?;
            writeln!(conf, "include_if_exists = 'cella.conf'").map_err(io(&pg))?;
        }
        let key = data.join("notary.key");
        if !key.exists() {
            key::create(&key)?;
        } else if std::fs::metadata(&key).map_err(io(&key))?.len() == 32 {
            // A dev key made before signed heads, an Ed25519 seed alone.
            key::extend(&key)?;
        }
        let vault = data.join("vault.key");
        if !vault.exists() {
            key::vault(&vault)?;
        }
        // Rewritten each time: the paths follow the Nix store. Postgres 18
        // loads the extension from outside the read-only store. It listens on
        // TCP alone: every client connects to 127.0.0.1, and a socket in a deep
        // checkout's .data would pass the 107 bytes a socket's path may hold.
        let config = pg_config();
        let share = staged(dir, &Steps::read(Command::new(&config).arg("--sharedir"))?);
        let lib = staged(dir, &Steps::read(Command::new(&config).arg("--pkglibdir"))?);
        let conf = format!(
            "port = {port}\n\
             listen_addresses = '127.0.0.1'\n\
             unix_socket_directories = ''\n\
             extension_control_path = '$system:{share}'\n\
             dynamic_library_path = '$libdir:{lib}'\n\
             shared_preload_libraries = 'cella'\n\
             cella.key_file = '{key}'\n\
             cella.vault_key_file = '{vault}'\n",
            port = self.port,
            share = share.display(),
            lib = lib.display(),
            key = key.display(),
            vault = vault.display(),
        );
        fs::write(pg.join("cella.conf"), conf).map_err(io(&pg))?;
        let verb = if self.running()? { "restart" } else { "start" };
        let mut ctl = self.repo.cmd("pg_ctl");
        ctl.arg("-D")
            .arg(&pg)
            .arg("-l")
            .arg(data.join("pg.log"))
            .args(["-w", verb]);
        steps.run(verb, &mut [ctl], quiet)?;
        let mut exists = self.on("postgres", "psql");
        exists.args(["-X", "-q", "-t", "-A", "-c"]).arg(format!(
            "SELECT 1 FROM pg_database WHERE datname = '{}'",
            self.db.replace('\'', "''")
        ));
        if Steps::read(&mut exists)? != "1" {
            let mut create = self.cmd("createdb");
            create.arg(&self.db);
            steps.run("createdb", &mut [create], quiet)?;
            // Migrated at once: the analytics shell attaches as
            // `cella_analytics`, a role the notary's migrations make.
            crate::data::migrate(self.repo, steps, None)?;
        }
        println!(
            "postgres 18 on 127.0.0.1:{}, database {}",
            self.port, self.db
        );
        Ok(())
    }
}

#[cfg(feature = "dev")]
pub fn run(repo: &Repo, steps: &Steps, command: crate::cli::Db) -> Result {
    use crate::cli::Db;
    use crate::data;
    use crate::run::last_line;

    let dev = Dev::new(repo);
    match command {
        Db::Start => {
            dev.start(steps)?;
            dev.analytics(&shell(repo, None), &dev.db)
        }
        Db::Stop => {
            shell(repo, None).stop()?;
            dev.stop(steps)
        }
        Db::Status => {
            if dev.running()? {
                println!("running on 127.0.0.1:{}, database {}", dev.port, dev.db);
                return Ok(());
            }
            println!("stopped");
            Err(Fail {
                code: 3,
                msg: None,
                failed: Vec::new(),
            })
        }
        Db::Reset { db, seed } => {
            dev.up()?;
            let fixture = seed
                .as_deref()
                .map(|f| data::fixture(repo, f))
                .transpose()?;
            repo.install(steps)?;
            let db = db.unwrap_or_else(|| dev.db.clone());
            let _turn = dev.migrating()?;
            steps.run(
                &format!("reset {db}"),
                &mut dev.renew(&db, None, fixture.as_deref()),
                last_line,
            )
        }
        Db::Psql { args } => {
            dev.up()?;
            Steps::exec(dev.cmd("psql").args(args))
        }
    }
}

/// Installs the extension into .data/ext, returning that directory: the
/// build kept under the hash of what it is built from ([`ext_key`]), or a
/// new one packaged by pgrx and kept so, with every script in the notary's
/// `rs/sql/` beside the generated one: pgrx stages the upgrade scripts
/// alone, and an earlier version installs from its own install script. A
/// build over the same sources and toolchain installs the kept one rather
/// than building again, from any checkout, since builds are kept outside
/// them ([`ext_kept`]). The directory is emptied first, so nothing an
/// earlier build staged stays.
pub fn ext_build(repo: &Repo, steps: &Steps) -> Result<PathBuf> {
    repo.checkout("building the extension (a host's Postgres carries the flake's cella-pg)")?;
    let start = Instant::now();
    let key = ext_key(&repo.root)?;
    let kept = ext_kept().join(&key);
    if kept.is_dir() {
        // Its time marks it used, so the builds used last stay kept.
        let _ = fs::File::open(&kept).and_then(|f| f.set_modified(SystemTime::now()));
    } else {
        fs::create_dir_all(ext_kept()).map_err(io(&ext_kept()))?;
        let building = kept.with_extension(std::process::id().to_string());
        let built = ext_package(repo, steps, &building);
        // A run that kept the same build while this one built it wins, and
        // this one's goes.
        let kept_now = built.and_then(|()| match fs::rename(&building, &kept) {
            Err(_) if kept.is_dir() => Ok(()),
            renamed => renamed.map_err(io(&kept)),
        });
        if building.exists() {
            let _ = fs::remove_dir_all(&building);
        }
        kept_now?;
        evict(&ext_kept());
    }
    let dir = ext_dir(repo);
    if dir.exists() {
        fs::remove_dir_all(&dir).map_err(io(&dir))?;
    }
    linked(&kept, &dir).map_err(io(&dir))?;
    println!(
        "{:<22} ok {:>5.1}s  {} at {}",
        "ext install",
        start.elapsed().as_secs_f64(),
        &key[..12],
        kept.display()
    );
    Ok(dir)
}

/// Packages the extension into `dir` with pgrx and stages the notary's
/// scripts beside it, each file then read-only, since installs link to it.
fn ext_package(repo: &Repo, steps: &Steps, dir: &Path) -> Result {
    let mut cmd = repo.cmd("cargo");
    cmd.args(["pgrx", "package", "-p", "cella", "--debug", "--pg-config"])
        .arg(pg_config())
        .arg("--out-dir")
        .arg(dir);
    steps.run("ext", &mut [cmd], quiet)?;
    let share = staged(
        dir,
        &Steps::read(Command::new(pg_config()).arg("--sharedir"))?,
    )
    .join("extension");
    let scripts = repo.root.join(EXT_SCRIPTS);
    for script in fs::read_dir(&scripts).map_err(io(&scripts))? {
        let from = script.map_err(io(&scripts))?.path();
        if let Some(name) = from.file_name() {
            fs::copy(&from, share.join(name)).map_err(io(&from))?;
        }
    }
    sealed(dir).map_err(io(dir))
}

/// The notary's scripts, every version's install and upgrade.
const EXT_SCRIPTS: &str = "apps/org/core/notary/rs/sql";

/// What the extension is built from, beside the toolchain: the notary's
/// crate and the guards' crate it wraps, and the workspace's manifest and
/// lockfile, which fix every other crate it builds on.
const EXT_SOURCES: [&str; 4] = [
    "apps/org/core/notary/rs",
    "apps/org/core/libs/guards/rs",
    "Cargo.toml",
    "Cargo.lock",
];

/// How `ext_build` packages and stages the extension, in its key: a change
/// to how it builds one changes this, so no build kept before is taken.
const EXT_RECIPE: &str = "pgrx package --debug, rs/sql staged; 1";

/// How many kept builds of the extension stay, those used last; each is
/// some 180 MB.
const EXT_KEEP: usize = 3;

/// The key a build of the extension is kept under: the BLAKE3 hash of its
/// sources ([`EXT_SOURCES`]) by path and content, but the guards' tests,
/// which no build reads; the toolchain that builds it, rustc's version,
/// cargo-pgrx's and the `pg_config` it builds against by its path and
/// version; the flags cargo passes rustc; and [`EXT_RECIPE`].
fn ext_key(root: &Path) -> Result<String> {
    let mut hash = blake3::Hasher::new();
    let mut feed = |part: &[u8]| {
        hash.update(&(part.len() as u64).to_le_bytes());
        hash.update(part);
    };
    feed(EXT_RECIPE.as_bytes());
    let mut files = Vec::new();
    for source in EXT_SOURCES {
        sources(&root.join(source), &mut files).map_err(io(&root.join(source)))?;
    }
    files.sort();
    for file in files {
        let rel = file.strip_prefix(root).unwrap_or(&file);
        feed(rel.to_string_lossy().as_bytes());
        feed(&fs::read(&file).map_err(io(&file))?);
    }
    let config = pg_config();
    for (program, args) in [
        ("rustc", vec!["-vV"]),
        ("cargo", vec!["pgrx", "--version"]),
        (config.as_str(), vec!["--bindir", "--version"]),
    ] {
        feed(Steps::read(Command::new(program).args(args))?.as_bytes());
    }
    for flags in ["RUSTFLAGS", "CARGO_ENCODED_RUSTFLAGS"] {
        feed(env::var(flags).unwrap_or_default().as_bytes());
    }
    Ok(hash.finalize().to_hex().to_string())
}

/// Every file at or under `path`, but a `tests` directory's and `target`'s.
fn sources(path: &Path, files: &mut Vec<PathBuf>) -> std::io::Result<()> {
    if path.is_file() {
        files.push(path.to_path_buf());
        return Ok(());
    }
    for entry in fs::read_dir(path)? {
        let path = entry?.path();
        let skipped = path
            .file_name()
            .is_some_and(|n| n == "tests" || n == "target");
        if path.is_dir() && !skipped {
            sources(&path, files)?;
        } else if path.is_file() {
            files.push(path);
        }
    }
    Ok(())
}

/// Where the extension's builds are kept, outside any checkout, so a gates
/// run's fresh one finds them: `CELLA_CACHE`, else `$XDG_CACHE_HOME/cella`,
/// else `~/.cache/cella`, under `ext/`.
pub fn ext_kept() -> PathBuf {
    let set = |name| {
        env::var_os(name)
            .filter(|v| !v.is_empty())
            .map(PathBuf::from)
    };
    let cache = set("CELLA_CACHE")
        .or_else(|| set("XDG_CACHE_HOME").map(|d| d.join("cella")))
        .or_else(|| set("HOME").map(|d| d.join(".cache/cella")))
        .unwrap_or_else(|| PathBuf::from(".cache/cella"));
    cache.join("ext")
}

/// Drops all but the [`EXT_KEEP`] builds used last from `kept`, and any
/// build an interrupted run left half made, an hour on.
fn evict(kept: &Path) {
    let Ok(read) = fs::read_dir(kept) else {
        return;
    };
    let builds: Vec<(SystemTime, PathBuf)> = read
        .flatten()
        .filter_map(|e| Some((e.metadata().ok()?.modified().ok()?, e.path())))
        .collect();
    let (mut whole, half): (Vec<_>, Vec<_>) = builds
        .into_iter()
        .partition(|(_, p)| p.extension().is_none());
    let stale = SystemTime::now() - Duration::from_secs(3600);
    for (_, path) in half.into_iter().filter(|(at, _)| *at < stale) {
        let _ = fs::remove_dir_all(path);
    }
    whole.sort_by_key(|(at, _)| std::cmp::Reverse(*at));
    for (_, path) in whole.into_iter().skip(EXT_KEEP) {
        let _ = fs::remove_dir_all(path);
    }
}

/// Makes every file under `dir` read-only.
fn sealed(dir: &Path) -> std::io::Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        if entry.file_type()?.is_dir() {
            sealed(&entry.path())?;
        } else {
            let mut perms = entry.metadata()?.permissions();
            perms.set_readonly(true);
            fs::set_permissions(entry.path(), perms)?;
        }
    }
    Ok(())
}

/// `from`'s tree made again at `to`, each file a hard link to its own, or a
/// copy where `to` sits on another filesystem; the kept files are
/// read-only, so nothing written through a link changes a kept build.
fn linked(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            linked(&entry.path(), &target)?;
        } else if fs::hard_link(entry.path(), &target).is_err() {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

/// Where `cella ext build` packages the extension and the dev cluster loads it.
pub fn ext_dir(repo: &Repo) -> PathBuf {
    repo.data().join("ext")
}

/// The `pg_config` pgrx builds against: the devshell's, else the one on PATH.
pub fn pg_config() -> String {
    env::var("PGRX_PG_CONFIG_PATH").unwrap_or_else(|_| "pg_config".into())
}

/// Where `cargo pgrx package` stages an installation path under its out dir.
fn staged(dir: &Path, path: &str) -> PathBuf {
    dir.join(path.trim_start_matches('/'))
}

fn io(path: &Path) -> impl Fn(std::io::Error) -> Fail + '_ {
    move |e| Fail::new(format!("{}: {e}", path.display()))
}

#[cfg(test)]
mod tests {
    use std::fs;
    use std::path::Path;

    use super::{EXT_SOURCES, ext_key, port};

    /// On the dev cluster, which a developer build's tests have (`cella
    /// test cli`) and a host's build check's do not.
    #[cfg(feature = "dev")]
    mod cluster {
        use std::panic::{AssertUnwindSafe, catch_unwind, resume_unwind};

        use crate::db::Dev;
        use crate::repo::Repo;
        use crate::run::{Steps, quiet};

        /// A slice's test files share its template: each clone holds the
        /// template's rows and `cella.unbound`, and none of what a file before
        /// it wrote on its own clone.
        #[test]
        fn a_clone_holds_its_template_and_none_of_what_another_clone_wrote() {
            let repo = Repo::find().unwrap();
            let dev = Dev::new(&repo);
            let steps = Steps { verbose: false };
            let id = std::process::id();
            let (template, db) = (format!("copy_{id}_template"), format!("copy_{id}"));
            let psql = |db: &str, sql: &str| {
                Steps::read(dev.on(db, "psql").args([
                    "-X",
                    "-q",
                    "-t",
                    "-A",
                    "-v",
                    "ON_ERROR_STOP=1",
                    "-c",
                    sql,
                ]))
                .unwrap()
            };
            psql("postgres", &format!("CREATE DATABASE {template}"));
            let ran = catch_unwind(AssertUnwindSafe(|| {
                psql(
                    "postgres",
                    &format!("ALTER DATABASE {template} SET cella.unbound = on"),
                );
                psql(
                    &template,
                    "CREATE TABLE t (n int); INSERT INTO t VALUES (1)",
                );
                let copy = |unbound| {
                    steps
                        .run("copy", &mut dev.copy(&template, &db, unbound), quiet)
                        .unwrap();
                };
                let read = "SELECT count(*) || ' ' || coalesce(current_setting('cella.unbound', true), 'off') FROM t";
                // A file writes a row the next would read.
                copy(true);
                psql(&db, "INSERT INTO t VALUES (2)");
                assert_eq!(psql(&db, read), "2 on");
                // The next file's clone holds the template's alone.
                copy(true);
                assert_eq!(psql(&db, read), "1 on");
                // A scenario's clone writes through the notary.
                copy(false);
                assert_eq!(psql(&db, read), "1 off");
            }));
            for name in [&db, &template] {
                psql(
                    "postgres",
                    &format!("DROP DATABASE IF EXISTS {name} WITH (FORCE)"),
                );
            }
            if let Err(panic) = ran {
                resume_unwind(panic);
            }
        }
    }

    /// A kept build is taken again only for the same sources: its key holds
    /// still over unchanged ones and the guards' tests, and moves with the
    /// notary's code. Runs the toolchain the devshell carries.
    #[test]
    fn the_extension_s_key_moves_with_its_sources_alone() {
        let root = std::env::temp_dir().join(format!("cella-ext-key-{}", std::process::id()));
        let write = |rel: &str, text: &str| {
            let path = root.join(rel);
            fs::create_dir_all(path.parent().unwrap()).unwrap();
            fs::write(path, text).unwrap();
        };
        for source in EXT_SOURCES {
            if Path::new(source).extension().is_some() {
                write(source, source);
            } else {
                write(&format!("{source}/src/lib.rs"), source);
                write(&format!("{source}/tests/t.rs"), source);
            }
        }
        let key = || ext_key(&root).unwrap();
        let first = key();
        let again = key();
        write("apps/org/core/libs/guards/rs/tests/t.rs", "a test changed");
        let tested = key();
        write("apps/org/core/notary/rs/src/lib.rs", "the notary changed");
        let changed = key();
        fs::remove_dir_all(&root).unwrap();
        assert_eq!(first, again);
        assert_eq!(first, tested);
        assert_ne!(first, changed);
    }

    #[test]
    fn a_lane_s_cluster_and_shell_listen_on_the_ports_its_worker_was_handed() {
        let corpus = || Some("54410".to_string());
        assert_eq!(port(None, corpus(), 0, 54342), 54410);
        assert_eq!(port(None, corpus(), 1, 54343), 54411);
    }

    #[test]
    fn cella_s_own_port_wins_and_none_falls_back_to_the_fixed_one() {
        assert_eq!(
            port(Some("20001".into()), Some("54410".into()), 0, 54342),
            20001
        );
        assert_eq!(port(None, None, 0, 54342), 54342);
        assert_eq!(port(None, None, 1, 54343), 54343);
        assert_eq!(port(Some("x".into()), Some("y".into()), 1, 54343), 54343);
        assert_eq!(port(None, Some("65535".into()), 1, 54343), 54343);
    }
}
