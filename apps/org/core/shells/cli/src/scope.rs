//! The scopes a terminal reaches, each by the person's address there and
//! its server's URL, with the device enrolled for it, kept in
//! `cella/scopes.json` in the user's config directory (architecture/shells.md,
//! "User commands"): `cella scope add|list|use`.

use std::fs;
use std::path::PathBuf;

use serde_json::{Value, json};

use crate::cli::Scope as Command;
use crate::remote::{Server, domain};
use crate::run::{Fail, Result};

/// One scope this terminal knows.
#[derive(Clone)]
pub struct Known {
    pub address: String,
    pub url: String,
    /// The device enrolled for it, by its label and its public key in hex.
    pub device: Option<(String, String)>,
}

/// Every scope this terminal knows, and the default's address.
pub struct Scopes {
    pub default: Option<String>,
    pub known: Vec<Known>,
}

pub fn run(command: Command) -> Result {
    match command {
        Command::Add { address, url } => add(&address, &url),
        Command::List => list(),
        Command::Use { address } => {
            let mut s = Scopes::read()?;
            s.find(Some(&address))?;
            s.default = Some(address.clone());
            s.write()?;
            println!("default scope {address}");
            Ok(())
        }
    }
}

fn add(address: &str, url: &str) -> Result {
    let at = domain(address).ok_or_else(|| {
        Fail::new(format!(
            "{address} is no address: a person's address is name@scope"
        ))
    })?;
    let url = url.trim_end_matches('/');
    if !reached(url) {
        return Err(Fail::new(format!(
            "{url}: a scope is reached over HTTPS, or over HTTP on this machine's own loopback"
        )));
    }
    let mut s = Scopes::read()?;
    if let Some(k) = s.known.iter().find(|k| k.address == address) {
        if k.url == url {
            println!("scope {address} at {url}, known already");
            return Ok(());
        }
        return Err(Fail::new(format!(
            "{address} is known already, at {}",
            k.url
        )));
    }
    let serves = Server::new(url).scope()?;
    if serves != at {
        return Err(Fail::new(format!(
            "{url} serves the scope {serves}, not {address}'s"
        )));
    }
    s.known.push(Known {
        address: address.to_owned(),
        url: url.to_owned(),
        device: None,
    });
    if s.default.is_none() {
        s.default = Some(address.to_owned());
    }
    s.write()?;
    println!("scope {address} at {url}");
    Ok(())
}

fn list() -> Result {
    let s = Scopes::read()?;
    if s.known.is_empty() {
        println!("no scope; `cella scope add <address> <url>` adds one");
    }
    for k in &s.known {
        let mark = if s.default.as_deref() == Some(k.address.as_str()) {
            '*'
        } else {
            ' '
        };
        let device = k.device.as_ref().map_or_else(
            || "no device enrolled".to_owned(),
            |(label, key)| format!("{label}, key {}", &key[..key.len().min(16)]),
        );
        println!("{mark} {}  {}  {device}", k.address, k.url);
    }
    Ok(())
}

/// Whether a URL is one a scope is reached at: HTTPS, or HTTP to this
/// machine's own loopback, as a dev server serves.
fn reached(url: &str) -> bool {
    if url.starts_with("https://") {
        return url.len() > "https://".len();
    }
    let Some(rest) = url.strip_prefix("http://") else {
        return false;
    };
    let host = rest.split(['/', '?', '#']).next().unwrap_or_default();
    let host = host.rsplit_once(':').map_or(host, |(h, port)| {
        if port.chars().all(|c| c.is_ascii_digit()) {
            h
        } else {
            host
        }
    });
    matches!(host, "localhost" | "127.0.0.1" | "[::1]")
}

