//! A member's signature on one write. The device signs a domain-separated
//! text naming the scope, the op, the actor, the device, the digest of the
//! request and a single-use nonce, so a signature names its request and,
//! with the notary refusing a nonce twice, counts once.
//!
//! A device's key is Ed25519 or P-256, the algorithm hardware holds, and the
//! write that enrols it names which: a signature is verified by that name,
//! never by the key's length. Each algorithm's write is a signed type of its
//! own, under its own first line.
//!
//! The request digest is SHA-256 over the canonical JSON of the request
//! and a fresh salt, the same canonical form the log's payload digests
//! use: browsers compute it with `WebCrypto`, which has SHA-256, Ed25519
//! and ECDSA over P-256 but no BLAKE3.

use crate::hex::hex;
use crate::log::canonical;
use crate::{Error, Result};
use ed25519_dalek::{Signature, VerifyingKey};
use p256::ecdsa::signature::Verifier;
use serde_json::Value;
use sha2::{Digest, Sha256};

/// The first line of every Ed25519 device's write signature: its type
/// and version.
pub const WRITE: &str = "cella org 2026-10 write";

/// The first line of every P-256 device's write signature, a signed type
/// of its own.
pub const WRITE_P256: &str = "cella org 2026-12 write p256";

/// The first line of an action the scope signs itself, with the notary's
/// key in office, its actor the scope's own address: a signed type of its
/// own, so no device's signature verifies as the scope's and none of the
/// scope's as a device's. It signs in Ed25519 alone.
pub const WRITE_SCOPE: &str = "cella org 2026-12 write scope";

/// An algorithm a key signs in, by the name the log keeps: a device's,
/// Ed25519 or P-256, and the notary's, Ed25519 and, for its signed heads,
/// ML-DSA-65 ([`crate::head`]).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Alg {
    Ed25519,
    P256,
    MlDsa65,
}

impl Alg {
    /// Whether `key` is a public key of this algorithm as the notary keeps
    /// one: 32 bytes of Ed25519, or a P-256 point compressed as SEC1 makes
    /// it, its first byte 2 or 3, never the uncompressed point, so one key
    /// has one id. It names no algorithm: a key's algorithm is the one its
    /// enrolment named, and this checks only that the key is that algorithm's.
    #[must_use]
    pub fn fits(self, key: &[u8]) -> bool {
        match self {
            Self::Ed25519 => key.len() == 32,
            Self::P256 => key.len() == 33 && matches!(key.first(), Some(2 | 3)),
            // No device signs in ML-DSA-65; only the notary's heads do.
            Self::MlDsa65 => false,
        }
    }

    /// The algorithm a proof names: `ed25519` or `p256`.
    #[must_use]
    pub fn named(name: &str) -> Option<Self> {
        match name {
            "ed25519" => Some(Self::Ed25519),
            "p256" => Some(Self::P256),
            _ => None,
        }
    }

    /// Its name as a proof and the keyring write it.
    #[must_use]
    pub fn name(self) -> &'static str {
        match self {
            Self::Ed25519 => "ed25519",
            Self::P256 => "p256",
            Self::MlDsa65 => "ml-dsa-65",
        }
    }

    /// Its name as a person reads it.
    #[must_use]
    pub fn said(self) -> &'static str {
        match self {
            Self::Ed25519 => "Ed25519",
            Self::P256 => "P-256",
            Self::MlDsa65 => "ML-DSA-65",
        }
    }

    /// The first line of a write signed on it, where a device signs in it.
    #[must_use]
    pub fn write(self) -> Option<&'static str> {
        match self {
            Self::Ed25519 => Some(WRITE),
            Self::P256 => Some(WRITE_P256),
            Self::MlDsa65 => None,
        }
    }
}

/// A nonce is 16 random bytes, as 32 lowercase hex digits.
pub const NONCE_HEX: usize = 32;

