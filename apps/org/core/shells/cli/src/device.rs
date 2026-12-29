//! This terminal's device key in a scope (architecture/shells.md, "User
//! commands"): `cella device enrol` makes it in the operating system's
//! keystore and waits while a browser where the person is signed in
//! enrols it, by the link and pairing code a new browser's sign-in shows;
//! `cella device revoke` waits while another of their devices revokes
//! it, since a device never revokes itself, then takes it from the
//! keystore.

use std::thread::sleep;
use std::time::{Duration, Instant};

use ed25519_dalek::SigningKey;
use sha2::{Digest as _, Sha256};

use crate::cli::Device as Command;
use crate::keychain;
use crate::remote::{Opened, Server, hex};
use crate::run::{Fail, Result};
use crate::scope::Scopes;

/// How often a waiting terminal signs the server's challenge again.
const EVERY: Duration = Duration::from_secs(2);

pub fn run(command: Command) -> Result {
    match command {
        Command::Enrol { label, scope, wait } => enrol(&label, scope.as_deref(), wait),
        Command::Revoke { scope, wait } => revoke(scope.as_deref(), wait),
    }
}

fn enrol(label: &str, scope: Option<&str>, wait: u64) -> Result {
    let label = label.trim();
    if label.is_empty() {
        return Err(Fail::new("a device's label names it, as laptop does"));
    }
    let mut scopes = Scopes::read()?;
    let known = scopes.find(scope)?.clone();
    if let Some((was, _)) = &known.device {
        return Err(Fail::new(format!(
            "this terminal's key for {} is enrolled already, as {was}; `cella device revoke` ends it",
            known.address
        )));
    }
    let server = Server::new(&known.url);
    let key = match keychain::get(&known.address)? {
        Some(key) => key,
        None => keychain::make(&known.address)?,
    };
    let public = hex(&key.verifying_key().to_bytes());
    if let Opened::Refused(_) = server.open(&known.address, &key)? {
        let link = server.page(&format!(
            "/settings/account?enrol={public}&alg=ed25519&label={}",
            escaped(label)
        ));
        println!(
            "Open this link in a browser where {} is signed in, type the code, and press Enrol:",
            known.address
        );
        println!("  {link}");
        println!("  code {}", pair_code(&public));
        println!("waiting until the keyring holds this terminal's key");
        until(&server, &known.address, &key, wait, true).ok_or_else(|| {
            Fail::new(format!(
                "not enrolled within {wait}s; `cella device enrol` prints the same link again, the key kept"
            ))
        })?;
    }
    scopes.enrolled(&known.address, Some((label.to_owned(), public.clone())))?;
    println!(
        "enrolled {label} for {}, key {}",
        known.address,
        &public[..16]
    );
    Ok(())
}

fn revoke(scope: Option<&str>, wait: u64) -> Result {
    let mut scopes = Scopes::read()?;
    let known = scopes.find(scope)?.clone();
    let Some(key) = keychain::get(&known.address)? else {
        scopes.enrolled(&known.address, None)?;
        return Err(Fail::new(format!(
            "this terminal holds no key for {}",
            known.address
        )));
    };
    let server = Server::new(&known.url);
    let mut opened = server.open(&known.address, &key)?;
    if let Opened::Open = opened {
        let label = known
            .device
            .as_ref()
            .map_or("this terminal", |(l, _)| l.as_str());
        println!(
            "A device never revokes itself: open this link in a browser where {} is signed in and revoke {label}:",
            known.address
        );
        println!("  {}", server.page("/settings/account"));
        println!("waiting until this terminal's key opens no session");
        opened = until(&server, &known.address, &key, wait, false).ok_or_else(|| {
            Fail::new(format!(
                "still current after {wait}s; the key is kept until it is revoked"
            ))
        })?;
    }
    if let Opened::Refused(why) = opened {
        println!("the server opens no session by this terminal's key: {why}");
    }
    keychain::forget(&known.address)?;
    scopes.enrolled(&known.address, None)?;
    println!("revoked; this terminal holds no key for {}", known.address);
    Ok(())
}

/// Signs the server's challenge every two seconds until a session opens,
/// or until none does, for `wait` seconds at most.
fn until(server: &Server, actor: &str, key: &SigningKey, wait: u64, open: bool) -> Option<Opened> {
    let end = Instant::now() + Duration::from_secs(wait);
    while Instant::now() < end {
        sleep(EVERY);
        match server.open(actor, key) {
            Ok(o @ Opened::Open) if open => return Some(o),
            Ok(o @ Opened::Refused(_)) if !open => return Some(o),
            Ok(_) => {}
            Err(fail) => {
                if let Some(msg) = fail.msg {
                    eprintln!("cella: {msg}; trying again");
                }
            }
        }
    }
    None
}

/// The pairing code of a public key, as `@cella/org-ui`'s `pairCode`
/// derives it: six base32 characters of a SHA-256 of the key, grouped
/// "K7Q-4MX", which the page enrolling the key derives again.
#[must_use]
pub fn pair_code(key: &str) -> String {
    const ALPHABET: &[u8; 32] = b"0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let hash = Sha256::digest(format!("cella pairing {}", key.trim().to_lowercase()));
    let mut bits = u32::from_be_bytes([hash[0], hash[1], hash[2], hash[3]]);
    let mut out = [0u8; 6];
    for c in out.iter_mut().rev() {
        *c = ALPHABET[(bits & 31) as usize];
        bits >>= 5;
    }
    let out = String::from_utf8_lossy(&out).into_owned();
    format!("{}-{}", &out[..3], &out[3..])
}

/// A label as a link's query holds it, as a query's argument is too.
pub fn escaped(s: &str) -> String {
    use std::fmt::Write as _;
    s.bytes().fold(String::new(), |mut out, b| {
        if b.is_ascii_alphanumeric() || b"-_.~".contains(&b) {
            out.push(char::from(b));
        } else {
            let _ = write!(out, "%{b:02X}");
        }
        out
    })
}

#[cfg(test)]
mod tests {
    use super::{escaped, pair_code};

    /// The terminal shows the code the enrolling page derives: the
    /// browser's `pairCode` gives these for these keys.
    #[test]
    fn a_key_s_pairing_code_is_the_browser_s() {
        assert_eq!(
            pair_code("3b6a27bcceb6a42d62a3a8d02a6f0d73653215771de243a63ac048a18b59da29"),
            "QXH-MCR"
        );
        assert_eq!(pair_code(&"00".repeat(32)), "BK9-CR5");
    }

    #[test]
    fn a_label_is_escaped_for_the_link() {
        assert_eq!(escaped("work laptop & co"), "work%20laptop%20%26%20co");
        assert_eq!(escaped("été"), "%C3%A9t%C3%A9");
    }
}
