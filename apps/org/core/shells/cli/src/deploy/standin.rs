//! `cella release deploy` and `cella release rollback` on a deployment
//! standing in for a host: the real commands, their ssh host, its `nix build
//! --override-input`, `nix copy`, dump, generation switch and proof by a real
//! URL, run against a host that is a directory. A stand-in ssh runs each script here with the
//! host's paths, `/nix/var/nix/profiles`, `/run/current-system` and
//! `/root/`, mapped into that directory, and serves `nix copy` from this
//! store, which is the host's too; the deployment is a flake whose host
//! `standin` is built from its `cella` input, and the host's app answers on
//! a port of its own from the system it runs.

use super::{Deploy, Host, Ssh, git, release, rollback, running};
use crate::release::{NOTES, passed};
use crate::repo::Repo;
use std::cell::RefCell;
use std::fs;
use std::io::{Read, Write};
use std::net::TcpListener;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};
use ureq::Agent;

thread_local! {
    /// The stand-in's programs and the host's directory, for this test's
    /// thread alone.
    static STANDIN: RefCell<Option<(PathBuf, PathBuf)>> = const { RefCell::new(None) };
}

/// `program` with the stand-in's ssh first on its path and the host's
/// directory in `STANDIN`, where a stand-in is set.
pub(super) fn via(program: &str) -> Option<Command> {
    STANDIN.with_borrow(|s| {
        let (bin, host) = s.as_ref()?;
        let path = std::env::var_os("PATH").unwrap_or_default();
        let mut paths = vec![bin.clone()];
        paths.extend(std::env::split_paths(&path));
        let mut cmd = Command::new(program);
        cmd.env("PATH", std::env::join_paths(paths).ok()?)
            .env("STANDIN", host);
        Some(cmd)
    })
}

/// The host's ssh: its options passed over, `-O` refused as no master
/// connection, `LocalCommand` run as ssh runs it once connected, and the
/// script logged as it came, then run with the host's paths mapped into
/// `$STANDIN`.
const SSH: &str = r#"#!/usr/bin/env bash
host= lc= cmd=()
while [ $# -gt 0 ]; do
  case "$1" in
    -O) exit 255;;
    -oLocalCommand=*) lc="${1#-oLocalCommand=}"; shift;;
    -o|-p|-i|-l|-F) shift 2;;
    --) shift; cmd+=("$@"); break;;
    -*) shift;;
    *) if [ -z "$host" ]; then host=$1; else cmd+=("$1"); fi; shift;;
  esac
