//! `cella preview open`: the preview a host serves on its loopback alone,
//! reached from the operator's machine through an SSH tunnel and opened in
//! the browser (operations.md, Releases). Only one who reaches the host by
//! SSH reaches the preview; the tunnel closes when the command exits.

use std::net::{TcpListener, TcpStream};
use std::process::Command;
use std::thread::sleep;
use std::time::Duration;

use crate::config;
use crate::run::{Fail, Result};

/// The preview a host serves: on `host`, else the `preview` the operator's
/// config names, at its loopback's `port`, forwarded to this machine's
/// loopback `local`, the preview's own port unset; the browser opened on
/// it unless `browser` is false; held until ssh ends or the command is
/// stopped, which stops ssh with it.
pub fn open(host: Option<String>, port: u16, local: Option<u16>, browser: bool) -> Result {
    let host = match host {
        Some(host) => host,
        None => config::named("preview", "--host", "the host serving the preview")?,
    };
    let local = local.unwrap_or(port);
    let args = tunnel(&host, port, local)?;
    // A port in use would take the browser's request before ssh failed to forward it.
    TcpListener::bind(("127.0.0.1", local)).map_err(|e| {
        Fail::new(format!(
            "127.0.0.1:{local} on this machine: {e}; name a free port with --local"
        ))
    })?;
    let mut ssh = Command::new("ssh");
    ssh.args(&args);
    let mut child = ssh.spawn().map_err(|e| Fail::new(format!("ssh: {e}")))?;
    // ssh may ask for a passphrase first, so it is waited on as long as it runs.
    loop {
        if let Some(status) = child
            .try_wait()
            .map_err(|e| Fail::new(format!("ssh: {e}")))?
        {
            return Err(Fail::new(format!(
                "ssh to {host} ended before the tunnel opened ({status})"
            )));
        }
        if TcpStream::connect(("127.0.0.1", local)).is_ok() {
            break;
        }
        sleep(Duration::from_millis(200));
    }
    let url = format!("http://127.0.0.1:{local}/");
    println!("preview of {host}:{port} on {url}; stop this command to close the tunnel");
    if browser && !opened(&url) {
        println!("no browser opened: open {url}");
    }
    let status = child.wait().map_err(|e| Fail::new(format!("ssh: {e}")))?;
    if status.success() {
        return Ok(());
    }
    Err(Fail::new(format!("the tunnel to {host} closed ({status})")))
}

/// The ssh arguments of a tunnel from this machine's loopback `local` to
/// the host's loopback `port`: no remote command, and a forward that fails
/// ends ssh. A host is a name ssh resolves, never an option.
fn tunnel(host: &str, port: u16, local: u16) -> Result<Vec<String>> {
    let named = !host.is_empty()
        && !host.starts_with('-')
        && host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_' | '@'));
    if !named {
        return Err(Fail::new(format!(
            "{host:?} is no ssh host: name one as ssh does, as `bacillus` or `me@bacillus`"
        )));
    }
    Ok([
        "-N",
        "-o",
        "ExitOnForwardFailure=yes",
        "-L",
        &format!("127.0.0.1:{local}:127.0.0.1:{port}"),
        host,
    ]
    .map(str::to_owned)
    .to_vec())
}

/// Opens `url` in the browser `BROWSER` names, else the system's.
fn opened(url: &str) -> bool {
    let program = std::env::var("BROWSER")
        .ok()
        .filter(|b| !b.is_empty())
        .unwrap_or_else(|| {
            if cfg!(target_os = "macos") {
                "open"
            } else {
                "xdg-open"
            }
            .to_owned()
        });
    Command::new(program)
        .arg(url)
        .status()
        .is_ok_and(|s| s.success())
}

#[cfg(test)]
mod tests {
    use super::tunnel;

    #[test]
    fn the_tunnel_forwards_loopback_to_loopback() {
        assert_eq!(
            tunnel("me@bacillus", 4173, 4180).unwrap(),
            [
                "-N",
                "-o",
                "ExitOnForwardFailure=yes",
                "-L",
                "127.0.0.1:4180:127.0.0.1:4173",
                "me@bacillus"
            ]
        );
    }

    #[test]
    fn a_host_is_never_an_option() {
        for host in ["", "-oProxyCommand=x", "bacillus;rm", "a b"] {
            assert!(tunnel(host, 4173, 4173).is_err(), "{host:?}");
        }
    }
}
