use std::path::Path;

use crate::cli::Part;
use crate::docs;
use crate::pnpm;
use crate::pruned;
use crate::reach;
use crate::repo::Repo;
use crate::run::{Result, Steps, last_line, quiet};
use crate::site;
use crate::test;

/// What a commit must pass, or one part of it; no database. `org` is every
/// part but the site's and the docs', so the gates run the org's check, the
/// site's and the docs' apart, each kept by what it reads. With `since`, the
/// pruned feats and joints only the diff from that revision reaches
/// ([`reach::pruned_reached`]), the pruned build of core alone and every
/// other part whatever it touches.
pub fn run(
    repo: &Repo,
    steps: &Steps,
    part: Option<Part>,
    no_sql: bool,
    since: Option<&str>,
) -> Result {
    let org = |apart: bool| {
        let mut parts = vec![
            Part::Lock,
            Part::Feats,
            Part::Fixtures,
            Part::Registry,
            Part::Public,
            Part::Flows,
            Part::Types,
            Part::Shell,
            Part::Pruned,
            Part::Brand,
            Part::Spelling,
            Part::Cites,
            Part::Updated,
        ];
        if apart {
            parts.extend([Part::Site, Part::Docs]);
        }
        parts.push(Part::Rust);
        parts
    };
    let parts = match part {
        None => org(true),
        Some(Part::Org) => org(false),
        Some(p) => vec![p],
    };
    if parts.iter().any(|p| !matches!(p, Part::Rust | Part::Lock)) {
        repo.install(steps)?;
    }
    for part in parts {
        match part {
            Part::Feats => {
                let mut cmd = repo.node("feat-check.mjs");
                if no_sql {
                    cmd.arg("--no-sql");
                }
                cmd.arg(&repo.root);
                steps.run("feats", &mut [cmd], last_line)?;
                test::smoke(repo)?;
            }
            Part::Fixtures => {
                let mut cmd = repo.node("fixture-check.mjs");
                cmd.arg(&repo.root);
                steps.run("fixtures", &mut [cmd], last_line)?;
            }
            Part::Registry => {
                let mut cmd = repo.node("registry.mjs");
                cmd.arg("--check").arg(&repo.root);
                steps.run("registry", &mut [cmd], last_line)?;
            }
            Part::Public => {
                let mut cmd = repo.node("public.mjs");
                cmd.arg("--check");
                if no_sql {
                    cmd.arg("--no-sql");
                }
                cmd.arg(&repo.root);
                steps.run("public", &mut [cmd], last_line)?;
            }
            Part::Flows => {
                let mut cmd = repo.node("flows.mjs");
                cmd.arg("--check").arg(&repo.root);
                steps.run("flows", &mut [cmd], last_line)?;
            }
            Part::Types => {
                let mut cmd = repo.cmd("tsc");
                cmd.args(["-p", "."]);
                steps.run("types", &mut [cmd], quiet)?;
            }
            Part::Shell => {
                // svelte-check reads the shell's tsconfig, which takes in every
                // slice's client layers; sync first writes the tsconfig it extends.
                let mut sync = repo.shell("svelte-kit");
                sync.arg("sync");
                let mut check = repo.shell("svelte-check");
                check.args([
                    "--tsconfig",
                    "./tsconfig.json",
                    "--fail-on-warnings",
                    "--output",
                    "machine",
                ]);
                steps.run("shell", &mut [sync, check], last_line)?;
            }
            Part::Pruned => {
                pruned::build(repo, steps)?;
                let touched = match since {
                    Some(rev) => {
                        let files = reach::diff(&repo.root, rev)?;
                        println!("{:<22} {} files since {rev}", "pruned since", files.len());
                        Some(reach::select(&files).slices)
                    }
                    None => None,
                };
                pruned::alone(repo, touched.as_ref())?;
            }
            Part::Brand => {
                let mut cmd = repo.node("brand.mjs");
                cmd.arg("--check").arg(&repo.root);
                steps.run("brand", &mut [cmd], last_line)?;
            }
            Part::Spelling => {
                let mut cmd = repo.node("spelling.mjs");
                cmd.arg(&repo.root);
                steps.run("spelling", &mut [cmd], last_line)?;
            }
            Part::Cites => {
                let mut cmd = repo.node("cites.mjs");
                cmd.arg(&repo.root);
                steps.run("cites", &mut [cmd], last_line)?;
            }
            Part::Updated => {
                let mut cmd = repo.node("updated.mjs");
                cmd.arg(&repo.root);
                steps.run("updated", &mut [cmd], last_line)?;
            }
            Part::Lock => pnpm::check(repo)?,
            Part::Site => site::check(repo, steps)?,
            Part::Docs => docs::check(repo, steps)?,
            Part::Org => unreachable!("org is its parts, listed above"),
            Part::Rust => {
                if let Some(rev) = since {
                    let files = reach::diff(&repo.root, rev)?;
                    if !files.iter().any(|f| reach::rusty(&repo.root, f)) {
                        println!(
                            "{:<22} the diff from {rev} touches nothing cargo reads",
                            "left out rust"
                        );
                        continue;
                    }
                }
                let mut check = repo.cmd("cargo");
                check.args(["check", "--workspace", "--quiet"]);
                steps.run("cargo check", &mut [check], quiet)?;
                let mut clippy = repo.cmd("cargo");
                clippy.args([
                    "clippy",
                    "--workspace",
                    "--no-deps",
                    "--quiet",
                    "--",
                    "-D",
                    "warnings",
                    "-A",
                    "clippy::pedantic",
                ]);
                steps.run("clippy", &mut [clippy], quiet)?;
                // A host's build, made without the developer commands: it builds
                // clean, has none of them and refuses the dev server; then a
                // developer build has every one of them
                let mut host = repo.cmd("cargo");
                host.args([
                    "clippy",
                    "-p",
                    "cella-cli",
                    "--no-default-features",
                    "--no-deps",
                    "--quiet",
                    "--",
                    "-D",
                    "warnings",
                    "-A",
                    "clippy::pedantic",
                ]);
                let mut held = repo.cmd("cargo");
                held.args([
                    "test",
                    "-p",
                    "cella-cli",
                    "--no-default-features",
                    "--lib",
                    "--quiet",
                ]);
                let mut dev = repo.cmd("cargo");
                dev.args([
                    "test",
                    "-p",
                    "cella-cli",
                    "--lib",
                    "--quiet",
                    "developer_commands_exist_only_in_a_developer_build",
                ]);
                steps.run("host build", &mut [host, held, dev], quiet)?;
            }
        }
    }
    Ok(())
}

