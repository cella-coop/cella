//! The flake's pnpm dependencies against the lockfile: `fetchPnpmDeps` in
//! `flake.nix` names the hash of what the lockfile fetches, and a lockfile
//! change that leaves it stale fails only the release's package step,
//! which no other op builds. `cella check lock` builds them where the
//! lockfile, a manifest or the flake changed below main, and fails naming
//! the hash it got.

use std::io::{self, Write};
use std::process::Command;
use std::time::Instant;

use crate::reach;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps};

/// The derivation `flake.nix` fixes by the hash: `cella-org`'s pnpm
/// dependencies.
const DEPS: &str = ".#cella-org.pnpmDeps";

/// Builds the flake's pnpm dependencies where the diff from main touches
/// what they are made of, and fails where their hash is not the one
/// `flake.nix` names. Their output is fixed by its hash alone, so where
/// the store holds it already, built from an earlier lockfile, it is
/// rebuilt and compared (`--rebuild`), never taken as it is.
pub fn check(repo: &Repo) -> Result {
    let name = "lock";
    let start = Instant::now();
    print!("{name:<22} ");
    let _ = io::stdout().flush();
    let base = main(repo);
    if let Some(base) = &base {
        let files = reach::diff(&repo.root, base)?;
        if !files.iter().any(|f| makes(f)) {
            println!(
                "ok {:>5.1}s  the lockfile, the manifests and the flake are main's",
                start.elapsed().as_secs_f64()
            );
            return Ok(());
        }
    }
    let built = Steps::ok(
        Command::new("nix")
            .current_dir(&repo.root)
            .args(["path-info", DEPS]),
    )?;
    let mut build = Command::new("nix");
    build.current_dir(&repo.root).args(["build", "--no-link"]);
    if built {
        build.arg("--rebuild");
    }
    build.arg(DEPS);
    let out = build.output().map_err(|e| {
        println!("FAIL");
        Fail::new(format!("nix: {e}"))
    })?;
    if out.status.success() {
        println!(
            "ok {:>5.1}s  cella-org's pnpm dependencies build to the hash flake.nix names",
            start.elapsed().as_secs_f64()
        );
        return Ok(());
    }
    println!("FAIL");
    let err = String::from_utf8_lossy(&out.stderr);
    match mismatch(&err) {
        Some((named, got)) => Err(Fail::new(stale(&named, &got))),
        None => {
            let _ = io::stderr().write_all(&out.stderr);
            Err(Fail::new(format!("nix build {DEPS} failed")))
        }
    }
}

/// Main as the checkout holds it, `origin/main` or else `main`; none, and
/// every file counts as changed.
fn main(repo: &Repo) -> Option<String> {
    ["origin/main", "main"].into_iter().find_map(|rev| {
        let out = Command::new("git")
            .current_dir(&repo.root)
            .args(["rev-parse", "-q", "--verify", rev])
            .output()
            .ok()?;
        out.status.success().then(|| rev.to_owned())
    })
}

/// Whether a file is one the pnpm dependencies are made of: the lockfile,
/// the workspace, a manifest, or the flake that fetches them.
fn makes(file: &str) -> bool {
    matches!(
        file,
        "pnpm-lock.yaml" | "pnpm-workspace.yaml" | "flake.nix" | "flake.lock" | ".npmrc"
    ) || file == "package.json"
        || file.ends_with("/package.json")
}

/// The hash a fixed-output derivation named and the one it got, from nix's
/// refusal.
fn mismatch(err: &str) -> Option<(String, String)> {
    let after = |label: &str| {
        err.lines()
            .find_map(|l| l.trim().strip_prefix(label))
            .map(|h| h.trim().to_owned())
    };
    Some((after("specified:")?, after("got:")?))
}

/// What a stale hash is said as: the hash named, the hash got, and the fix.
fn stale(named: &str, got: &str) -> String {
    format!(
        "flake.nix names {named} for cella-org's pnpm dependencies, and the lockfile builds {got}: set fetchPnpmDeps's hash in flake.nix to {got} in the change that moves the lockfile"
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_lockfile_manifests_and_flake_make_the_dependencies() {
        for f in [
            "pnpm-lock.yaml",
            "pnpm-workspace.yaml",
            "package.json",
            "apps/docs/package.json",
            "apps/org/feats/expense/package.json",
            "flake.nix",
            "flake.lock",
        ] {
            assert!(makes(f), "{f}");
        }
        for f in [
            "apps/org/feats/expense/index.md",
            "apps/org/core/shells/cli/src/pnpm.rs",
            "tools/package.json.md",
            "Cargo.lock",
        ] {
            assert!(!makes(f), "{f}");
        }
    }

    /// The qualify of 24 Dec 2026: a lockfile changed with the hash left
    /// stale fails, naming the hash it got.
    #[test]
    fn a_stale_hash_fails_naming_the_hash_it_got() {
        let err = "\
error: hash mismatch in fixed-output derivation '/nix/store/1hxn9lbx80qjb1w5dvclf18w2bsfzrd8-cella-org-pnpm-deps.drv':
         specified: sha256-Eh40tEiSUlscPO62mOH1WsRhII802k1UUMfX+vJhcGQ=
            got:    sha256-yGWLU+RxW6WFo3B/yWdZlZHydP5GoNg6jAXHQE9QK1U=
";
        let (named, got) = mismatch(err).expect("a mismatch");
        assert_eq!(named, "sha256-Eh40tEiSUlscPO62mOH1WsRhII802k1UUMfX+vJhcGQ=");
        assert_eq!(got, "sha256-yGWLU+RxW6WFo3B/yWdZlZHydP5GoNg6jAXHQE9QK1U=");
        let said = stale(&named, &got);
        assert!(said.contains(&named) && said.contains(&got), "{said}");
    }

    #[test]
    fn another_failure_is_no_mismatch() {
        assert_eq!(
            mismatch("error: unable to download 'https://registry.npmjs.org/x'"),
            None
        );
    }
}