pub struct Request<'a> {
    pub scope: &'a str,
    pub op: &'a str,
    pub actor: &'a str,
    /// The signing device's public key: 32 bytes of Ed25519, or a P-256
    /// point compressed in 33 ([`Alg::fits`]).
    pub device: &'a [u8],
    /// The algorithm the device signs on, as its enrolment named it.
    pub alg: Alg,
    /// The request's digest, [`request_digest`].
    pub digest: [u8; 32],
    pub nonce: &'a str,
}

/// A request's salt is 32 random bytes, as 64 lowercase hex digits.
pub const SALT_HEX: usize = 64;

/// The request's digest: SHA-256 over the canonical JSON of
/// `{"request": …, "salt": …}`. The device draws a fresh salt for each
/// write and the notary keeps only the digest, so the digest hides what
/// the member typed: no one can confirm a guess of a request against the
/// log.
pub fn request_digest(request: &Value, salt: &str) -> Result<[u8; 32]> {
    if salt.len() != SALT_HEX || crate::hex::unhex(salt).is_none() {
        return Err(Error::Field("salt"));
    }
    let salted = serde_json::json!({ "request": request, "salt": salt });
    Ok(Sha256::digest(canonical(&salted)?.as_bytes()).into())
}

/// Checks that the payload restates the request where it carries the same
/// field: each top-level field of the request that the payload also holds
/// with a value of the same kind (string, number, boolean, array, object)
/// has the same value there, a personal value compared by the value it
/// marks. The member signs the request and the log commits to the payload
/// the server composes from it; where the two say the same thing they
/// agree, so the payload cannot say the member asked for what they did not
/// sign. A value of another kind under the same name is something the
/// server composed in its place, such as the id of a file it stored for
/// the file the member sent, and restates nothing. A payload naming the
/// entry it follows, `$cause`, names the one the request does, which the
/// member signed, and none where the request names none.
pub fn restates(request: &Value, payload: &Value) -> Result<()> {
    if let Some(cause) = payload.get(crate::vault::CAUSE)
        && request.get(crate::vault::CAUSE) != Some(cause)
    {
        return Err(Error::Restated(crate::vault::CAUSE.into()));
    }
    let (Some(asked), Some(logged)) = (request.as_object(), payload.as_object()) else {
        return Ok(());
    };
    for (field, value) in asked {
        let Some(said) = logged.get(field).map(unmarked) else {
            continue;
        };
        if kind(&said) == kind(value) && said != *value {
            return Err(Error::Restated(field.clone()));
        }
    }
    Ok(())
}

fn kind(v: &Value) -> u8 {
    match v {
        Value::Null => 0,
        Value::Bool(_) => 1,
        Value::Number(_) => 2,
        Value::String(_) => 3,
        Value::Array(_) => 4,
        Value::Object(_) => 5,
    }
}

/// A payload's value with each personal marker replaced by the value it
/// marks.
fn unmarked(v: &Value) -> Value {
    match v {
        Value::Object(o) => match (o.len(), o.get("$personal")) {
            (1, Some(p)) => p.get("value").map_or(Value::Null, unmarked),
            _ => Value::Object(o.iter().map(|(k, v)| (k.clone(), unmarked(v))).collect()),
        },
        Value::Array(a) => Value::Array(a.iter().map(unmarked).collect()),
        v => v.clone(),
    }
}

fn text(name: &'static str, v: &str) -> Result<()> {
    if v.is_empty() || v.chars().any(char::is_control) {
        return Err(Error::Field(name));
    }
    Ok(())
}