/// Writes the shell's registry from an org's `app.toml`, `apps/org/app.toml`
/// unless `app` names another; or, with `view`, prints what each installed
/// slice holds for that jurisdiction, writing nothing.
pub fn registry(repo: &Repo, steps: &Steps, app: Option<&Path>, view: Option<&str>) -> Result {
    let mut cmd = repo.node("registry.mjs");
    if let Some(app) = app {
        cmd.arg("--app").arg(app);
    }
    if let Some(country) = view {
        cmd.arg("--view").arg(country).arg(&repo.root);
        return Steps::exec(&mut cmd);
    }
    cmd.arg(&repo.root);
    steps.run("registry", &mut [cmd], last_line)
}

/// Writes the brand's generated files from its house.json.
pub fn brand(repo: &Repo, steps: &Steps) -> Result {
    repo.install(steps)?;
    let mut cmd = repo.node("brand.mjs");
    cmd.arg(&repo.root);
    steps.run("brand", &mut [cmd], last_line)
}

/// Records an expansion of the public contracts in apps/org/public.json,
/// refusing a public op, or a member of its request, that went or changed;
/// a new domain event or version in apps/org/events.json, refusing one
/// that went or whose shape changed; and a new legal mandate in
/// apps/org/legal.json, refusing one that went or changed.
pub fn public(repo: &Repo, steps: &Steps) -> Result {
    repo.install(steps)?;
    let mut cmd = repo.node("public.mjs");
    cmd.arg(&repo.root);
    steps.run("public", &mut [cmd], last_line)?;
    let mut cmd = repo.node("events.mjs");
    cmd.arg(&repo.root);
    steps.run("events", &mut [cmd], last_line)?;
    let mut cmd = repo.node("legal.mjs");
    cmd.arg(&repo.root);
    steps.run("legal", &mut [cmd], last_line)
}

/// Writes apps/org/flows.json from what the guards read: each op's ends, the
/// feats its guards read, and the guards that read each.
pub fn flows(repo: &Repo, steps: &Steps) -> Result {
    repo.install(steps)?;
    let mut cmd = repo.node("flows.mjs");
    cmd.arg(&repo.root);
    steps.run("flows", &mut [cmd], last_line)
}
