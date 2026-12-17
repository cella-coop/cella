//! A scope's server, reached as a client with no page does
//! (trust.md, "Keys and addresses"): the scope it serves, and a session
//! opened by a device's signature of its challenge, whose cookie is kept
//! in memory alone, so no bearer secret is left on disk.

use std::cell::RefCell;
use std::time::Duration;

use ed25519_dalek::{Signer as _, SigningKey};
use serde_json::{Value, json};
use ureq::Agent;

use crate::run::{Fail, Result};

/// The context a session's opening is signed under (signatures.md, "A
/// session's opening"), as `@cella/org-sign`'s `SESSION`.
pub const SESSION: &str = "cella org 2026-10 session";

/// The exact text a device signs to open a session, one line each, as
/// `@cella/org-sign`'s `opening` builds it.
#[must_use]
pub fn opening(scope: &str, actor: &str, device: &str, challenge: &str) -> String {
    format!("{SESSION}\nscope {scope}\nactor {actor}\ndevice {device}\nchallenge {challenge}\n")
}

/// A scope's server, by its URL, and the session a sign-in opened on it,
/// its cookie held in memory for this run alone.
pub struct Server {
    url: String,
    agent: Agent,
    cookie: RefCell<Option<String>>,
}

/// What a sign-in came to: a session, whose cookie the server set and
/// this run keeps in memory for its calls and drops at its end, so it is
/// never on disk; or the server's refusal in its own words.
pub enum Opened {
    Open,
    Refused(String),
}

impl Server {
    #[must_use]
    pub fn new(url: &str) -> Self {
        let agent = Agent::config_builder()
            .http_status_as_error(false)
            .timeout_global(Some(Duration::from_secs(30)))
            .build()
            .new_agent();
        Self {
            url: url.trim_end_matches('/').to_owned(),
            agent,
            cookie: RefCell::new(None),
        }
    }

    /// The scope the server serves and a fresh challenge to sign, `GET
    /// /session`.
    pub fn challenge(&self) -> Result<(String, String)> {
        let at = format!("{}/session", self.url);
        let answer = self
            .agent
            .get(&at)
            .header("accept", "application/json")
            .call()
            .map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let status = answer.status().as_u16();
        let body = answer
            .into_body()
            .read_to_string()
            .map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let read: Value = serde_json::from_str(&body).unwrap_or(Value::Null);
        match (status, read["challenge"].as_str(), read["scope"].as_str()) {
            (200, Some(c), Some(s)) => Ok((c.to_owned(), s.to_owned())),
            (200, Some(_), None) => Err(Fail::new(format!("{at}: the server names no scope"))),
            _ => Err(Fail::new(format!(
                "{at} answered {status}, not a cella scope's challenge"
            ))),
        }
    }

    /// The scope the server serves.
    pub fn scope(&self) -> Result<String> {
        self.challenge().map(|(_, scope)| scope)
    }

    /// Opens a session as `actor` by `key`'s signature of a fresh
    /// challenge, `POST /session`. The scope signed for is the server's,
    /// refused where it is not the actor's own.
    pub fn open(&self, actor: &str, key: &SigningKey) -> Result<Opened> {
        let (challenge, scope) = self.challenge()?;
        if domain(actor) != Some(scope.as_str()) {
            return Err(Fail::new(format!(
                "{} serves the scope {scope}, not {actor}'s",
                self.url
            )));
        }
        let device = hex(&key.verifying_key().to_bytes());
        let sig = key.sign(opening(&scope, actor, &device, &challenge).as_bytes());
        let at = format!("{}/session", self.url);
        let body = json!({ "actor": actor, "device": device, "challenge": challenge, "sig": hex(&sig.to_bytes()) });
        let answer = self
            .agent
            .post(&at)
            .header("content-type", "application/json")
            .send(body.to_string().as_str())
            .map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let status = answer.status().as_u16();
        let cookies: Vec<&str> = answer
            .headers()
            .get_all("set-cookie")
            .iter()
            .filter_map(|v| v.to_str().ok()?.split(';').next())
            .collect();
        if status == 200 && !cookies.is_empty() {
            *self.cookie.borrow_mut() = Some(cookies.join("; "));
        }
        let said = answer
            .into_body()
            .read_to_string()
            .map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let reason = || {
            serde_json::from_str::<Value>(&said)
                .ok()
                .and_then(|v| v["reason"].as_str().map(str::to_owned))
                .unwrap_or_else(|| format!("the sign-in was refused ({status})"))
        };
        match status {
            200 => Ok(Opened::Open),
            403 => Ok(Opened::Refused(reason())),
            _ => Err(Fail::new(format!("{at}: {}", reason()))),
        }
    }