impl Request<'_> {
    /// Whether this is the scope's own action: its actor is the scope's
    /// address, which names no person.
    #[must_use]
    pub fn by_scope(&self) -> bool {
        self.actor == self.scope
    }

    /// The exact text the device signs, one `name value` line each, under
    /// its algorithm's first line; a key that is not its algorithm's is refused.
    /// An action whose actor is the scope's own address is the scope's, signed
    /// by its notary key under [`WRITE_SCOPE`], and in Ed25519 alone.
    pub fn message(&self) -> Result<String> {
        let alg = self.alg;
        if !alg.fits(self.device) {
            return Err(Error::Field("device"));
        }
        let first = if self.by_scope() {
            (alg == Alg::Ed25519).then_some(WRITE_SCOPE)
        } else {
            alg.write()
        };
        text("scope", self.scope)?;
        text("op", self.op)?;
        text("actor", self.actor)?;
        let nonce = self.nonce.len() == NONCE_HEX && crate::hex::unhex(self.nonce).is_some();
        if !nonce {
            return Err(Error::Field("nonce"));
        }
        Ok(format!(
            "{}\nscope {}\nop {}\nactor {}\ndevice {}\nrequest {}\nnonce {}\n",
            first.ok_or(Error::Field("device"))?,
            self.scope,
            self.op,
            self.actor,
            hex(self.device),
            hex(&self.digest),
            self.nonce,
        ))
    }

    /// Checks the device's signature on this request, strictly, on the
    /// algorithm its enrolment named: no weak keys and no malleable
    /// signatures, so a P-256 signature's `s` is low.
    pub fn verify(&self, sig: &[u8]) -> Result<()> {
        let message = self.message()?;
        match self.alg {
            Alg::Ed25519 => {
                let key = <&[u8; 32]>::try_from(self.device)
                    .ok()
                    .and_then(|k| VerifyingKey::from_bytes(k).ok())
                    .ok_or(Error::Signature("the device key is not an Ed25519 key"))?;
                let sig = Signature::from_slice(sig)
                    .map_err(|_| Error::Signature("a signature is 64 bytes"))?;
                key.verify_strict(message.as_bytes(), &sig)
                    .map_err(|_| Error::Signature("the signature does not verify"))
            }
            Alg::P256 => {
                let key = p256::ecdsa::VerifyingKey::from_sec1_bytes(self.device)
                    .map_err(|_| Error::Signature("the device key is not a P-256 point"))?;
                let sig = p256::ecdsa::Signature::from_slice(sig)
                    .map_err(|_| Error::Signature("a P-256 signature is r and s, 64 bytes"))?;
                if sig.normalize_s().is_some() {
                    return Err(Error::Signature(
                        "a P-256 signature's s is high: lower it to the order less s",
                    ));
                }
                key.verify(message.as_bytes(), &sig)
                    .map_err(|_| Error::Signature("the signature does not verify"))
            }
            // `message` refuses it first: no device signs in ML-DSA-65.
            Alg::MlDsa65 => Err(Error::Field("device")),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use ed25519_dalek::{Signer, SigningKey};
    use serde_json::json;

    const SALT: &str = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

    fn signed(key: &SigningKey, request: &Value, nonce: &str) -> ([u8; 32], [u8; 64]) {
        let digest = request_digest(request, SALT).unwrap();
        let device = key.verifying_key().to_bytes();
        let r = Request {
            scope: "lanterne.example",
            op: "invoice:invoice:issue",
            actor: "julien@lanterne.example",
            device: &device,
            alg: Alg::Ed25519,
            digest,
            nonce,
        };
        (digest, key.sign(r.message().unwrap().as_bytes()).to_bytes())
    }

    #[test]
    fn a_signature_names_its_request() {
        let key = SigningKey::from_bytes(&[3; 32]);
        let nonce = "00112233445566778899aabbccddeeff";
        let request = json!({"series": "F-2026", "lines": [{"cents": 52000}]});
        let (digest, sig) = signed(&key, &request, nonce);
        let device = key.verifying_key().to_bytes();
        let r = |op, actor, digest, nonce| Request {
            scope: "lanterne.example",
            op,
            actor,
            device: &device,
            alg: Alg::Ed25519,
            digest,
            nonce,
        };

        assert!(
            r(
                "invoice:invoice:issue",
                "julien@lanterne.example",
                digest,
                nonce
            )
            .verify(&sig)
            .is_ok()
        );
        let other = request_digest(
            &json!({"series": "F-2026", "lines": [{"cents": 52001}]}),
            SALT,
        )
        .unwrap();
        assert!(
            r(
                "invoice:invoice:issue",
                "julien@lanterne.example",
                other,
                nonce
            )
            .verify(&sig)
            .is_err()
        );
        assert!(
            r(
                "invoice:invoice:void",
                "julien@lanterne.example",
                digest,
                nonce
            )
            .verify(&sig)
            .is_err()
        );
        assert!(
            r(
                "invoice:invoice:issue",
                "chloe@lanterne.example",
                digest,
                nonce
            )
            .verify(&sig)
            .is_err()
        );
        assert!(
            r(
                "invoice:invoice:issue",
                "julien@lanterne.example",
                digest,
                "ffeeddccbbaa99887766554433221100"
            )
            .verify(&sig)
            .is_err()
        );
    }

    #[test]
    fn a_request_digest_is_salted() {
        let request = json!({"name": "Ana Martin"});
        let other = "ffeeddccbbaa99887766554433221100ffeeddccbbaa99887766554433221100";
        assert_ne!(
            request_digest(&request, SALT).unwrap(),
            request_digest(&request, other).unwrap()
        );
        assert_eq!(request_digest(&request, "short"), Err(Error::Field("salt")));
        assert_eq!(
            request_digest(&request, &SALT.to_uppercase()),
            Err(Error::Field("salt"))
        );
    }

    #[test]
    fn a_payload_restates_what_was_signed() {
        let request =
            json!({"person": "lea@lanterne.example", "email": "lea@example.org", "note": "mine"});
        let payload = json!({
            "person": "lea@lanterne.example",
            "email": {"$personal": {"field": "person.person.email", "subject": "lea@lanterne.example", "value": "lea@example.org"}},
            "entry": "42",
        });
        assert_eq!(restates(&request, &payload), Ok(()));
        let swapped = json!({"person": "camille@lanterne.example", "entry": "42"});
        assert_eq!(
            restates(&request, &swapped),
            Err(Error::Restated("person".into()))
        );
        let marked = json!({"email": {"$personal": {"field": "person.person.email", "subject": "lea@lanterne.example", "value": "eve@example.org"}}});
        assert_eq!(
            restates(&request, &marked),
            Err(Error::Restated("email".into()))
        );
        let nested = json!({"lines": [{"cents": 52000}]});
        assert_eq!(
            restates(&json!({"lines": [{"cents": 52000}]}), &nested),
            Ok(())
        );
        assert_eq!(
            restates(&json!({"lines": [{"cents": 52001}]}), &nested),
            Err(Error::Restated("lines".into()))
        );
        assert_eq!(restates(&json!("a scalar request"), &payload), Ok(()));
        // Composed in its place, of another kind: the stored file's id for
        // the file sent, the names of the fields changed for their values.
        let composed = json!({"file": "0193", "fields": ["email"]});
        assert_eq!(
            restates(
                &json!({"file": {"name": "cv.pdf"}, "fields": {"email": "a@b.c"}}),
                &composed
            ),
            Ok(())
        );
    }

    #[test]
    fn a_payload_names_only_the_cause_its_request_signed() {
        let request = json!({"title": "minutes", "$cause": 10});
        assert_eq!(
            restates(&request, &json!({"title": "minutes", "$cause": 10})),
            Ok(())
        );
        assert_eq!(restates(&request, &json!({"title": "minutes"})), Ok(()));
        for forged in [json!({"$cause": 11}), json!({"$cause": "10"})] {
            assert_eq!(
                restates(&request, &forged),
                Err(Error::Restated("$cause".into()))
            );
        }
        assert_eq!(
            restates(&json!({"title": "minutes"}), &json!({"$cause": 10})),
            Err(Error::Restated("$cause".into())),
            "a payload names no cause its request did not sign"
        );
    }

    #[test]
    fn fields_cannot_forge_lines() {
        let r = Request {
            scope: "lanterne.example",
            op: "a:b:c",
            actor: "x\nop d:e:f",
            device: &[0; 32],
            alg: Alg::Ed25519,
            digest: [0; 32],
            nonce: "00112233445566778899aabbccddeeff",
        };
        assert_eq!(r.message(), Err(Error::Field("actor")));
        let r = Request {
            actor: "x",
            nonce: "short",
            ..r
        };
        assert_eq!(r.message(), Err(Error::Field("nonce")));
    }

    #[test]
    fn the_message_is_fixed() {
        let r = Request {
            scope: "s",
            op: "a:b:c",
            actor: "x",
            device: &[1; 32],
            alg: Alg::Ed25519,
            digest: [2; 32],
            nonce: "00112233445566778899aabbccddeeff",
        };
        let m = r.message().unwrap();
        assert!(m.starts_with("cella org 2026-10 write\nscope s\nop a:b:c\nactor x\ndevice 0101"));
        assert!(m.ends_with("\nnonce 00112233445566778899aabbccddeeff\n"));
    }

    // A P-256 device's key, compressed, and its signature on `r`, `s` low
    // as the signer leaves it.
    fn p256_signed(key: &p256::ecdsa::SigningKey, r: &Request<'_>) -> [u8; 64] {
        use p256::ecdsa::signature::Signer as _;
        let sig: p256::ecdsa::Signature = key.sign(r.message().unwrap().as_bytes());
        sig.normalize_s().unwrap_or(sig).to_bytes().into()
    }

    #[test]
    fn a_p256_device_signs_under_its_own_first_line() {
        let key = p256::ecdsa::SigningKey::from_slice(&[7; 32]).unwrap();
        let device = key.verifying_key().to_encoded_point(true);
        let device = device.as_bytes();
        assert_eq!(device.len(), 33);
        let digest = request_digest(&json!({"series": "F-2026"}), SALT).unwrap();
        let r = Request {
            scope: "lanterne.example",
            op: "invoice:invoice:issue",
            actor: "julien@lanterne.example",
            device,
            alg: Alg::P256,
            digest,
            nonce: "00112233445566778899aabbccddeeff",
        };
        assert!(
            r.message()
                .unwrap()
                .starts_with("cella org 2026-12 write p256\nscope lanterne.example\n")
        );
        let sig = p256_signed(&key, &r);
        assert_eq!(r.verify(&sig), Ok(()));

        // The same signature with its s high: the one write's other
        // signature, refused.
        let low = p256::ecdsa::Signature::from_slice(&sig).unwrap();
        let (rr, s) = low.split_scalars();
        let high = p256::ecdsa::Signature::from_scalars(rr, -*s).unwrap();
        assert_eq!(
            r.verify(&high.to_bytes()),
            Err(Error::Signature(
                "a P-256 signature's s is high: lower it to the order less s"
            ))
        );

        // Signed as an Ed25519 write's text, under the other first line:
        // the types are apart, so it does not verify.
        let as_ed25519 = {
            use p256::ecdsa::signature::Signer as _;
            let text = r.message().unwrap().replacen(WRITE_P256, WRITE, 1);
            let sig: p256::ecdsa::Signature = key.sign(text.as_bytes());
            sig.normalize_s().unwrap_or(sig).to_bytes()
        };
        assert_eq!(
            r.verify(&as_ed25519),
            Err(Error::Signature("the signature does not verify"))
        );

        // Another request under the same signature does not verify.
        let other = Request {
            nonce: "ffeeddccbbaa99887766554433221100",
            ..r
        };
        assert_eq!(
            other.verify(&sig),
            Err(Error::Signature("the signature does not verify"))
        );
    }

    #[test]
    fn a_key_is_checked_against_the_algorithm_it_is_named() {
        let key = p256::ecdsa::SigningKey::from_slice(&[7; 32]).unwrap();
        let point = key.verifying_key().to_encoded_point(false);
        assert_eq!(point.as_bytes().len(), 65);
        assert!(
            !Alg::P256.fits(point.as_bytes()),
            "uncompressed: one key, one id"
        );
        let compressed = key.verifying_key().to_encoded_point(true);
        assert!(Alg::P256.fits(compressed.as_bytes()));
        assert!(!Alg::Ed25519.fits(compressed.as_bytes()));
        assert!(Alg::Ed25519.fits(&[0; 32]));
        assert!(!Alg::P256.fits(&[2; 32]));
        assert!(!Alg::P256.fits(&[4; 33]));
        for c in [Alg::Ed25519, Alg::P256] {
            assert_eq!(Alg::named(c.name()), Some(c));
        }
        let r = Request {
            scope: "s",
            op: "a:b:c",
            actor: "x",
            device: point.as_bytes(),
            alg: Alg::P256,
            digest: [2; 32],
            nonce: "00112233445566778899aabbccddeeff",
        };
        assert_eq!(r.message(), Err(Error::Field("device")));
    }

    #[test]
    fn a_signature_verifies_by_the_algorithm_named_never_the_key_length() {
        // A P-256 device's write, verified as P-256; the same key and
        // signature named Ed25519 are refused before the signature is
        // checked, and an Ed25519 key named P-256 likewise.
        let key = p256::ecdsa::SigningKey::from_slice(&[7; 32]).unwrap();
        let device = key.verifying_key().to_encoded_point(true);
        let r = Request {
            scope: "lanterne.example",
            op: "invoice:invoice:issue",
            actor: "julien@lanterne.example",
            device: device.as_bytes(),
            alg: Alg::P256,
            digest: [2; 32],
            nonce: "00112233445566778899aabbccddeeff",
        };
        let sig = p256_signed(&key, &r);
        assert_eq!(r.verify(&sig), Ok(()));
        let named_ed25519 = Request {
            alg: Alg::Ed25519,
            ..r
        };
        assert_eq!(named_ed25519.verify(&sig), Err(Error::Field("device")));
        let ed = SigningKey::from_bytes(&[3; 32]).verifying_key().to_bytes();
        let named_p256 = Request {
            device: &ed,
            alg: Alg::P256,
            ..r
        };
        assert_eq!(named_p256.message(), Err(Error::Field("device")));
    }

    #[test]
    fn the_scopes_own_action_is_signed_under_its_own_line_and_in_ed25519_alone() {
        let key = SigningKey::from_bytes(&[3; 32]);
        let device = key.verifying_key().to_bytes();
        let nonce = "00112233445566778899aabbccddeeff";
        let by_scope = Request {
            scope: "lanterne.example",
            op: "motion:motion:close",
            actor: "lanterne.example",
            device: &device,
            alg: Alg::Ed25519,
            digest: [2; 32],
            nonce,
        };
        assert!(by_scope.by_scope());
        let message = by_scope.message().unwrap();
        assert!(message.starts_with("cella org 2026-12 write scope\nscope lanterne.example\n"));
        let sig = key.sign(message.as_bytes()).to_bytes();
        assert_eq!(by_scope.verify(&sig), Ok(()));
        // A device's signature of the same lines never verifies as the
        // scope's, nor the scope's as a device's.
        let as_device = Request {
            actor: "julien.example",
            ..by_scope
        };
        assert!(!as_device.by_scope());
        let device_message = as_device
            .message()
            .unwrap()
            .replace("julien.example", "lanterne.example");
        let forged = key.sign(device_message.as_bytes()).to_bytes();
        assert!(by_scope.verify(&forged).is_err());
        // The scope signs in Ed25519 alone.
        let p256 = p256::ecdsa::SigningKey::from_slice(&[7; 32]).unwrap();
        let point = p256.verifying_key().to_encoded_point(true);
        let in_p256 = Request {
            device: point.as_bytes(),
            alg: Alg::P256,
            ..by_scope
        };
        assert_eq!(in_p256.message(), Err(Error::Field("device")));
    }
}
