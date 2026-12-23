use std::process::Command;

use crate::cli::Docs;
use crate::repo::Repo;
use crate::run::{Result, Steps, last_line};
use crate::site::remove;
use crate::test;

/// The docs shell, `apps/docs`: Astro's dev server, or its static build
/// into `apps/docs/dist`.
pub fn run(repo: &Repo, steps: &Steps, command: Docs) -> Result {
    repo.install(steps)?;
    match command {
        Docs::Dev { port } => {
            println!("docs on http://localhost:{port}, dev mode");
            let mut dev = astro(repo);
            dev.args(["dev", "--port"]).arg(port.to_string());
            Steps::exec(&mut dev)
        }
        Docs::Build => {
            let mut build = astro(repo);
            build.arg("build");
            steps.run("docs", &mut [build], last_line)?;
            println!("built {}", repo.docs_dir().join("dist").display());
            Ok(())
        }
    }
}

/// `cella check docs`: the docs' part of the spelling check
/// (`tools/spelling.mjs --docs`), `astro check`, then a build into a
/// directory of its own under `.data`, on the checkout's filesystem since
/// Astro moves its assets there by rename, removed after, so the check
/// leaves `dist` as it found it; then the link check over that build
/// (`tools/docs-links.mjs`: every internal link of every page reaches a
/// page or a file of it), then the feats check (`tools/docs-feats.mjs`:
/// every feat of the org app has a guide page naming it in its `feats` and
/// a row of the features table, and every name a page's `feats` holds is a
/// feat), then the docs' tools' tests
/// (`tools/_tests/docs-*.test.mjs`), which the org's check and tests leave
/// to it, so they read nothing of the docs shell.
pub fn check(repo: &Repo, steps: &Steps) -> Result {
    let mut spelling = repo.node("spelling.mjs");
    spelling.arg("--docs").arg(&repo.root);
    steps.run("docs spelling", &mut [spelling], last_line)?;
    let out = repo
        .data()
        .join(format!("docs-check-{}", std::process::id()));
    let mut check = astro(repo);
    check.arg("check");
    let mut build = astro(repo);
    build.arg("build").arg("--outDir").arg(&out);
    let mut links = repo.node("docs-links.mjs");
    links.arg(repo.docs_dir()).arg(&out);
    let mut feats = repo.node("docs-feats.mjs");
    feats.arg(&repo.root);
    let result = steps
        .run("docs", &mut [check, build], last_line)
        .and_then(|()| steps.run("docs links", &mut [links], last_line))
        .and_then(|()| steps.run("docs feats", &mut [feats], last_line));
    remove(&out)?;
    result?;
    let mut tests = repo.cmd("node");
    tests.arg("--test");
    if !steps.verbose {
        tests.arg("--test-reporter=tap");
    }
    tests.args(test::tool_tests(repo, Some("docs"))?);
    steps.run("docs tools", &mut [tests], test::tap)
}

/// The docs shell's `astro`, run from its directory, its telemetry off as
/// the site's is.
fn astro(repo: &Repo) -> Command {
    let mut cmd = Command::new("pnpm");
    cmd.current_dir(repo.docs_dir())
        .args(["exec", "astro"])
        .env("ASTRO_TELEMETRY_DISABLED", "1");
    cmd
}
