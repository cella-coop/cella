//! A terminal's device keys, each an Ed25519 seed held in the operating
//! system's keystore under the service `cella` and the person's address,
//! never a file, the server never holding it (architecture/shells.md, "User
//! commands"): the Secret Service, the macOS Keychain or the Windows
//! credential store. In a developer build alone, `CELLA_TEST_KEYSTORE`
//! names a directory that stands in for it, TEST-ONLY, since no Secret
//! Service runs where the gates do.

use ed25519_dalek::SigningKey;
use rand_core::{OsRng, RngCore as _};
use zeroize::Zeroizing;

use crate::remote::hex;
use crate::run::{Fail, Result};

const SERVICE: &str = "cella";

/// The key held for `address`, if any.
pub fn get(address: &str) -> Result<Option<SigningKey>> {
    let Some(seed) = read(address)? else {
        return Ok(None);
    };
    let seed = Zeroizing::new(seed);
    let bytes = unhex(seed.trim())
        .and_then(|b| <[u8; 32]>::try_from(b.as_slice()).ok().map(Zeroizing::new))
        .ok_or_else(|| {
            Fail::new(format!(
                "the keystore's key for {address} is no Ed25519 seed"
            ))
        })?;
    Ok(Some(SigningKey::from_bytes(&bytes)))
}

/// Makes a fresh key for `address` and holds it; refused where one is
/// held already.
pub fn make(address: &str) -> Result<SigningKey> {
    if read(address)?.is_some() {
        return Err(Fail::new(format!(
            "the keystore holds a key for {address} already"
        )));
    }
    let mut seed = Zeroizing::new([0u8; 32]);
    OsRng.fill_bytes(seed.as_mut());
    write(address, &Zeroizing::new(hex(seed.as_ref())))?;
    Ok(SigningKey::from_bytes(&seed))
}

/// Takes the key held for `address` out of the keystore, if any.
pub fn forget(address: &str) -> Result {
    #[cfg(feature = "dev")]
    if let Some(dir) = test_dir() {
        let path = dir.join(address);
        return match std::fs::remove_file(&path) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => {
                Err(Fail::new(format!("{}: {e}", path.display())))
            }
            _ => Ok(()),
        };
    }
    match entry(address)?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(failed(address, &e)),
    }
}

fn read(address: &str) -> Result<Option<String>> {
    #[cfg(feature = "dev")]
    if let Some(dir) = test_dir() {
        let path = dir.join(address);
        return match std::fs::read_to_string(&path) {
            Ok(s) => Ok(Some(s)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(Fail::new(format!("{}: {e}", path.display()))),
        };
    }
    match entry(address)?.get_password() {
        Ok(s) => Ok(Some(s)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(failed(address, &e)),
    }
}

fn write(address: &str, seed: &str) -> Result {
    #[cfg(feature = "dev")]
    if let Some(dir) = test_dir() {
        let path = dir.join(address);
        std::fs::create_dir_all(&dir).map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?;
        return crate::key::write(&path, seed.as_bytes());
    }
    entry(address)?
        .set_password(seed)
        .map_err(|e| failed(address, &e))
}

fn entry(address: &str) -> Result<keyring::Entry> {
    keyring::Entry::new(SERVICE, address).map_err(|e| failed(address, &e))
}

fn failed(address: &str, e: &keyring::Error) -> Fail {
    Fail::new(format!(
        "the operating system's keystore, for {address}'s key: {e}"
    ))
}

/// TEST-ONLY: the directory standing in for the keystore, a file per
/// address holding its seed in hex, which only a developer build reads.
#[cfg(feature = "dev")]
fn test_dir() -> Option<std::path::PathBuf> {
    std::env::var_os("CELLA_TEST_KEYSTORE")
        .filter(|d| !d.is_empty())
        .map(std::path::PathBuf::from)
}

fn unhex(s: &str) -> Option<Vec<u8>> {
    if !s.len().is_multiple_of(2) {
        return None;
    }
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(s.get(i..i + 2)?, 16).ok())
        .collect()
}
