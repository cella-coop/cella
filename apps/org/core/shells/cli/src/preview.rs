//! A preview of main a host serves on its loopback alone: its build
//! apart, served in dev mode on a fresh Lanterne, and reached through an
//! SSH tunnel. A developer command, so a host's build leaves it out.

use std::fs;
use std::os::unix::fs::symlink;
use std::path::{Path, PathBuf};

use crate::cli::Preview;
use crate::data;
use crate::db::{self, Dev};
use crate::key;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line};
use crate::shell::build;
use crate::tunnel;

/// The database a preview serves, a fresh Lanterne at each start.
const PREVIEW: &str = "cella_preview";

/// A preview's build and serve run in a checkout; its open runs anywhere.
pub fn run(steps: &Steps, command: Preview) -> Result {
    match command {
        Preview::Build { out } => {
            let repo = Repo::find()?;
            preview_build(&repo, steps, &preview_dir(&repo, out))
        }
        Preview::Serve { port, from } => {
            let repo = Repo::find()?;
            preview_serve(&repo, steps, port, &preview_dir(&repo, from))
        }
        Preview::Open {
            host,
            port,
            local,
            no_browser,
        } => tunnel::open(host, port, local, !no_browser),
    }
}

/// Where a preview's build is copied, `.data/preview/build` unset.
fn preview_dir(repo: &Repo, dir: Option<PathBuf>) -> PathBuf {
    dir.unwrap_or_else(|| repo.data().join("preview/build"))
}

/// What a host's preview of main serves: the extension and the shell
/// built, the shell's build copied whole to `out`, beside a link to the
/// shell's `node_modules` its server imports from and a `package.json`
/// saying its files are modules, as the shell's own says of its build. The
/// copy is made beside `out` and moved into place, so a build never
/// writes under a preview that runs.
fn preview_build(repo: &Repo, steps: &Steps, out: &Path) -> Result {
    db::ext_build(repo, steps)?;
    build(repo, steps, None)?;
    let name = out
        .file_name()
        .ok_or_else(|| Fail::new(format!("{}: name a directory", out.display())))?
        .to_string_lossy();
    let parent = match out.parent() {
        Some(p) if !p.as_os_str().is_empty() => p.to_path_buf(),
        _ => PathBuf::from("."),
    };
    fs::create_dir_all(&parent).map_err(io(&parent))?;
    let next = parent.join(format!(".{name}.next"));
    let old = parent.join(format!(".{name}.old"));
    for dir in [&next, &old] {
        if dir.exists() {
            fs::remove_dir_all(dir).map_err(io(dir))?;
        }
    }
    copy(&repo.shell_dir().join("build"), &next)?;
    symlink(
        repo.shell_dir().join("node_modules"),
        next.join("node_modules"),
    )
    .map_err(io(&next))?;
    let manifest = next.join("package.json");
    if !manifest.exists() {
        fs::write(&manifest, "{ \"type\": \"module\" }\n").map_err(io(&manifest))?;
    }
    if out.exists() {
        fs::rename(out, &old).map_err(io(out))?;
    }
    fs::rename(&next, out).map_err(io(&next))?;
    if old.exists() {
        fs::remove_dir_all(&old).map_err(io(&old))?;
    }
    println!("preview built in {}", out.display());
    Ok(())
}

/// The preview `preview_build` left in `from`, on a fresh Lanterne: the
/// cluster started or restarted on the extension built, `cella_preview`
/// reset and seeded, the analytics shell on it, and the build served on it
/// in dev mode, whose sign-in offers the fixture members, until stopped.
/// Its keys being the fixture's, it is never published: `preview open`
/// reaches it through an SSH tunnel.
fn preview_serve(repo: &Repo, steps: &Steps, port: u16, from: &Path) -> Result {
    let unbuilt = |what: &Path| {
        Fail::new(format!(
            "{} holds no build: run `cella preview build` first",
            what.display()
        ))
    };
    let entry = fs::canonicalize(from.join("index.js")).map_err(|_| unbuilt(from))?;
    let ext = db::ext_dir(repo);
    if !ext.is_dir() {
        return Err(unbuilt(&ext));
    }
    let lanterne = data::fixture(repo, "lanterne")?;
    let dev = Dev::new(repo);
    dev.load(steps, &ext)?;
    // Its shell attaches the database the reset drops, so it goes first.
    let shell = db::shell(repo, None);
    shell.stop()?;
    repo.install(steps)?;
    steps.run(
        &format!("reset {PREVIEW}"),
        &mut dev.renew(PREVIEW, None, Some(&lanterne)),
        last_line,
    )?;
    dev.analytics(&shell, PREVIEW)?;
    let session = repo.data().join("session.key");
    key::session(&session)?;
    println!(
        "preview on http://127.0.0.1:{port}, dev mode, database {PREVIEW}: its sign-in offers the fixture members, so it is never in public: reach it by `cella preview open`"
    );
    let mut node = dev.on(PREVIEW, "node");
    node.arg(entry)
        .env("PORT", port.to_string())
        .env("HOST", "127.0.0.1")
        .env("PROTOCOL_HEADER", "x-forwarded-proto")
        .env("BODY_SIZE_LIMIT", "11M")
        .env("CELLA_DEV", "1")
        .env("CELLA_SESSION_KEY_FILE", &session);
    shell.env(&mut node);
    Steps::exec(&mut node)
}

/// Copies a directory whole, its links as links.
fn copy(from: &Path, to: &Path) -> Result {
    fs::create_dir_all(to).map_err(io(to))?;
    for entry in fs::read_dir(from).map_err(io(from))? {
        let entry = entry.map_err(io(from))?;
        let (src, dst) = (entry.path(), to.join(entry.file_name()));
        let kind = entry.file_type().map_err(io(&src))?;
        if kind.is_dir() {
            copy(&src, &dst)?;
        } else if kind.is_symlink() {
            symlink(fs::read_link(&src).map_err(io(&src))?, &dst).map_err(io(&dst))?;
        } else {
            fs::copy(&src, &dst).map_err(io(&src))?;
        }
    }
    Ok(())
}

fn io(path: &Path) -> impl Fn(std::io::Error) -> Fail + '_ {
    move |e| Fail::new(format!("{}: {e}", path.display()))
}
