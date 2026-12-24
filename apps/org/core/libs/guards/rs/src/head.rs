//! Signed heads. Every so many entries the notary signs the chain's head,
//! the hash of the entry it has reached, in each algorithm it holds a key
//! in: a set of signatures, each named by its algorithm. A head sits beside
//! the log, outside every entry's hash, so a head signed later, or in an
//! algorithm added later, changes no entry, and a head signed in ML-DSA-65
//! before a curve breaks keeps every entry under it, and each classical
//! signature in them, good evidence. A checker checks each head by the
//! signatures whose algorithms it knows and leaves the others to one that
//! knows them: a build without the `ml-dsa` feature checks the Ed25519
//! signatures alone.

use crate::{Error, Result};
use ed25519_dalek::{Signature, VerifyingKey};

/// The algorithms are one type, a device's and the notary's alike, named
/// as the log names them.
pub use crate::sign::Alg;

/// The BLAKE3 derive-key context of the digest a head's signatures sign.
pub const HEAD: &str = "cella org 2026-12 signed head";

impl Alg {
    /// Every algorithm this build signs a head in.
    pub const SIGNED: &[Alg] = if cfg!(feature = "ml-dsa") {
        &[Alg::Ed25519, Alg::MlDsa65]
    } else {
        &[Alg::Ed25519]
    };

    /// The algorithm a head's signature names, where this build signs and
    /// verifies heads in it.
    #[must_use]
    pub fn known(name: &str) -> Option<Self> {
        Self::SIGNED.iter().copied().find(|a| a.name() == name)
    }

    /// Why a head's signature in it does not verify, naming it.
    fn invalid(self) -> &'static str {
        match self {
            Self::Ed25519 => "the head's ed25519 signature does not verify",
            Self::P256 => "the head's p256 signature does not verify",
            Self::MlDsa65 => "the head's ml-dsa-65 signature does not verify",
        }
    }

    /// Why no key in it checks a head's signature, naming it.
    fn keyless(self) -> &'static str {
        match self {
            Self::Ed25519 => "the head's ed25519 signature names a signer holding no ed25519 key",
            Self::P256 => "the head's p256 signature names a signer holding no p256 key",
            Self::MlDsa65 => {
                "the head's ml-dsa-65 signature names a signer holding no ml-dsa-65 key"
            }
        }
    }
}

/// What every signature on the head at entry `n` signs: the scope, the
/// entry's number and the chain's hash at it, so a head verifies in no
/// other scope and at no other entry, and never reads as the entry's own
/// signature, which signs the hash bare.
#[must_use]
pub fn digest(scope: &str, n: i64, hash: &[u8; 32]) -> [u8; 32] {
    let mut h = blake3::Hasher::new_derive_key(HEAD);
    h.update(&(scope.len() as u64).to_be_bytes());
    h.update(scope.as_bytes());
    h.update(&n.to_be_bytes());
    h.update(hash);
    *h.finalize().as_bytes()
}

/// The notary's ML-DSA-65 key pair, by FIPS 204's key generation from its
/// own 32-byte seed, drawn apart from its Ed25519 seed.
#[cfg(feature = "ml-dsa")]
pub(crate) fn ml_dsa(seed: &[u8; 32]) -> Result<aws_lc_rs::signature::PqdsaKeyPair> {
    aws_lc_rs::signature::PqdsaKeyPair::from_seed(&aws_lc_rs::signature::ML_DSA_65_SIGNING, seed)
        .map_err(|e| Error::Key(format!("no ML-DSA-65 key comes from the seed: {e}")))
}

/// Signs `digest` with an ML-DSA-65 key pair, under the empty context,
/// the one a FIPS module approves.
#[cfg(feature = "ml-dsa")]
pub(crate) fn ml_dsa_sign(
    key: &aws_lc_rs::signature::PqdsaKeyPair,
    digest: &[u8; 32],
) -> Result<Vec<u8>> {
    let mut sig = vec![0; aws_lc_rs::signature::ML_DSA_65_SIGNING.signature_len()];
    let len = key
        .sign(digest, &mut sig)
        .map_err(|_| Error::Signature("ML-DSA-65 signing failed"))?;
    sig.truncate(len);
    Ok(sig)
}

/// Checks a signature in `alg` on `digest` under `public`, the key in
/// `alg` its signer holds; the refusal names the algorithm.
pub fn verify(
    alg: Alg,
    public: Option<&[u8]>,
    digest: &[u8; 32],
    sig: &[u8],
) -> std::result::Result<(), &'static str> {
    let public = public.ok_or_else(|| alg.keyless())?;
    match alg {
        Alg::Ed25519 => {
            let public = <[u8; 32]>::try_from(public)
                .ok()
                .and_then(|p| VerifyingKey::from_bytes(&p).ok())
                .ok_or_else(|| alg.keyless())?;
            let sig = Signature::from_slice(sig).map_err(|_| alg.invalid())?;
            public
                .verify_strict(digest, &sig)
                .map_err(|_| alg.invalid())
        }
        Alg::MlDsa65 => ml_dsa_verify(public, digest, sig).map_err(|()| alg.invalid()),
        // `Alg::known` never names it: no head is signed in P-256.
        Alg::P256 => Err(alg.invalid()),
    }
}

#[cfg(feature = "ml-dsa")]
fn ml_dsa_verify(public: &[u8], digest: &[u8; 32], sig: &[u8]) -> std::result::Result<(), ()> {
    use aws_lc_rs::signature::{ML_DSA_65, UnparsedPublicKey};
    UnparsedPublicKey::new(&ML_DSA_65, public)
        .verify(digest, sig)
        .map_err(|_| ())
}

// `Alg::known` never names ML-DSA-65 in a build without it, so a head's
// ML-DSA-65 signature is left unchecked there, never refused.
#[cfg(not(feature = "ml-dsa"))]
fn ml_dsa_verify(_: &[u8], _: &[u8; 32], _: &[u8]) -> std::result::Result<(), ()> {
    Err(())
}