done
[ "$host" = standin ] || { echo "no host $host" >&2; exit 255; }
script="${cmd[*]}"
printf '%s\n' "$script" >> "$STANDIN/ssh.log"
script=${script//\/nix\/var\/nix\/profiles/$STANDIN/profiles}
script=${script//\/run\/current-system/$STANDIN/run/current-system}
script=${script//\/root\//$STANDIN/root/}
[ -n "$lc" ] && sh -c "$lc"
exec bash -c "$script"
"#;

/// The deployment: host `standin` built from its `cella` input, its system
/// saying the commit it was built from, dumping by writing its file,
/// switched to by pointing the host's running system at itself, and broken,
/// its app's page failing, where its cella holds a file `broken`.
const FLAKE: &str = r#"{
  inputs.cella = { url = "git+file://@cella@"; flake = false; };
  inputs.nixpkgs.url = "@nixpkgs@";
  outputs = { cella, nixpkgs, ... }:
    let pkgs = nixpkgs.legacyPackages.@system@; in {
      nixosConfigurations.standin.config.system.build.toplevel =
        pkgs.runCommand "standin-${cella.shortRev}" { } ''
          mkdir -p $out/bin $out/etc/cella
          echo ${cella.rev} > $out/etc/cella/release
          ${if builtins.pathExists "${cella}/broken" then "touch $out/etc/cella/broken" else ""}
          printf '#!${pkgs.runtimeShell}\necho dump > "$1"\n' > $out/etc/cella/dump
          printf '#!${pkgs.runtimeShell}\nln -sfn %s "$STANDIN/run/current-system"\n' $out > $out/bin/switch-to-configuration
          chmod +x $out/etc/cella/dump $out/bin/switch-to-configuration
        '';
    };
}
"#;

/// The stand-in's `cella smoke`: the page answering.
const SMOKE: &str = "const r = await fetch(process.argv[2]);\nprocess.exit(r.ok ? 0 : 1);\n";

/// The nixpkgs cella's own flake locks, so the deployment builds from what
/// this store holds already.
fn nixpkgs() -> String {
    let lock = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../../../flake.lock");
    let lock: serde_json::Value = serde_json::from_str(&fs::read_to_string(lock).unwrap()).unwrap();
    let node = lock["nodes"]["root"]["inputs"]["nixpkgs"].as_str().unwrap();
    let locked = &lock["nodes"][node]["locked"];
    let field = |k: &str| locked[k].as_str().unwrap().to_owned();
    assert_eq!(field("type"), "github");
    let hash = field("narHash")
        .replace('+', "%2B")
        .replace('/', "%2F")
        .replace('=', "%3D");
    format!(
        "github:{}/{}/{}?narHash={hash}",
        field("owner"),
        field("repo"),
        field("rev")
    )
}

fn repo(root: &Path) {
    fs::create_dir_all(root).unwrap();
    for args in [
        &["init", "-q", "-b", "main"][..],
        &["config", "user.email", "test@cella.coop"],
        &["config", "user.name", "test"],
    ] {
        git(root, args).unwrap();
    }
}

fn commit(root: &Path, files: &[(&str, &str)], message: &str) -> String {
    for (file, text) in files {
        let path = root.join(file);
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(path, text).unwrap();
    }
    git(root, &["add", "."]).unwrap();
    git(root, &["commit", "-q", "-m", message]).unwrap();
    git(root, &["rev-parse", "HEAD"]).unwrap()
}

fn qualify(root: &Path, sha: &str) {
    let text = "verdict: pass\nat: 2026-12-20T00:00:00Z\n";
    assert!(passed(text));
    git(
        root,
        &["notes", "--ref", NOTES, "add", "-f", "-m", text, sha],
    )
    .unwrap();
}

/// The host's app on a port of its own: `/_cella/release` answers the
/// running system's commit unless `silent`, and its page fails where that
/// system is broken.
fn app(host: PathBuf, silent: Arc<AtomicBool>) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}", listener.local_addr().unwrap());
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let mut asked = Vec::new();
            let mut buf = [0u8; 1024];
            while !asked.windows(4).any(|w| w == b"\r\n\r\n") {
                match stream.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => asked.extend_from_slice(&buf[..n]),
                }
            }
            let line = String::from_utf8_lossy(&asked);
            let system = host.join("run/current-system/etc/cella");
            let (status, body) = if line.starts_with("GET /_cella/release ") {
                match fs::read_to_string(system.join("release")) {
                    Ok(sha) if !silent.load(Ordering::SeqCst) => ("200 OK", sha),
                    _ => ("503 Service Unavailable", String::new()),
                }
            } else if system.join("broken").exists() {
                ("500 Internal Server Error", "broken".to_owned())
            } else {
                ("200 OK", "cella".to_owned())
            };
            let _ = write!(
                stream,
                "HTTP/1.1 {status}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                body.len()
            );
        }
    });
    url
}

fn log(host: &Path) -> Vec<String> {
    fs::read_to_string(host.join("ssh.log"))
        .unwrap_or_default()
        .lines()
        .map(str::to_owned)
        .collect()
}

fn dumps(host: &Path) -> Vec<String> {
    let mut names: Vec<String> = fs::read_dir(host.join("root"))
        .unwrap()
        .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    names.sort();
    names
}

fn untouched(root: &Path) {
    assert_eq!(
        git(root, &["status", "--porcelain", "--ignored"]).unwrap(),
        "",
        "{} is written to",
        root.display()
    );
}

