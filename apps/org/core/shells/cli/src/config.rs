//! The operator's config, `$XDG_CONFIG_HOME/cella/config.toml`
//! (`~/.config` unset): the defaults of the commands an operator runs from
//! a machine of their own, each a top-level `key = "<value>"`, as the host
//! `cella preview open` reaches.

use std::fs;
use std::path::PathBuf;

use crate::run::{Fail, Result};

/// The value the config gives `key`, for a command run without `flag`; a
/// config missing, or naming no `key`, is refused saying to name `what`
/// there.
pub fn named(key: &str, flag: &str, what: &str) -> Result<String> {
    let config = std::env::var_os("XDG_CONFIG_HOME")
        .filter(|d| !d.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|h| PathBuf::from(h).join(".config")))
        .ok_or_else(|| {
            Fail::new(format!(
                "no {flag}, and neither XDG_CONFIG_HOME nor HOME is set"
            ))
        })?
        .join("cella/config.toml");
    let text = fs::read_to_string(&config).map_err(|e| {
        Fail::new(format!(
            "no {flag}, and {}: {e}; name {what} there as {key} = \"<…>\"",
            config.display()
        ))
    })?;
    value(&text, key).ok_or_else(|| {
        Fail::new(format!(
            "no {flag}, and {} names no {key} = \"<…>\" before its first table",
            config.display()
        ))
    })
}

/// The top-level `key = "<value>"` of a config's text.
fn value(text: &str, key: &str) -> Option<String> {
    for line in text.lines().map(str::trim) {
        if line.starts_with('[') {
            return None;
        }
        let Some((name, value)) = line.split_once('=') else {
            continue;
        };
        if name.trim() == key {
            let value = value.trim();
            let text = value
                .strip_prefix('"')
                .and_then(|v| v.strip_suffix('"'))
                .or_else(|| value.strip_prefix('\'').and_then(|v| v.strip_suffix('\'')))?;
            return Some(text.to_owned());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::value;

    #[test]
    fn a_top_level_key_names_its_value() {
        let text = "# mine\nport = \"4180\"\npreview = 'bacillus'\n";
        assert_eq!(value(text, "port").as_deref(), Some("4180"));
        assert_eq!(value(text, "preview").as_deref(), Some("bacillus"));
        assert_eq!(value("[other]\npreview = \"x\"\n", "preview"), None);
        assert_eq!(value("previewed = 1\n", "preview"), None);
    }
}