impl Scopes {
    fn path() -> Result<PathBuf> {
        let base = std::env::var_os("XDG_CONFIG_HOME")
            .filter(|d| !d.is_empty())
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME")
                    .filter(|d| !d.is_empty())
                    .map(|h| PathBuf::from(h).join(".config"))
            })
            .ok_or_else(|| Fail::new("neither XDG_CONFIG_HOME nor HOME is set"))?;
        Ok(base.join("cella").join("scopes.json"))
    }

    pub fn read() -> Result<Self> {
        let path = Self::path()?;
        let text = match fs::read_to_string(&path) {
            Ok(t) => t,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => {
                return Ok(Self {
                    default: None,
                    known: Vec::new(),
                });
            }
            Err(e) => return Err(Fail::new(format!("{}: {e}", path.display()))),
        };
        let bad = || Fail::new(format!("{}: not a list of scopes", path.display()));
        let v: Value = serde_json::from_str(&text).map_err(|_| bad())?;
        let known = v["scopes"]
            .as_array()
            .ok_or_else(bad)?
            .iter()
            .map(|k| {
                let text = |key: &str| k[key].as_str().map(str::to_owned);
                Some(Known {
                    address: text("address")?,
                    url: text("url")?,
                    device: text("device").zip(text("key")),
                })
            })
            .collect::<Option<Vec<_>>>()
            .ok_or_else(bad)?;
        Ok(Self {
            default: v["default"].as_str().map(str::to_owned),
            known,
        })
    }

    pub fn write(&self) -> Result {
        let path = Self::path()?;
        let scopes: Vec<Value> = self
            .known
            .iter()
            .map(|k| {
                let mut o = json!({ "address": k.address, "url": k.url });
                if let Some((label, key)) = &k.device {
                    o["device"] = json!(label);
                    o["key"] = json!(key);
                }
                o
            })
            .collect();
        let text =
            serde_json::to_string_pretty(&json!({ "default": self.default, "scopes": scopes }))
                .map_err(|e| Fail::new(e.to_string()))?;
        if let Some(dir) = path.parent() {
            fs::create_dir_all(dir).map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?;
        }
        let next = path.with_extension("json.next");
        fs::write(&next, text + "\n")
            .and_then(|()| fs::rename(&next, &path))
            .map_err(|e| Fail::new(format!("{}: {e}", path.display())))
    }

    /// Where the description `address`'s scope served is kept, in the
    /// user's cache directory (`XDG_CACHE_HOME`, else `~/.cache`).
    pub fn cached(address: &str) -> Result<PathBuf> {
        let base = std::env::var_os("XDG_CACHE_HOME")
            .filter(|d| !d.is_empty())
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME")
                    .filter(|d| !d.is_empty())
                    .map(|h| PathBuf::from(h).join(".cache"))
            })
            .ok_or_else(|| Fail::new("neither XDG_CACHE_HOME nor HOME is set"))?;
        Ok(base
            .join("cella")
            .join(format!("{}.openapi.json", address.replace('/', "_"))))
    }

    /// The scope `address` names, else the default.
    pub fn find(&self, address: Option<&str>) -> Result<&Known> {
        let wanted = address
            .or(self.default.as_deref())
            .ok_or_else(|| Fail::new("no scope; `cella scope add <address> <url>` adds one"))?;
        self.known
            .iter()
            .find(|k| k.address == wanted)
            .ok_or_else(|| {
                Fail::new(format!(
                    "no scope {wanted}; `cella scope list` lists those this terminal knows"
                ))
            })
    }

    /// Records the device enrolled for `address`, or that none is.
    pub fn enrolled(&mut self, address: &str, device: Option<(String, String)>) -> Result {
        if let Some(k) = self.known.iter_mut().find(|k| k.address == address) {
            k.device = device;
        }
        self.write()
    }
}

#[cfg(test)]
mod tests {
    use super::reached;

    #[test]
    fn a_scope_is_reached_over_https_or_this_machine_s_own_loopback() {
        assert!(reached("https://lanterne.coop"));
        assert!(reached("http://127.0.0.1:5173"));
        assert!(reached("http://localhost"));
        assert!(!reached("http://lanterne.coop"));
        assert!(!reached("http://localhost.lanterne.coop"));
        assert!(!reached("https://"));
        assert!(!reached("lanterne.coop"));
    }
}