#[test]
fn a_release_is_deployed_proven_switched_back_refused_and_rolled_back_on_a_stand_in_host() {
    let dir = std::env::temp_dir().join(format!("cella-standin-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    let (cella, deployment, host, bin) = (
        dir.join("cella"),
        dir.join("deploy"),
        dir.join("host"),
        dir.join("bin"),
    );
    for d in ["profiles", "run", "root"] {
        fs::create_dir_all(host.join(d)).unwrap();
    }
    fs::create_dir_all(&bin).unwrap();
    fs::write(bin.join("ssh"), SSH).unwrap();
    assert!(
        Command::new("chmod")
            .args(["+x", "ssh"])
            .current_dir(&bin)
            .status()
            .unwrap()
            .success()
    );

    repo(&cella);
    let a = commit(&cella, &[("tools/smoke.mjs", SMOKE)], "a");
    let b = commit(&cella, &[("b", "b")], "b");
    let c = commit(&cella, &[("broken", "")], "c");
    let d = commit(&cella, &[("d", "d")], "d");
    for sha in [&a, &b, &c] {
        qualify(&cella, sha);
    }

    repo(&deployment);
    let system = format!("{}-linux", std::env::consts::ARCH);
    fs::write(
        deployment.join("flake.nix"),
        FLAKE
            .replace("@cella@", &cella.display().to_string())
            .replace("@nixpkgs@", &nixpkgs())
            .replace("@system@", &system),
    )
    .unwrap();
    git(&deployment, &["add", "flake.nix"]).unwrap();
    assert!(
        Command::new("nix")
            .args(["flake", "lock", "--quiet"])
            .current_dir(&deployment)
            .status()
            .unwrap()
            .success()
    );
    git(&deployment, &["add", "flake.lock"]).unwrap();
    git(&deployment, &["commit", "-q", "-m", "standin"]).unwrap();

    STANDIN.set(Some((bin.clone(), host.clone())));
    let silent = Arc::new(AtomicBool::new(false));
    let urls = vec![app(host.clone(), silent.clone())];
    let checkout = Repo {
        root: cella.clone(),
        packaged: false,
    };
    let ssh = Ssh {
        repo: &checkout,
        deploy: Some(&deployment),
        host: "standin",
        scope: false,
        agent: Agent::config_builder()
            .http_status_as_error(false)
            .timeout_global(Some(Duration::from_secs(10)))
            .build()
            .new_agent(),
    };
    let deploy = |rev: &str| -> crate::run::Result {
        release(
            &cella,
            &ssh,
            &Deploy {
                rev,
                urls: &urls,
                patience: Duration::from_secs(10),
                pause: Duration::from_millis(100),
                after: None,
            },
        )
    };

    // The host runs a's system, put on it as a deploy puts one.
    let at_a = ssh.build(&a).unwrap();
    ssh.switch(&at_a).unwrap();
    assert_eq!(running(&ssh, &urls), Some((a.clone(), "by its app")));
    // Three dumps of earlier deploys, the oldest of which the next one drops.
    for (n, name) in ["2026-12-01", "2026-12-02", "2026-12-03"]
        .iter()
        .enumerate()
    {
        let file = fs::File::create(host.join(format!("root/pre-deploy-{name}.sql.zst"))).unwrap();
        file.set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(1_000 * (n as u64 + 1)))
            .unwrap();
    }

    // b is built by the deployment with cella at b, copied, dumped before
    // the switch, switched to by the profile and proven live at its URL.
    deploy(&b).unwrap();
    let at_b = ssh.build(&b).unwrap();
    assert_ne!(at_b, at_a, "cella's commit is its system's");
    let gens = ssh.generations().unwrap();
    assert_eq!(gens.running, at_b);
    assert_eq!(gens.list, vec![(1, at_a.clone()), (2, at_b.clone())]);
    assert_eq!(running(&ssh, &urls), Some((b.clone(), "by its app")));
    let said = log(&host);
    assert!(
        said.contains(&"nix-store --serve --write".to_owned()),
        "{said:?}"
    );
    let dumped = said
        .iter()
        .position(|l| l.contains(&format!("{at_b}/etc/cella/dump")));
    let switched = said.iter().position(|l| {
        l == &format!("nix-env -p /nix/var/nix/profiles/system --set {at_b} && {at_b}/bin/switch-to-configuration switch")
    });
    assert!(
        dumped.is_some() && dumped < switched,
        "dumped before the switch: {said:?}"
    );
    let kept = dumps(&host);
    assert_eq!(kept.len(), 3, "the newest three dumps are kept: {kept:?}");
    assert!(!kept.contains(&"pre-deploy-2026-12-01.sql.zst".to_owned()));

    // c's page fails: it is switched back a generation, and not tried again.
    let fail = deploy(&c).unwrap_err();
    assert_eq!(fail.code, 1);
    let msg = fail.msg.unwrap();
    assert!(
        msg.contains(&format!("cella smoke on {} failed", urls[0]))
            && msg.contains("switched back"),
        "{msg}"
    );
    let at_c = ssh.build(&c).unwrap();
    let gens = ssh.generations().unwrap();
    assert_eq!(gens.running, at_b, "the host runs what it ran");
    assert_eq!(
        gens.list,
        vec![
            (1, at_a.clone()),
            (2, at_b.clone()),
            (3, at_c.clone()),
            (4, at_b.clone())
        ]
    );
    assert_eq!(running(&ssh, &urls), Some((b.clone(), "by its app")));
    let said = log(&host).len();
    deploy(&c).unwrap();
    assert_eq!(log(&host).len(), said + 1, "only the generations read");
    assert_eq!(ssh.generations().unwrap(), gens);

    // d has no verdict: refused before it is built or the host is reached.
    let said = log(&host).len();
    let msg = deploy(&d).unwrap_err().msg.unwrap();
    assert!(msg.contains("no verdict is recorded"), "{msg}");
    assert_eq!(log(&host).len(), said);
    assert_eq!(ssh.generations().unwrap(), gens);

    // A rollback is given no deployment, as `cella release rollback` is.
    let bare = Ssh {
        repo: &checkout,
        deploy: None,
        host: "standin",
        scope: false,
        agent: ssh.agent.clone(),
    };
    let roll = |patience: Duration| {
        rollback(
            &bare,
            &Deploy {
                rev: "",
                urls: &urls,
                patience,
                pause: Duration::from_millis(100),
                after: None,
            },
        )
    };

    // After a failed deploy the host runs the last system proven live, and
    // there is nothing to go back to.
    let said = log(&host).len();
    let msg = roll(Duration::from_secs(10)).unwrap_err().msg.unwrap();
    assert!(msg.contains("nothing to go back to"), "{msg}");
    assert!(
        !log(&host)[said..].iter().any(|l| l.contains("--set")),
        "nothing is switched"
    );

    // e is proven live after b: a rollback dumps the cluster by the running
    // system's dump, switches back to b's system by the real generation
    // switch and proves it by b's release at the URL and the smoke.
    git(&cella, &["rm", "-q", "broken"]).unwrap();
    let e = commit(&cella, &[("e", "e")], "e");
    qualify(&cella, &e);
    deploy(&e).unwrap();
    let at_e = ssh.build(&e).unwrap();
    assert_eq!(running(&ssh, &urls), Some((e.clone(), "by its app")));
    let said = log(&host).len();
    roll(Duration::from_secs(10)).unwrap();
    let gens = ssh.generations().unwrap();
    assert_eq!(gens.running, at_b, "the host runs b's system again");
    assert_eq!(
        gens.list[4..],
        [(5, at_e.clone()), (6, at_b.clone())],
        "b's system as the profile's next generation"
    );
    assert_eq!(gens.current, 6);
    assert_eq!(running(&ssh, &urls), Some((b.clone(), "by its app")));
    let rolled = &log(&host)[said..];
    let dumped = rolled
        .iter()
        .position(|l| l.contains(&format!("{at_e}/etc/cella/dump")));
    let switched = rolled.iter().position(|l| {
        l == &format!("nix-env -p /nix/var/nix/profiles/system --set {at_b} && {at_b}/bin/switch-to-configuration switch")
    });
    assert!(
        dumped.is_some() && dumped < switched,
        "dumped before the switch: {rolled:?}"
    );
    assert!(
        !rolled.iter().any(|l| l.contains("nix-store --serve")),
        "a rollback copies nothing: {rolled:?}"
    );
    assert_eq!(dumps(&host).len(), 3, "the newest three dumps are kept");

    // The system it left is one switched back from: a deploy of e builds
    // and switches nothing, and a second rollback is refused.
    let said = log(&host).len();
    deploy(&e).unwrap();
    assert_eq!(log(&host).len(), said + 1, "only the generations read");
    let msg = roll(Duration::from_secs(10)).unwrap_err().msg.unwrap();
    assert!(msg.contains("nothing to go back to"), "{msg}");
    assert_eq!(ssh.generations().unwrap(), gens);

    // f is proven live after b; a rollback to b whose app never answers is
    // switched to f again, what ran.
    let f = commit(&cella, &[("f", "f")], "f");
    qualify(&cella, &f);
    deploy(&f).unwrap();
    let at_f = ssh.build(&f).unwrap();
    silent.store(true, Ordering::SeqCst);
    let fail = roll(Duration::from_secs(1)).unwrap_err();
    assert_eq!(fail.code, 1);
    let msg = fail.msg.unwrap();
    assert!(
        msg.contains("did not answer") && msg.contains("switched back"),
        "{msg}"
    );
    let gens = ssh.generations().unwrap();
    assert_eq!(gens.running, at_f, "the host runs what it ran");
    assert_eq!(
        gens.list[6..],
        [(7, at_f.clone()), (8, at_b.clone()), (9, at_f.clone())]
    );

    // What runs is read from the app, else from the running system.
    assert_eq!(
        running(&ssh, &urls),
        Some((f.clone(), "by its running system"))
    );

    untouched(&cella);
    untouched(&deployment);
    STANDIN.set(None);
    let _ = fs::remove_dir_all(&dir);
}
