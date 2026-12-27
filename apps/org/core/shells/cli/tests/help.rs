//! Every command in the tree answers `--help`, through the built binary.

use std::process::Command;

use cella_cli::cli::Cli;
use clap::CommandFactory;

fn paths(cmd: &clap::Command, prefix: &[String], out: &mut Vec<Vec<String>>) {
    out.push(prefix.to_vec());
    for sub in cmd.get_subcommands().filter(|s| s.get_name() != "help") {
        let mut path = prefix.to_vec();
        path.push(sub.get_name().to_owned());
        paths(sub, &path, out);
    }
}

#[test]
fn tree_is_consistent() {
    Cli::command().debug_assert();
}

#[test]
fn every_command_has_help() {
    let mut all = Vec::new();
    paths(&Cli::command(), &[], &mut all);
    assert!(all.len() > 10, "the tree has {} commands", all.len());
    for path in all {
        let out = Command::new(env!("CARGO_BIN_EXE_cella"))
            .args(&path)
            .arg("--help")
            .output()
            .unwrap();
        let text = String::from_utf8_lossy(&out.stdout);
        assert!(
            out.status.success(),
            "cella {} --help failed",
            path.join(" ")
        );
        assert!(
            text.contains("Usage: cella"),
            "cella {} --help: {text}",
            path.join(" ")
        );
    }
}

/// A word that is no built-in command names a slice's call, so on a
/// terminal that knows no scope it is a usage error, said before anything
/// is sent.
#[test]
fn unknown_command_fails() {
    let dir = std::env::temp_dir().join(format!("cella-unknown-{}", std::process::id()));
    let out = Command::new(env!("CARGO_BIN_EXE_cella"))
        .arg("frobnicate")
        .env("XDG_CONFIG_HOME", &dir)
        .output()
        .unwrap();
    assert_eq!(out.status.code(), Some(2));
}

#[test]
fn key_init_is_owner_only_and_never_overwrites() {
    use std::os::unix::fs::PermissionsExt;

    let dir = std::env::temp_dir().join(format!("cella-key-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let path = dir.join("scope.key");
    let run = || {
        Command::new(env!("CARGO_BIN_EXE_cella"))
            .args(["key", "init"])
            .arg(&path)
            .output()
            .unwrap()
    };
    assert!(run().status.success());
    let meta = std::fs::metadata(&path).unwrap();
    assert_eq!(meta.len(), 64);
    assert_eq!(meta.permissions().mode() & 0o777, 0o600);
    let again = run();
    assert!(!again.status.success());
    assert!(String::from_utf8_lossy(&again.stderr).contains("never overwritten"));
    std::fs::remove_dir_all(&dir).unwrap();
}

/// A slice whose name is a built-in command's hangs its calls under it,
/// beside the built-in subcommands (architecture/shells.md, "User commands"), so
/// no installed call, read from every slice's `models/commands.ts`, takes
/// a built-in subcommand's name.
#[test]
fn no_call_takes_a_built_in_subcommand_s_name() {
    fn walk(dir: &std::path::Path, out: &mut Vec<std::path::PathBuf>) {
        for e in std::fs::read_dir(dir).unwrap().flatten() {
            let path = e.path();
            let name = e.file_name();
            if path.is_dir() && name != "node_modules" && name != "target" && name != "build" {
                walk(&path, out);
            } else if path.ends_with("shared/models/commands.ts") {
                out.push(path);
            }
        }
    }
    let app = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("../../..");
    let mut files = Vec::new();
    walk(&app, &mut files);
    assert!(files.len() > 10, "read {} slices' actions", files.len());
    let cli = Cli::command();
    let mut calls = 0;
    for file in files {
        let text = std::fs::read_to_string(&file).unwrap();
        for op in text.split('\'').filter(|s| {
            let parts: Vec<&str> = s.split(':').collect();
            parts.len() == 3
                && parts
                    .iter()
                    .all(|p| !p.is_empty() && p.chars().all(|c| c.is_ascii_lowercase() || c == '-'))
        }) {
            let [slice, _, verb] = op.split(':').collect::<Vec<_>>()[..] else {
                continue;
            };
            calls += 1;
            if let Some(built) = cli.find_subcommand(slice) {
                assert!(
                    built.find_subcommand(verb).is_none(),
                    "{op} would be served as `cella {slice} {verb}`, a built-in subcommand ({})",
                    file.display()
                );
            }
        }
    }
    assert!(calls > 50, "read {calls} calls");
}