    /// Where a page of the scope's server is, by its path.
    #[must_use]
    pub fn page(&self, path: &str) -> String {
        format!("{}{path}", self.url)
    }

    /// A read of `path` as JSON under the session a sign-in opened.
    pub fn get(&self, path: &str) -> Result<Answer> {
        let at = self.page(path);
        let mut asked = self.agent.get(&at).header("accept", "application/json");
        if let Some(c) = self.cookie.borrow().as_deref() {
            asked = asked.header("cookie", c);
        }
        Answer::read(&at, asked.call())
    }

    /// A post of `body` as JSON to `path` under the session a sign-in
    /// opened, with an `Idempotency-Key` where one is given.
    pub fn post(&self, path: &str, body: &Value, key: Option<&str>) -> Result<Answer> {
        let at = self.page(path);
        let mut asked = self
            .agent
            .post(&at)
            .header("accept", "application/json")
            .header("content-type", "application/json");
        if let Some(c) = self.cookie.borrow().as_deref() {
            asked = asked.header("cookie", c);
        }
        if let Some(k) = key {
            asked = asked.header("idempotency-key", k);
        }
        Answer::read(&at, asked.send(body.to_string().as_str()))
    }
}

/// What the server answered a call: its status, its body as JSON, and the
/// fingerprint of the description it serves, its `cella-description`.
pub struct Answer {
    pub status: u16,
    pub body: Value,
    pub described: Option<String>,
}

impl Answer {
    fn read(
        at: &str,
        answer: std::result::Result<ureq::http::Response<ureq::Body>, ureq::Error>,
    ) -> Result<Self> {
        let answer = answer.map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let status = answer.status().as_u16();
        let described = answer
            .headers()
            .get("cella-description")
            .and_then(|v| v.to_str().ok())
            .map(str::to_owned);
        let text = answer
            .into_body()
            .read_to_string()
            .map_err(|e| Fail::new(format!("{at}: {e}")))?;
        let body = serde_json::from_str(&text).unwrap_or(Value::Null);
        Ok(Self {
            status,
            body,
            described,
        })
    }

    /// Why the server refused what it was sent, in its own words.
    #[must_use]
    pub fn reason(&self) -> String {
        self.body["done"]["reason"]
            .as_str()
            .or_else(|| self.body["reason"].as_str())
            .map_or_else(
                || format!("the server answered {}", self.status),
                str::to_owned,
            )
    }
}

/// The scope an address names, what follows its `@`.
#[must_use]
pub fn domain(address: &str) -> Option<&str> {
    match address.split_once('@') {
        Some((who, at)) if !who.is_empty() && !at.is_empty() && !at.contains('@') => Some(at),
        _ => None,
    }
}

/// Bytes in lowercase hex, as every key and signature is sent.
#[must_use]
pub fn hex(bytes: &[u8]) -> String {
    use std::fmt::Write as _;
    bytes.iter().fold(String::new(), |mut s, b| {
        let _ = write!(s, "{b:02x}");
        s
    })
}

#[cfg(test)]
mod tests {
    use super::{domain, opening};

    /// The text a session's opening signs is signatures.md's, line for
    /// line, as the server checks it.
    #[test]
    fn a_session_s_opening_is_the_text_the_server_checks() {
        assert_eq!(
            opening("lanterne.example", "julien@lanterne.example", "ab", "c"),
            "cella org 2026-10 session\nscope lanterne.example\nactor julien@lanterne.example\ndevice ab\nchallenge c\n"
        );
    }

    #[test]
    fn an_address_names_its_scope_after_its_one_at() {
        assert_eq!(domain("ana@lanterne.coop"), Some("lanterne.coop"));
        assert_eq!(domain("lanterne.coop"), None);
        assert_eq!(domain("@lanterne.coop"), None);
        assert_eq!(domain("a@b@c"), None);
    }
}
