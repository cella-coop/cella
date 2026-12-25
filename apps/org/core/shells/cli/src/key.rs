use std::fmt::Write as _;
use std::fs::OpenOptions;
use std::io::{ErrorKind, Write};
use std::os::unix::fs::OpenOptionsExt;
use std::path::Path;

use cella_guards::log::Key;
use rand_core::{OsRng, RngCore};
use zeroize::Zeroizing;

use crate::run::{Fail, Result};

/// Writes a new scope signing key as the notary's `cella.key_file` reads
/// it, an Ed25519 seed and an ML-DSA-65 seed each drawn on its own,
/// owner-only and never over an existing file, and prints its public key.
pub fn create(path: &Path) -> Result {
    let file = fresh(&random());
    let key = Key::read(file.as_ref()).map_err(|e| Fail::new(e.to_string()))?;
    write(path, file.as_ref())?;
    println!("key {}, public {}", path.display(), hex(&key.public()));
    Ok(())
}

/// Adds an ML-DSA-65 seed of its own to a key file made before signed
/// heads, which holds an Ed25519 seed alone, keeping that seed: the seed is
/// appended to the file in place, under an exclusive lock, so its owner,
/// mode and directory stay as they were and a deploy needs no write to the
/// directory. Any other file is refused, so a key's seeds are never
/// replaced.
pub fn extend(path: &Path) -> Result {
    use std::io::{Read, Seek, SeekFrom};

    let fail = |e: std::io::Error| Fail::new(format!("{}: {e}", path.display()));
    let mut held = OpenOptions::new()
        .read(true)
        .write(true)
        .open(path)
        .map_err(fail)?;
    held.lock().map_err(fail)?;
    let mut old = Zeroizing::new(Vec::new());
    held.read_to_end(&mut old).map_err(fail)?;
    let ed: &[u8; 32] = old.as_slice().try_into().map_err(|_| {
        Fail::new(format!(
            "{} holds {} bytes, not an Ed25519 seed alone: only a key file made before signed heads is extended",
            path.display(),
            old.len()
        ))
    })?;
    let file = fresh(ed);
    let key = Key::read(file.as_ref()).map_err(|e| Fail::new(e.to_string()))?;
    held.seek(SeekFrom::Start(32)).map_err(fail)?;
    held.write_all(&file[32..])
        .and_then(|()| held.sync_all())
        .map_err(fail)?;
    println!(
        "key {}, public {}, extended",
        path.display(),
        hex(&key.public())
    );
    Ok(())
}

/// A key file of the Ed25519 seed `ed` and an ML-DSA-65 seed of its own,
/// drawn from the operating system's random source apart from it, which
/// FIPS 204's key generation takes as its seed: no seed derives from the
/// other.
fn fresh(ed: &[u8; 32]) -> Zeroizing<[u8; Key::LEN]> {
    let mut file = Zeroizing::new([0u8; Key::LEN]);
    let (head, tail) = file.split_at_mut(32);
    head.copy_from_slice(ed);
    tail.copy_from_slice(random().as_ref());
    file
}

/// Writes a new vault key, the 32 random bytes `cella.vault_key_file`
/// reads, apart from the notary's seed: owner-only and never over an
/// existing file.
pub fn vault(path: &Path) -> Result {
    write(path, random().as_ref())?;
    println!("vault key {}", path.display());
    Ok(())
}

fn random() -> Zeroizing<[u8; 32]> {
    let mut bytes = Zeroizing::new([0u8; 32]);
    OsRng.fill_bytes(bytes.as_mut());
    bytes
}

/// Writes a key file owner-only, never over an existing file.
pub fn write(path: &Path, bytes: &[u8]) -> Result {
    let fail = |e: std::io::Error| {
        if e.kind() == ErrorKind::AlreadyExists {
            return Fail::new(format!(
                "{} exists; a key is never overwritten",
                path.display()
            ));
        }
        Fail::new(format!("{}: {e}", path.display()))
    };
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(path)
        .map_err(fail)?;
    file.write_all(bytes)
        .and_then(|()| file.sync_all())
        .map_err(fail)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().fold(String::new(), |mut s, b| {
        let _ = write!(s, "{b:02x}");
        s
    })
}

/// The shell's session key, 32 random bytes the server MACs its sessions
/// with: made owner-only on first use, then kept, so sessions outlive a
/// restart.
pub fn session(path: &Path) -> Result {
    if path.exists() {
        return Ok(());
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| Fail::new(format!("{}: {e}", dir.display())))?;
    }
    write(path, random().as_ref())
}

/// The analytics shell's token, 32 random bytes in hex, which the shell
/// answers to and its clients send: made owner-only on first use, then kept.
pub fn token(path: &Path) -> Result {
    write(path, hex(random().as_ref()).as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;
    use cella_guards::head::Alg;

    /// Two scopes extending the same Ed25519 seed hold different ML-DSA-65
    /// keys, and a new key's two seeds differ: no seed derives from another.
    #[test]
    fn each_key_file_draws_its_ml_dsa_seed_on_its_own() {
        let ed = [7; 32];
        let (a, b) = (fresh(&ed), fresh(&ed));
        assert_eq!(a[..32], b[..32]);
        assert_ne!(a[32..], b[32..]);
        let (a, b) = (
            Key::read(a.as_ref()).unwrap(),
            Key::read(b.as_ref()).unwrap(),
        );
        assert_eq!(a.public(), b.public());
        assert_ne!(a.public_in(Alg::MlDsa65), b.public_in(Alg::MlDsa65));
        let new = fresh(&random());
        assert_ne!(new[..32], new[32..]);
    }

    #[test]
    fn extending_keeps_the_ed25519_seed_and_refuses_any_other_file() {
        let dir = std::env::temp_dir().join(format!("cella-extend-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("notary.key");
        use std::os::unix::fs::{MetadataExt, PermissionsExt};

        write(&path, &[7; 32]).unwrap();
        let before = std::fs::metadata(&path).unwrap();
        // A directory no one may write: the file is extended in place.
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o500)).unwrap();
        extend(&path).unwrap();
        std::fs::set_permissions(&dir, std::fs::Permissions::from_mode(0o700)).unwrap();
        let file = std::fs::read(&path).unwrap();
        assert_eq!(file.len(), Key::LEN);
        assert_eq!(file[..32], [7; 32]);
        let after = std::fs::metadata(&path).unwrap();
        assert_eq!(after.ino(), before.ino(), "the same file");
        assert_eq!(after.permissions().mode() & 0o777, 0o600);
        let again = extend(&path).unwrap_err().msg.unwrap_or_default();
        assert!(again.contains("64 bytes"), "{again}");
        assert_eq!(std::fs::read(&path).unwrap(), file);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
