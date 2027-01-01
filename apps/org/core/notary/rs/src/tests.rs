//! The notary's own tests, run in Postgres by `cella test notary`: the
//! member's signature, the payload restating the request, the nonce, the
//! keyring, the guards, the chain, the verdict date's day, and a write
//! begun before its state, which alone a state table takes rows from.
//! Each runs in a transaction pgrx rolls back, on a keyring and devices of
//! its own; the notary signs with a TEST-ONLY seed that `pg_test::setup`
//! writes to the cluster's key file.

use pgrx::prelude::*;

/// The notary's TEST-ONLY key file: its Ed25519 seed, then an ML-DSA-65
/// seed apart from it; never a scope's key.
pub const NOTARY_KEY: [u8; 64] = {
    let mut file = [7; 64];
    let mut i = 32;
    while i < 64 {
        file[i] = 9;
        i += 1;
    }
    file
};

/// The vault's TEST-ONLY key.
pub const VAULT_KEY: [u8; 32] = [9; 32];

/// `cella.op()`, as every version before 0.6.0 binds it: the earlier
/// library's symbol, which the test build alone keeps so that each earlier
/// version installs on it. It declares no SQL of its own.
#[pg_extern(stable, sql = false)]
fn op() -> Option<String> {
    crate::notary::action()
}

#[pg_schema]
mod tests {
    use super::NOTARY_KEY;
    use cella_guards::head;
    use cella_guards::hex::hex;
    use cella_guards::log::{self, Basis, Entry, Key, Receipt};
    use cella_guards::sign::{self, Alg, Request};
    use cella_guards::vault;
    use ed25519_dalek::{Signer, SigningKey};
    use pgrx::JsonB;
    use pgrx::prelude::*;
    use serde_json::{Value, json};

    const SCOPE: &str = "test.example";
    const JULIEN: &str = "julien@test.example";
    const CAMILLE: &str = "camille@test.example";
    const OP: &str = "test:thing:make";
    const SALT: &str = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
    const NONCE: &str = "0123456789abcdef0123456789abcdef";

    /// Takes the tests' lock shared, as every test opens: it waits while
    /// one runs [`alone`], and lets go as its transaction rolls back.
    fn beside() {
        Spi::run("SELECT pg_advisory_xact_lock_shared(hashtext('cella test notary'))")
            .expect("the tests' lock, shared");
    }

    /// Takes the tests' lock exclusive, as a test that drops what the others
    /// read opens: it waits for every test begun [`beside`] it, and none
    /// begins until it rolls back.
    fn alone() {
        Spi::run("SELECT pg_advisory_xact_lock(hashtext('cella test notary'))")
            .expect("the tests' lock, exclusive");
    }

    /// A member's device, from a TEST-ONLY seed.
    fn device(seed: u8) -> SigningKey {
        SigningKey::from_bytes(&[seed; 32])
    }

    /// The scope, a fixed verdict date, the guards role as the org core
    /// grants it, a keyring over
    /// `t.device`, Julien's device 1 and Camille's device 2 enrolled, a
    /// span naming `t` alone, and
    /// `t.attempt`, which begins a write and submits it, and `t.tries`,
    /// which runs a statement, each answering the error it raised, if
    /// any, as `SQLSTATE message`.
    fn scope() {
        Spi::run(&format!(
            r"
SELECT set_config('cella.scope', '{SCOPE}', true), set_config('cella.clock', '2026-10-25', true);
DO $$ BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cella_guards') THEN
    CREATE ROLE cella_guards NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT;
  END IF;
END $$;
CREATE SCHEMA t;
CREATE TABLE t.device (actor text NOT NULL, device bytea NOT NULL, revoked boolean NOT NULL DEFAULT false, alg text NOT NULL DEFAULT 'ed25519');
CREATE FUNCTION t.keyring(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE
    WHEN EXISTS (SELECT FROM t.device d WHERE d.actor = $1 AND d.device = $2 AND NOT d.revoked AND d.alg <> $3)
      THEN 'the device is enrolled as ' || (SELECT d.alg FROM t.device d WHERE d.device = $2) || ', and the write is signed as ' || $3 || ': sign it as its line names'
    WHEN EXISTS (SELECT FROM t.device d WHERE d.actor = $1 AND d.device = $2 AND NOT d.revoked) THEN NULL
    ELSE 'the device is not a current key of ' || $1 END
$f$;
GRANT USAGE ON SCHEMA cella, t TO cella_guards;
GRANT SELECT ON t.device TO cella_guards;
CREATE FUNCTION t.span(op text, n bigint) RETURNS text[] LANGUAGE sql STABLE AS $f$
  SELECT ARRAY['t']
$f$;
DO $$ BEGIN
  -- A version before 0.17.0, which an upgrade test stays at, asks no span.
  IF to_regclass('cella.span') IS NOT NULL THEN
    INSERT INTO cella.span (fn, owner) VALUES ('t.span(text, bigint)', 't');
  END IF;
END $$;
INSERT INTO cella.keyring (fn, owner) VALUES ('t.keyring(text, bytea, text)', 't');
INSERT INTO t.device (actor, device) VALUES ('{JULIEN}', '\x{julien}'), ('{CAMILLE}', '\x{camille}');
CREATE FUNCTION t.attempt(op text, payload jsonb, actor text, signed jsonb) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  PERFORM cella.submit(op, payload, actor, signed);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;
CREATE FUNCTION t.tries(statement text) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE statement;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;
CREATE FUNCTION t.breaks(tamper text) RETURNS boolean LANGUAGE plpgsql AS $f$
BEGIN
  EXECUTE tamper;
  RAISE EXCEPTION '%', cella.verify_log();
EXCEPTION WHEN raise_exception THEN
  RETURN NOT SQLERRM::boolean;
END
$f$;
",
            julien = hex(&device(1).verifying_key().to_bytes()),
            camille = hex(&device(2).verifying_key().to_bytes()),
        ))
        .expect("the test scope");
    }

    /// What a handler passes as `signed`: the request, signed by `key` as
    /// `actor`'s device in `scope`.
    fn signed_in(
        scope: &str,
        key: &SigningKey,
        op: &str,
        actor: &str,
        request: &Value,
        nonce: &str,
    ) -> Value {
        let digest = sign::request_digest(request, SALT).expect("a digest");
        let device = key.verifying_key().to_bytes();
        let r = Request {
            scope,
            op,
            actor,
            device: &device,
            alg: Alg::Ed25519,
            digest,
            nonce,
        };
        let sig = key
            .sign(r.message().expect("a message").as_bytes())
            .to_bytes();
        json!({ "request": request, "device": hex(&device), "salt": SALT, "nonce": nonce, "sig": hex(&sig) })
    }

    fn signed(key: &SigningKey, actor: &str, request: &Value, nonce: &str) -> Value {
        signed_in(SCOPE, key, OP, actor, request, nonce)
    }

    /// Submits a write; `None` when it settles, else the error it raised.
    fn attempt(payload: &Value, actor: &str, signed: &Value) -> Option<String> {
        Spi::get_one_with_args::<String>(
            "SELECT t.attempt($1, $2, $3, $4)",
            &[
                OP.into(),
                JsonB(payload.clone()).into(),
                actor.into(),
                JsonB(signed.clone()).into(),
            ],
        )
        .expect("an attempt")
    }

    fn refused(payload: &Value, actor: &str, signed: &Value, why: &str) {
        let error = attempt(payload, actor, signed).expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(error.contains(why), "refused for another reason: {error}");
        assert_eq!(head(), 0, "a refusal takes no verdict");
    }

    fn head() -> i64 {
        Spi::get_one::<i64>("SELECT coalesce((SELECT n FROM cella.head), 0)")
            .expect("the head")
            .expect("a number")
    }

    fn verifies() -> bool {
        Spi::get_one::<bool>("SELECT cella.verify_log()")
            .expect("verify_log")
            .expect("a verdict")
    }

    fn settle(cents: i64) -> i64 {
        let request = json!({ "cents": cents });
        assert_eq!(
            attempt(
                &request,
                JULIEN,
                &signed(&device(1), JULIEN, &request, NONCE)
            ),
            None
        );
        Spi::get_one::<i64>("SELECT receipt FROM cella.log WHERE n = 1")
            .expect("the entry")
            .expect("its receipt")
    }

    #[pg_test]
    fn a_signed_write_settles_and_keeps_what_was_signed() {
        beside();
        scope();
        let receipt = settle(100);
        assert_eq!(head(), 1);
        assert!(verifies());
        let salt = Spi::get_one_with_args::<String>(
            "SELECT salt FROM cella.receipt WHERE n = $1",
            &[receipt.into()],
        );
        assert_eq!(salt.expect("the salt").as_deref(), Some(SALT));
        let signer = Spi::get_one::<Vec<u8>>(
            "SELECT public FROM cella.signer WHERE id = (SELECT key FROM cella.log WHERE n = 1)",
        );
        assert_eq!(
            signer.expect("the signer"),
            Some(Key::read(&NOTARY_KEY).expect("the seed").public().to_vec())
        );
        let kept = |n: i64, request: Value| {
            Spi::get_one_with_args::<bool>(
                "SELECT cella.signed($1, $2)",
                &[n.into(), JsonB(request).into()],
            )
            .expect("signed")
        };
        assert_eq!(kept(receipt, json!({ "cents": 100 })), Some(true));
        assert_eq!(kept(receipt, json!({ "cents": 101 })), Some(false));
        assert_eq!(kept(receipt + 1000, json!({ "cents": 100 })), None);
    }

    #[pg_test]
    fn the_salt_and_signed_are_the_owners() {
        beside();
        scope();
        let public = |what: &str| {
            Spi::get_one_with_args::<bool>(
                "SELECT has_column_privilege('public', 'cella.receipt', $1, 'SELECT')",
                &[what.into()],
            )
            .expect("a privilege")
        };
        assert_eq!(public("salt"), Some(false));
        assert_eq!(public("request"), Some(true));
        let call = Spi::get_one::<bool>(
            "SELECT has_function_privilege('public', 'cella.signed(bigint, jsonb)', 'EXECUTE')",
        );
        assert_eq!(call.expect("a privilege"), Some(false));
    }

    #[pg_test]
    fn an_unsigned_write_is_refused() {
        beside();
        scope();
        refused(
            &json!({ "cents": 100 }),
            JULIEN,
            &json!({}),
            "is not signed",
        );
    }

    /// A P-256 device's key, compressed, from a TEST-ONLY seed, and what a
    /// handler passes when it signs as Julien, `s` low and the proof naming
    /// `alg`, none when `None`.
    fn p256_signed(seed: u8, request: &Value, alg: Option<&str>) -> (String, Value) {
        use p256::ecdsa::signature::Signer as _;
        let key = p256::ecdsa::SigningKey::from_slice(&[seed; 32]).expect("a P-256 key");
        let device = key
            .verifying_key()
            .to_encoded_point(true)
            .as_bytes()
            .to_vec();
        let r = Request {
            scope: SCOPE,
            op: OP,
            actor: JULIEN,
            device: &device,
            alg: Alg::P256,
            digest: sign::request_digest(request, SALT).expect("a digest"),
            nonce: NONCE,
        };
        let sig: p256::ecdsa::Signature = key.sign(r.message().expect("a message").as_bytes());
        let sig = sig.normalize_s().unwrap_or(sig);
        let mut proof = json!({ "request": request, "device": hex(&device), "salt": SALT, "nonce": NONCE, "sig": hex(&sig.to_bytes()) });
        if let Some(alg) = alg {
            proof["alg"] = json!(alg);
        }
        (hex(&device), proof)
    }

    #[pg_test]
    fn a_p256_device_signs_a_write_the_log_verifies() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let (device, proof) = p256_signed(5, &request, Some("p256"));
        Spi::run(&format!(
            "INSERT INTO t.device (actor, device, alg) VALUES ('{JULIEN}', '\\x{device}', 'p256')"
        ))
        .expect("the P-256 device enrolled");
        assert_eq!(attempt(&request, JULIEN, &proof), None);
        assert_eq!(head(), 1);
        assert!(verifies());
        let kept = Spi::get_one::<Vec<u8>>("SELECT device FROM cella.receipt");
        assert_eq!(kept.expect("the receipt").map(|d| d.len()), Some(33));
        let named = Spi::get_one::<String>("SELECT alg FROM cella.receipt");
        assert_eq!(
            named.expect("the receipt").as_deref(),
            Some("p256"),
            "the receipt keeps the algorithm its device signed on, which verify_log verifies it by"
        );
    }

    #[pg_test]
    fn a_write_on_another_algorithm_than_its_keys_is_refused() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let (p256, unnamed) = p256_signed(5, &request, None);
        Spi::run(&format!(
            "INSERT INTO t.device (actor, device, alg) VALUES ('{JULIEN}', '\\x{p256}', 'p256')"
        ))
        .expect("the P-256 device enrolled");
        refused(&request, JULIEN, &unnamed, "is signed as Ed25519 by device");
        let (_, named) = p256_signed(5, &request, Some("ed25519"));
        refused(
            &request,
            JULIEN,
            &named,
            "whose key is no Ed25519 key: sign it on the algorithm its line in the keyring names",
        );
        let (_, unknown) = p256_signed(5, &request, Some("secp256k1"));
        refused(
            &request,
            JULIEN,
            &unknown,
            "is signed on algorithm secp256k1, which the notary does not verify",
        );
        let mut ed = signed(&device(1), JULIEN, &request, NONCE);
        ed["alg"] = json!("p256");
        refused(&request, JULIEN, &ed, "is signed as P-256 by device");
    }

    #[pg_test]
    fn a_write_signed_in_another_algorithm_than_its_line_names_is_refused() {
        beside();
        scope();
        // A P-256 key whose line names Ed25519: the signature verifies on
        // the algorithm its proof names, and the keyring, reading the line,
        // refuses it, so a key is verified by the name its enrolment gave
        // it and never by its length.
        let request = json!({ "cents": 100 });
        let (p256, proof) = p256_signed(6, &request, Some("p256"));
        Spi::run(&format!(
            "INSERT INTO t.device (actor, device, alg) VALUES ('{JULIEN}', '\\x{p256}', 'ed25519')"
        ))
        .expect("the P-256 device, its line naming Ed25519");
        refused(
            &request,
            JULIEN,
            &proof,
            "the device is enrolled as ed25519, and the write is signed as p256",
        );
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn a_p256_signature_with_its_s_high_is_refused() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let (device, mut proof) = p256_signed(5, &request, Some("p256"));
        Spi::run(&format!(
            "INSERT INTO t.device (actor, device, alg) VALUES ('{JULIEN}', '\\x{device}', 'p256')"
        ))
        .expect("the P-256 device enrolled");
        let low = cella_guards::hex::unhex(proof["sig"].as_str().expect("a sig")).expect("hex");
        let low = p256::ecdsa::Signature::from_slice(&low).expect("a signature");
        let (r, s) = low.split_scalars();
        let high = p256::ecdsa::Signature::from_scalars(r, -*s).expect("a signature");
        proof["sig"] = json!(hex(&high.to_bytes()));
        refused(
            &request,
            JULIEN,
            &proof,
            "s is high: lower it to the order less s",
        );
    }

    #[pg_test]
    fn a_signature_by_another_key_is_refused() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let mut forged = signed(&device(3), JULIEN, &request, NONCE);
        forged["device"] = json!(hex(&device(1).verifying_key().to_bytes()));
        refused(&request, JULIEN, &forged, "the signature does not verify");
    }

    #[pg_test]
    fn a_request_swapped_under_its_signature_is_refused() {
        beside();
        scope();
        let mut swapped = signed(&device(1), JULIEN, &json!({ "cents": 100 }), NONCE);
        swapped["request"] = json!({ "cents": 900 });
        refused(
            &json!({ "cents": 900 }),
            JULIEN,
            &swapped,
            "the signature does not verify",
        );
    }

    #[pg_test]
    fn a_signature_names_its_scope_op_and_actor() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let elsewhere = signed_in("other.example", &device(1), OP, JULIEN, &request, NONCE);
        refused(
            &request,
            JULIEN,
            &elsewhere,
            "the signature does not verify",
        );
        let another_op = signed_in(
            SCOPE,
            &device(1),
            "test:thing:drop",
            JULIEN,
            &request,
            NONCE,
        );
        refused(
            &request,
            JULIEN,
            &another_op,
            "the signature does not verify",
        );
        refused(
            &request,
            CAMILLE,
            &signed(&device(1), JULIEN, &request, NONCE),
            "the signature does not verify",
        );
    }

    #[pg_test]
    fn a_payload_restates_the_request_or_is_refused() {
        beside();
        scope();
        let request = json!({ "cents": 100, "note": "lunch" });
        let s = signed(&device(1), JULIEN, &request, NONCE);
        refused(
            &json!({ "cents": 900 }),
            JULIEN,
            &s,
            "the payload's cents is not what the member signed",
        );
        assert_eq!(
            attempt(&json!({ "cents": 100, "entry": "7" }), JULIEN, &s),
            None
        );
        assert_eq!(head(), 1);
    }

    #[pg_test]
    fn only_an_import_names_its_batch_and_effective_date_under_import() {
        beside();
        scope();
        let spoofed = json!({ "cents": 100, "import": { "id": 1, "effective": "2001-01-01" } });
        refused(
            &spoofed,
            JULIEN,
            &signed(&device(1), JULIEN, &spoofed, NONCE),
            "names an import under import, where the notary names an imported entry's batch",
        );
        let run = json!({ "cents": 100, "import": "r-1" });
        assert_eq!(
            attempt(&run, JULIEN, &signed(&device(1), JULIEN, &run, NONCE)),
            None,
            "a value under import that is no object is a write's own"
        );
    }

    #[pg_test]
    fn a_nonce_counts_once() {
        beside();
        scope();
        settle(100);
        // The next write is another transaction's, which begins afresh.
        crate::notary::forget_begun();
        let again = json!({ "cents": 200 });
        let error =
            attempt(&again, JULIEN, &signed(&device(1), JULIEN, &again, NONCE)).expect("a refusal");
        assert!(
            error.starts_with("09000 ") && error.contains("was already counted"),
            "{error}"
        );
        assert_eq!(head(), 1);
    }

    /// Runs a statement; `None` when it passes, else its error.
    fn tries(statement: &str) -> Option<String> {
        Spi::get_one_with_args::<String>("SELECT t.tries($1)", &[statement.into()]).expect("a try")
    }

    fn submits(actor: &str, signed: &Value) -> Option<String> {
        let submit =
            format!("SELECT cella.submit('{OP}', '{{\"cents\": 100}}', '{actor}', '{signed}')");
        tries(&submit)
    }

    /// An amount is its minor units, and a decimal is read and written by
    /// its currency's exponent from `cella.currency`: two digits for the
    /// euro, none for Iceland's krona, three for Kuwait's dinar; a
    /// decimal past them is refused, never rounded, and an unknown code too.
    #[pg_test]
    fn an_amount_is_minor_units_read_by_its_currency() {
        beside();
        scope();
        let answer = |q: &str| Spi::get_one::<String>(q).expect("an answer");
        assert_eq!(
            answer("SELECT '1250'::cella.amount::text").as_deref(),
            Some("1250")
        );
        assert_eq!(
            answer("SELECT cella.parse('12.5', 'EUR')::text").as_deref(),
            Some("1250")
        );
        assert_eq!(
            answer("SELECT cella.parse('5000', 'ISK')::text").as_deref(),
            Some("5000")
        );
        assert_eq!(
            answer("SELECT cella.decimal(5000, 'ISK')").as_deref(),
            Some("5000")
        );
        assert_eq!(
            answer("SELECT cella.decimal(-1250, 'EUR')").as_deref(),
            Some("-12.50")
        );
        assert_eq!(
            answer("SELECT cella.decimal(1234, 'KWD')").as_deref(),
            Some("1.234")
        );
        assert_eq!(
            answer("SELECT cella.to_numeric(5000::bigint::cella.amount, 'ISK')::text").as_deref(),
            Some("5000")
        );
        assert_eq!(
            answer("SELECT cella.to_numeric(1250::bigint::cella.amount, 'EUR')::text").as_deref(),
            Some("12.50")
        );
        for (statement, says) in [
            ("SELECT cella.parse('5000.5', 'ISK')", "at most 0 decimals"),
            ("SELECT cella.parse('1.234', 'EUR')", "at most 2 decimals"),
            ("SELECT cella.parse('1', 'EUX')", "EUX is no currency"),
            (
                "SELECT '12.50'::cella.amount",
                "its minor units, a whole number",
            ),
            ("SELECT '0'::cella.amount", "must be positive"),
        ] {
            let error = tries(statement).expect("a refusal");
            assert!(error.contains(says), "{statement}: {error}");
        }
    }

    #[pg_test]
    fn a_write_not_begun_is_refused() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let error =
            submits(JULIEN, &signed(&device(1), JULIEN, &request, NONCE)).expect("a refusal");
        assert!(
            error.starts_with("09000 ") && error.contains("was not begun"),
            "{error}"
        );
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn a_verdict_settles_only_the_write_begun() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        let camille = signed(&device(2), CAMILLE, &request, NONCE);
        Spi::run(&format!(
            "SELECT cella.begin('{OP}', '{CAMILLE}', '{camille}')"
        ))
        .expect("a begin");
        let error =
            submits(JULIEN, &signed(&device(1), JULIEN, &request, NONCE)).expect("a refusal");
        assert!(
            error.contains("is not the write this transaction began, test:thing:make by its actor"),
            "{error}"
        );
        let again = tries(&format!(
            "SELECT cella.begin('{OP}', '{JULIEN}', '{camille}')"
        ))
        .expect("a refusal");
        assert!(
            again.starts_with("09000 ") && again.contains("opened test:thing:make already"),
            "{again}"
        );
        assert_eq!(head(), 0);
    }

    /// Whether this transaction reads as a write's, `cella.writing()`.
    fn writing() -> bool {
        Spi::get_one::<bool>("SELECT cella.writing()")
            .expect("writing")
            .expect("a boolean")
    }

    /// Only a write `begin` opened, its signature checked, reads as a
    /// write's: never a setting the app's role can set, never a begin
    /// whose envelope does not check, never a dry run, and never past a
    /// savepoint rolled back over its begin; and `submit` settles only the
    /// signature the write began with.
    #[pg_test]
    fn only_a_write_begun_signed_reads_as_writing() {
        beside();
        scope();
        assert!(!writing(), "no write begun");
        assert_eq!(
            Spi::get_one::<String>("SELECT context FROM pg_settings WHERE name = 'cella.writing'")
                .expect("the setting"),
            Some("superuser".into()),
            "only a superuser sets cella.writing"
        );
        let request = json!({ "cents": 100 });
        let julien = hex(&device(1).verifying_key().to_bytes());
        let mut forged = signed(&device(2), JULIEN, &request, NONCE);
        forged["device"] = json!(julien);
        for (envelope, says) in [
            (json!({}), "is not signed"),
            (forged, "the signature does not verify"),
            (
                signed_in(
                    SCOPE,
                    &device(1),
                    "test:other:make",
                    JULIEN,
                    &request,
                    NONCE,
                ),
                "the signature does not verify",
            ),
        ] {
            let error = tries(&format!(
                "SELECT cella.begin('{OP}', '{JULIEN}', '{envelope}')"
            ))
            .expect("a refusal");
            assert!(
                error.starts_with("09000 ") && error.contains(says),
                "{says}: {error}"
            );
            assert!(!writing(), "{says}: a begin refused reads as no write's");
        }
        // On an empty log the founding enrols its signer's device in its
        // own state, so no keyring is asked at begin and the write reads
        // as a write's, nothing being written; once the log holds an
        // entry, a device the keyring does not hold is refused at begin,
        // but for an op whose write enrols the device that signs it, as an
        // invitation's take-up, which begins reading as its reader, and
        // `submit` asks the keyring after its state.
        let stranger = signed(&device(2), JULIEN, &request, NONCE);
        let founding = tries(&format!(
            "DO $$ BEGIN PERFORM cella.begin('{OP}', '{JULIEN}', '{stranger}');
               IF NOT cella.writing() THEN RAISE EXCEPTION 'founding, yet not writing'; END IF;
               RAISE EXCEPTION 'undone'; END $$"
        ))
        .expect("a raise");
        assert!(founding.contains("undone"), "{founding}");
        Spi::run("INSERT INTO cella.head VALUES (true, 0, decode(repeat('00', 32), 'hex')) ON CONFLICT DO NOTHING; UPDATE cella.head SET n = 1")
            .expect("a log of one entry");
        let error = tries(&format!(
            "SELECT cella.begin('{OP}', '{JULIEN}', '{stranger}')"
        ))
        .expect("a refusal");
        assert!(
            error.starts_with("09000 ") && error.contains("the device is not a current key of"),
            "{error}"
        );
        assert!(!writing(), "a stranger's device reads as no write's");
        Spi::run(&format!("SELECT cella.lets_enrol('{OP}')"))
            .expect("an op that enrols its signer");
        let unkeyed = tries(&format!(
            "DO $$ BEGIN PERFORM cella.begin('{OP}', '{JULIEN}', '{stranger}');
               IF cella.writing() THEN RAISE EXCEPTION 'a device the keyring does not hold reads as a write''s'; END IF;
               RAISE EXCEPTION 'undone'; END $$"
        ))
        .expect("a raise");
        assert!(unkeyed.contains("undone"), "{unkeyed}");
        assert_eq!(
            Spi::get_one::<bool>(
                "SELECT has_function_privilege('public', 'cella.lets_enrol(text)', 'EXECUTE')"
            )
            .expect("the privilege"),
            Some(false),
            "PUBLIC may not list an op as enrolling its signer"
        );
        let good = signed(&device(1), JULIEN, &request, NONCE);
        let undone = tries(&format!(
            "DO $$ BEGIN PERFORM cella.begin('{OP}', '{JULIEN}', '{good}');
               IF NOT cella.writing() THEN RAISE EXCEPTION 'begun, yet not writing'; END IF;
               RAISE EXCEPTION 'undone'; END $$"
        ))
        .expect("a raise");
        assert!(undone.contains("undone"), "{undone}");
        assert!(
            !writing(),
            "a savepoint rolled back past the begin undoes its reading"
        );
        let rehearsed = tries(&format!(
            "DO $$ BEGIN PERFORM cella.rehearse('{OP}', '{JULIEN}', '\\x{julien}');
               IF cella.writing() THEN RAISE EXCEPTION 'a rehearsal reads as a write''s'; END IF;
               PERFORM cella.submit('{OP}', '{request}', '{JULIEN}', '{good}'); END $$"
        ))
        .expect("a refusal");
        assert!(
            rehearsed.contains("was rehearsed, not begun: a dry run settles nothing"),
            "{rehearsed}"
        );
        Spi::run(&format!("SELECT cella.begin('{OP}', '{JULIEN}', '{good}')")).expect("a begin");
        assert!(writing(), "a write begun signed reads as a write's");
        let other = signed(
            &device(1),
            JULIEN,
            &request,
            "fedcba9876543210fedcba9876543210",
        );
        let error = submits(JULIEN, &other).expect("a refusal");
        assert!(
            error.contains("is signed otherwise than the write this transaction began"),
            "{error}"
        );
        assert_eq!(head(), 1, "nothing settled past the log's one entry");
    }

    #[pg_test]
    fn a_state_table_takes_rows_only_inside_a_write() {
        beside();
        scope();
        Spi::run("CREATE TABLE t.thing (n integer); INSERT INTO t.thing VALUES (1)")
            .expect("a table");
        assert_eq!(
            Spi::get_one::<bool>("SELECT cella.notarise('t.thing')").expect("registered"),
            Some(true)
        );
        assert_eq!(
            Spi::get_one::<bool>("SELECT cella.notarise('t.thing')").expect("once"),
            Some(false)
        );
        let listed = Spi::get_one::<bool>(
            "SELECT EXISTS (SELECT FROM cella.state WHERE schema = 't' AND tab = 'thing')",
        )
        .expect("listed");
        assert_eq!(listed, Some(true));
        for statement in [
            "INSERT INTO t.thing VALUES (2)",
            "UPDATE t.thing SET n = 3",
            "DELETE FROM t.thing",
            "TRUNCATE t.thing",
        ] {
            let error = tries(statement).expect("a refusal");
            assert!(
                error.starts_with("09000 ") && error.contains("t.thing is written outside a write"),
                "{statement}: {error}"
            );
        }
        // A savepoint rolled back past the begin undoes it.
        let julien = signed(&device(1), JULIEN, &json!({ "cents": 100 }), NONCE);
        let undone = format!(
            "DO $$ BEGIN PERFORM cella.begin('{OP}', '{JULIEN}', '{julien}'); RAISE EXCEPTION 'undone'; END $$"
        );
        assert!(tries(&undone).is_some_and(|e| e.contains("undone")));
        assert!(
            tries("INSERT INTO t.thing VALUES (2)")
                .is_some_and(|e| e.contains("written outside a write"))
        );
        // A superuser may unbind, as the migrations do.
        Spi::run("SET LOCAL cella.unbound = on").expect("unbound");
        assert_eq!(tries("INSERT INTO t.thing VALUES (2)"), None);
        Spi::run("SET LOCAL cella.unbound = off").expect("bound");
        Spi::run(&format!(
            "SELECT cella.begin('{OP}', '{JULIEN}', '{julien}')"
        ))
        .expect("a begin");
        assert_eq!(tries("INSERT INTO t.thing VALUES (3)"), None);
        assert_eq!(
            Spi::get_one::<i64>("SELECT count(*) FROM t.thing").expect("the rows"),
            Some(3)
        );
    }

    /// A table of the write's own slice, `t.made`, and one of another,
    /// `person.device`, both registered; and `t.writes`, which begins a
    /// write, runs `rows` and submits it, keeping its state uncommitted for
    /// the commit's checks.
    fn slices() {
        Spi::run(
            r"
CREATE TABLE t.made (cents bigint NOT NULL);
SELECT cella.notarise('t.made');
CREATE SCHEMA person;
CREATE TABLE person.device (actor text NOT NULL, device bytea NOT NULL);
SELECT cella.notarise('person.device');
CREATE FUNCTION t.writes(op text, payload jsonb, actor text, signed jsonb, rows text) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  EXECUTE rows;
  PERFORM cella.submit(op, payload, actor, signed);
END
$f$;",
        )
        .expect("two slices");
    }

    /// A signed write submitted with `rows` run before its verdict.
    fn writes(rows: &str) {
        let request = json!({ "cents": 100 });
        Spi::run_with_args(
            "SELECT t.writes($1, $2, $3, $4, $5)",
            &[
                OP.into(),
                JsonB(request.clone()).into(),
                JULIEN.into(),
                JsonB(signed(&device(1), JULIEN, &request, NONCE)).into(),
                rows.into(),
            ],
        )
        .expect("the write settles, its rows unjudged until commit");
        assert_eq!(head(), 1);
    }

    #[pg_test(
        error = "test:thing:make changed 1 row(s) of person.device, a slice no entry of its write spans (it spans t): a write commits only rows of its ops' own slices and of those whose published writes they call, so person's rows change by a write of its own"
    )]
    fn a_device_planted_beside_a_signed_write_is_refused_at_commit() {
        beside();
        scope();
        slices();
        writes(&format!(
            "INSERT INTO t.made VALUES (100); INSERT INTO person.device VALUES ('{CAMILLE}', '\\x00')"
        ));
        // What the transaction's commit runs.
        crate::notary::settled();
    }

    #[pg_test]
    fn a_write_of_its_own_slices_commits() {
        beside();
        scope();
        slices();
        writes("INSERT INTO t.made VALUES (100)");
        crate::notary::settled();
        // The span names both slices: a row of each commits.
        Spi::run(
            "CREATE FUNCTION t.both(op text, n bigint) RETURNS text[] LANGUAGE sql STABLE AS $f$ SELECT ARRAY['person', 't'] $f$;
             UPDATE cella.span SET fn = 't.both(text, bigint)'",
        )
        .expect("a wider span");
        assert_eq!(
            tries(&format!(
                "INSERT INTO person.device VALUES ('{CAMILLE}', '\\x00')"
            )),
            None
        );
        crate::notary::settled();
        let public = Spi::get_one::<bool>(
            "SELECT has_table_privilege('public', 'cella.span', 'INSERT') OR has_table_privilege('public', 'cella.span', 'UPDATE')",
        );
        assert_eq!(public.expect("a privilege"), Some(false));
    }

    #[pg_test]
    fn a_write_of_no_state_row_asks_no_reach() {
        beside();
        scope();
        Spi::run("DELETE FROM cella.span").expect("no span");
        settle(100);
        crate::notary::settled();
    }

    #[pg_test(
        error = "no span is registered, so no write commits a row of a state table: the org core registers its own in cella.span"
    )]
    fn no_span_no_row() {
        beside();
        scope();
        slices();
        Spi::run("DELETE FROM cella.span").expect("no span");
        writes("INSERT INTO t.made VALUES (100)");
        crate::notary::settled();
    }

    #[pg_test]
    fn the_keyring_says_which_devices_are_current() {
        beside();
        scope();
        let request = json!({ "cents": 100 });
        refused(
            &request,
            JULIEN,
            &signed(&device(3), JULIEN, &request, NONCE),
            "the device is not a current key of julien",
        );
        refused(
            &request,
            JULIEN,
            &signed(&device(2), JULIEN, &request, NONCE),
            "the device is not a current key of julien",
        );
        Spi::run("UPDATE t.device SET revoked = true WHERE actor = 'julien@test.example'")
            .expect("a revocation");
        refused(
            &request,
            JULIEN,
            &signed(&device(1), JULIEN, &request, NONCE),
            "the device is not a current key of julien",
        );
    }

    #[pg_test]
    fn no_keyring_no_write() {
        beside();
        scope();
        Spi::run("DELETE FROM cella.keyring").expect("no keyring");
        let request = json!({ "cents": 100 });
        let error = attempt(
            &request,
            JULIEN,
            &signed(&device(1), JULIEN, &request, NONCE),
        )
        .expect("an error");
        assert!(error.contains("no keyring is registered"), "{error}");
    }

    #[pg_test]
    fn a_rule_refuses_with_its_reason() {
        beside();
        scope();
        Spi::run(
            "CREATE FUNCTION t.small(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
               SELECT CASE WHEN (payload->>'cents')::bigint > 500 THEN cella.action() || ' is over 500 cents' END
             $f$;
             INSERT INTO cella.guard (op, fn, owner) VALUES ('test:thing:make', 't.small(jsonb)', 't');",
        )
        .expect("a guard");
        let big = json!({ "cents": 900 });
        refused(
            &big,
            JULIEN,
            &signed(&device(1), JULIEN, &big, NONCE),
            "test:thing:make is over 500 cents",
        );
        settle(100);
        let guards =
            Spi::get_one::<String>("SELECT guards->0->>'function' FROM cella.log WHERE n = 1")
                .expect("the entry's guards");
        assert_eq!(guards.as_deref(), Some("t.small(jsonb)"));
        assert!(verifies());
    }

    /// The op the scope signs in these tests, as a motion's close at its
    /// deadline is the one it signs in the org app.
    const CLOSE: &str = "test:thing:close";

    /// `test:thing:close` listed in `cella.scope_acts`, a guard on it that
    /// holds only the scope's own write and only a thing that is due, as
    /// the motion feat's hold a motion's close only once its deadline has
    /// passed, one on `test:thing:make` refusing a write `cella.by_scope()`
    /// reads as the scope's, and `t.as_scope`, which begins the scope's
    /// own write and submits it, answering the error it raised, if any.
    fn scope_acts() {
        Spi::run(&format!(
            r"
SELECT cella.lets_scope_act('{CLOSE}');
CREATE FUNCTION t.due(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE
    WHEN NOT cella.by_scope() THEN cella.action() || ' is the scope''s alone'
    WHEN NOT (payload->>'due')::boolean THEN 'thing ' || (payload->>'thing') || ' is not yet due'
  END
$f$;
CREATE FUNCTION t.a_person(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE WHEN cella.by_scope() THEN cella.action() || ' reads as the scope''s' END
$f$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('{CLOSE}', 't.due(jsonb)', 't'), ('{OP}', 't.a_person(jsonb)', 't');
CREATE FUNCTION t.as_scope(op text, payload jsonb) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE
  envelope jsonb;
BEGIN
  envelope := cella.begin_as_scope(op, payload);
  PERFORM cella.submit(op, payload, current_setting('cella.scope'), envelope);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;
"
        ))
        .expect("the scope's own op");
    }

    fn as_scope(op: &str, payload: &Value) -> Option<String> {
        Spi::get_one_with_args::<String>(
            "SELECT t.as_scope($1, $2)",
            &[op.into(), JsonB(payload.clone()).into()],
        )
        .expect("the scope's attempt")
    }

    #[pg_test]
    fn the_scope_signs_its_own_write_on_an_op_a_slice_lists() {
        beside();
        scope();
        scope_acts();
        assert_eq!(
            Spi::get_one::<bool>("SELECT cella.by_scope()").expect("by_scope"),
            Some(false)
        );
        assert_eq!(
            as_scope(CLOSE, &json!({ "thing": "t-1", "due": true })),
            None
        );
        assert_eq!(head(), 1);
        let (actor, device) = Spi::get_two::<String, Vec<u8>>(
            "SELECT r.actor, r.device FROM cella.receipt r JOIN cella.log l ON l.receipt = r.n WHERE l.n = 1",
        )
        .expect("the receipt");
        assert_eq!(actor.as_deref(), Some(SCOPE));
        assert_eq!(
            device,
            Some(Key::read(&NOTARY_KEY).expect("the seed").public().to_vec())
        );
        let (entry, alg) = Spi::get_two::<String, String>(
            "SELECT l.actor, r.alg FROM cella.receipt r JOIN cella.log l ON l.receipt = r.n WHERE l.n = 1",
        )
        .expect("the entry");
        assert_eq!(entry.as_deref(), Some(SCOPE));
        assert_eq!(alg.as_deref(), Some("ed25519"));
        assert!(verifies());
    }

    #[pg_test]
    fn a_persons_write_never_reads_as_the_scopes() {
        beside();
        scope();
        scope_acts();
        settle(100);
        assert!(verifies());
    }

    #[pg_test]
    fn the_scopes_write_its_guard_refuses_takes_no_verdict() {
        beside();
        scope();
        scope_acts();
        let error = as_scope(CLOSE, &json!({ "thing": "t-1", "due": false })).expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(error.contains("thing t-1 is not yet due"), "{error}");
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn the_scope_signs_no_op_a_slice_does_not_list() {
        beside();
        scope();
        scope_acts();
        let error = as_scope(OP, &json!({ "cents": 100 })).expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(
            error.contains("test:thing:make is no action the scope signs"),
            "{error}"
        );
        assert_eq!(head(), 0);
        let signed =
            Spi::get_one::<i64>("SELECT count(*) FROM cella.receipt").expect("the receipts");
        assert_eq!(signed, Some(0));
    }

    /// What a handler would pass as the scope's own envelope, signed by
    /// the notary's TEST-ONLY key for `op`, outside `begin_as_scope`.
    fn scope_signed(op: &str, request: &Value) -> Value {
        let key = Key::read(&NOTARY_KEY).expect("the seed");
        let device = key.public();
        let r = Request {
            scope: SCOPE,
            op,
            actor: SCOPE,
            device: &device,
            alg: Alg::Ed25519,
            digest: sign::request_digest(request, SALT).expect("a digest"),
            nonce: NONCE,
        };
        let sig = key.sign_as_scope(&r).expect("the scope's signature");
        json!({ "request": request, "device": hex(&device), "salt": SALT, "nonce": NONCE, "sig": hex(&sig) })
    }

    #[pg_test]
    fn the_scopes_key_settles_nothing_else_and_no_other_key_signs_as_the_scope() {
        beside();
        scope();
        scope_acts();
        // The scope's key, on an op the registry does not list, passed to
        // `begin` itself.
        let request = json!({ "cents": 100 });
        refused(
            &request,
            SCOPE,
            &scope_signed(OP, &request),
            "test:thing:make is no action the scope signs",
        );
        // A member's key claiming the scope's address, its own signature
        // good, on the op the scope may sign.
        let close = json!({ "thing": "t-1", "due": true });
        let error = Spi::get_one_with_args::<String>(
            "SELECT t.attempt($1, $2, $3, $4)",
            &[
                CLOSE.into(),
                JsonB(close.clone()).into(),
                SCOPE.into(),
                JsonB(signed_in(SCOPE, &device(1), CLOSE, SCOPE, &close, NONCE)).into(),
            ],
        )
        .expect("an attempt")
        .expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(
            error.contains("which is not the scope's key in office"),
            "{error}"
        );
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn only_a_superuser_lists_an_op_the_scope_signs() {
        beside();
        scope();
        let public = Spi::get_one::<bool>(
            "SELECT has_function_privilege('public', 'cella.lets_scope_act(text)', 'EXECUTE')",
        )
        .expect("a privilege");
        assert_eq!(public, Some(false));
    }

    /// A guard refusing an item over 500 cents, a registered state table
    /// each item writes, and `t.call`, which begins a call, opens, writes and
    /// judges each item in a savepoint of its own, but the item at `skip`,
    /// which it writes and never judges, and the one at `unrolled`, which
    /// it writes and lists refused without rolling it back, keeps each item
    /// refused with its reason, and submits the call once, answering the
    /// error it raised.
    fn calls() {
        Spi::run(
            r"
CREATE FUNCTION t.small(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE WHEN (payload->>'cents')::bigint > 500 THEN cella.action() || ' is over 500 cents' END
$f$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('test:thing:make', 't.small(jsonb)', 't');
CREATE TABLE t.made (cents bigint NOT NULL);
SELECT cella.notarise('t.made');
CREATE FUNCTION t.call(op text, items jsonb, actor text, signed jsonb, atomic boolean, skip int, unrolled int) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE
  refused jsonb := '[]';
BEGIN
  PERFORM cella.begin(op, actor, signed);
  FOR i IN 0 .. jsonb_array_length(items) - 1 LOOP
    BEGIN
      PERFORM cella.item(i);
      INSERT INTO t.made (cents) VALUES ((items -> i ->> 'cents')::bigint);
      IF i = unrolled THEN
        refused := refused || jsonb_build_object('item', i, 'reason', 'the handler refused it');
      ELSIF i <> skip THEN
        PERFORM cella.judge(items -> i);
      END IF;
    EXCEPTION WHEN SQLSTATE '09000' THEN
      refused := refused || jsonb_build_object('item', i, 'reason', SQLERRM, 'fix', 'ask for 500 cents or less');
    END;
  END LOOP;
  PERFORM cella.submit(op, items, refused, actor, signed, atomic);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;",
        )
        .expect("a call's scope");
    }

    /// Makes a call of `items`, each its own request, signed once by
    /// Julien's device; `None` when it settles, else the error it raised.
    fn call(items: &Value, request: &Value, atomic: bool, skip: i32) -> Option<String> {
        unrolled(items, request, atomic, skip, -1)
    }

    /// Makes a call as `call` does, but the item at `unrolled`, which is
    /// written, listed refused and never rolled back to its savepoint.
    fn unrolled(
        items: &Value,
        request: &Value,
        atomic: bool,
        skip: i32,
        unrolled: i32,
    ) -> Option<String> {
        let signed = signed(&device(1), JULIEN, request, NONCE);
        Spi::get_one_with_args::<String>(
            "SELECT t.call($1, $2, $3, $4, $5, $6, $7)",
            &[
                OP.into(),
                JsonB(items.clone()).into(),
                JULIEN.into(),
                JsonB(signed).into(),
                atomic.into(),
                skip.into(),
                unrolled.into(),
            ],
        )
        .expect("a call")
    }

    fn made() -> Vec<i64> {
        Spi::get_one::<Vec<i64>>(
            "SELECT coalesce(array_agg(cents ORDER BY cents), '{}') FROM t.made",
        )
        .expect("the rows made")
        .unwrap_or_default()
    }

    #[pg_test]
    fn a_call_is_one_entry_signed_once_with_each_item_s_outcome() {
        beside();
        scope();
        calls();
        let items = json!([{ "cents": 100 }, { "cents": 900 }, { "cents": 200 }]);
        assert_eq!(call(&items, &items, false, -1), None);
        assert_eq!(head(), 1, "one call, one entry");
        assert_eq!(
            Spi::get_one::<i64>("SELECT count(*) FROM cella.receipt").expect("the receipts"),
            Some(1),
            "one call, one receipt"
        );
        assert_eq!(
            made(),
            vec![100, 200],
            "the refused item's savepoint rolled back"
        );
        let call = Spi::get_one::<JsonB>("SELECT form -> '$call' FROM cella.log WHERE n = 1")
            .expect("the entry's call")
            .expect("a call")
            .0;
        assert_eq!(call[0], json!({ "cents": 100 }));
        assert_eq!(call[2], json!({ "cents": 200 }));
        assert_eq!(
            call[1]["$refused"]["reason"].as_str(),
            Some("test:thing:make is over 500 cents")
        );
        assert_eq!(
            call[1]["$refused"]["fix"].as_str(),
            Some("ask for 500 cents or less")
        );
        assert_eq!(
            Spi::get_one::<String>("SELECT guards->0->>'function' FROM cella.log WHERE n = 1")
                .expect("the entry's guards")
                .as_deref(),
            Some("t.small(jsonb)")
        );
        assert!(verifies());
        let about = Spi::get_one::<bool>(
            r#"SELECT cella.about('circle:role:seat', '{"$call": [{"role": "r-1", "circle": "web"}, {"$refused": {"reason": "no"}}, {"role": "r-2", "circle": "web"}]}')
                 = ARRAY['r-1', 'web', 'r-2', 'web']"#,
        );
        assert_eq!(
            about.expect("about"),
            Some(true),
            "a call is about each item's records"
        );
    }

    #[pg_test]
    fn a_call_with_nothing_applied_or_atomic_with_a_refusal_is_refused_whole() {
        beside();
        scope();
        calls();
        let some = json!([{ "cents": 100 }, { "cents": 900 }]);
        let error = call(&some, &some, true, -1).expect("an atomic refusal");
        assert!(
            error.starts_with("09000 ")
                && error.contains("is atomic and 1 of its 2 items were refused")
                && error.contains("item 1: test:thing:make is over 500 cents"),
            "{error}"
        );
        let none = json!([{ "cents": 800 }, { "cents": 900 }]);
        let error = call(&none, &none, false, -1).expect("a refusal");
        assert!(
            error.starts_with("09000 ")
                && error.contains("none of test:thing:make's 2 items applied"),
            "{error}"
        );
        assert_eq!(head(), 0, "a call refused whole takes no verdict");
        assert!(made().is_empty());
    }

    #[pg_test]
    fn an_applied_item_is_one_the_notary_judged_and_the_member_signed() {
        beside();
        scope();
        calls();
        let items = json!([{ "cents": 100 }, { "cents": 200 }]);
        let error = call(&items, &items, false, 1).expect("an item never judged");
        assert!(
            error.starts_with("09000 ")
                && error.contains("item 1 is applied but not as the notary judged it"),
            "{error}"
        );
        let other = json!([{ "cents": 100 }, { "cents": 300 }]);
        let error = call(&items, &other, false, -1).expect("an item not signed");
        assert!(
            error.starts_with("09000 ") && error.contains("item 1"),
            "{error}"
        );
        let one = json!([{ "cents": 100 }]);
        let error = call(&items, &one, false, -1).expect("a request of another length");
        assert!(
            error.starts_with("09000 ") && error.contains("is not a list of its 2 items' requests"),
            "{error}"
        );
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn a_refused_item_s_state_standing_unrolled_back_refuses_its_call() {
        beside();
        scope();
        calls();
        let items = json!([{ "cents": 100 }, { "cents": 200 }, { "cents": 300 }]);
        let error = unrolled(&items, &items, false, -1, 1).expect("a refused item's state stands");
        assert!(
            error.starts_with("09000 ")
                && error.contains(
                    "changed 1 row(s) of t.made that no accepted item claims, written item 1"
                ),
            "{error}"
        );
        let error = unrolled(&items, &items, false, -1, 0).expect("the first item's state stands");
        assert!(
            error.contains("of t.made that no accepted item claims, written item 0"),
            "{error}"
        );
        assert_eq!(head(), 0, "a call refused whole takes no verdict");
        assert!(made().is_empty());
        let items = json!([{ "cents": 100 }, { "cents": 900 }, { "cents": 200 }]);
        assert_eq!(
            unrolled(&items, &items, false, -1, -1),
            None,
            "a refused item rolled back to its savepoint leaves its call to settle"
        );
        assert_eq!(made(), vec![100, 200]);
    }

    #[pg_test]
    fn an_item_is_judged_in_a_savepoint_of_its_own() {
        beside();
        scope();
        calls();
        Spi::run(
            r"
CREATE FUNCTION t.flat(op text, item jsonb, actor text, signed jsonb) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  INSERT INTO t.made (cents) VALUES ((item ->> 'cents')::bigint);
  PERFORM cella.judge(item);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;",
        )
        .expect("a flat call");
        let item = json!({ "cents": 100 });
        let error = Spi::get_one_with_args::<String>(
            "SELECT t.flat($1, $2, $3, $4)",
            &[
                OP.into(),
                JsonB(item.clone()).into(),
                JULIEN.into(),
                JsonB(signed(&device(1), JULIEN, &json!([item]), NONCE)).into(),
            ],
        )
        .expect("a judge")
        .expect("a refusal");
        assert!(
            error.starts_with("09000 ") && error.contains("judges an item at the call's own level"),
            "{error}"
        );
    }

    #[pg_test]
    fn items_never_share_a_savepoint() {
        beside();
        scope();
        calls();
        // Item 0 is judged in a savepoint of its own; item 1 is opened and
        // written in a second, listed refused and its savepoint kept, and
        // item 2 written and judged in that same savepoint, but as `how`
        // says. A block with a handler is a savepoint; this one's re-raises.
        Spi::run(
            r#"
CREATE FUNCTION t.shared(op text, items jsonb, actor text, signed jsonb, how text) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  BEGIN
    IF how = 'out of order' THEN
      PERFORM cella.item(1);
    END IF;
    PERFORM cella.item(0);
    INSERT INTO t.made (cents) VALUES ((items -> 0 ->> 'cents')::bigint);
    PERFORM cella.judge(items -> 0);
    IF how = 'after its judgment' THEN
      PERFORM cella.item(1);
    END IF;
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
  IF how = 'no item' THEN
    INSERT INTO t.made (cents) VALUES ((items -> 1 ->> 'cents')::bigint);
  END IF;
  BEGIN
    PERFORM cella.item(1);
    INSERT INTO t.made (cents) VALUES ((items -> 1 ->> 'cents')::bigint);
    IF how = 'opened' THEN
      PERFORM cella.item(2);
    END IF;
    INSERT INTO t.made (cents) VALUES ((items -> 2 ->> 'cents')::bigint);
    PERFORM cella.judge(items -> 2);
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
  PERFORM cella.submit(op, items, '[{"item": 1, "reason": "the handler refused it"}]', actor, signed, false);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;"#,
        )
        .expect("a call whose items share a savepoint");
        let items = json!([{ "cents": 100 }, { "cents": 200 }, { "cents": 300 }]);
        let signed = signed(&device(1), JULIEN, &items, NONCE);
        let shared = |how: &str| {
            Spi::get_one_with_args::<String>(
                "SELECT t.shared($1, $2, $3, $4, $5)",
                &[
                    OP.into(),
                    JsonB(items.clone()).into(),
                    JULIEN.into(),
                    JsonB(signed.clone()).into(),
                    how.into(),
                ],
            )
            .expect("a call")
            .unwrap_or_else(|| panic!("a call whose items share a savepoint ({how}) settled"))
        };
        for (how, says) in [
            (
                "judged",
                "item 2 is applied but not as the notary judged it",
            ),
            ("opened", "opens item 2 in the savepoint that opened item 1"),
            (
                "after its judgment",
                "opens item 1 in the savepoint that opened item 0",
            ),
            ("no item", "writes t.made with no item open"),
            (
                "out of order",
                "opens item 1 out of the call's order: the next item is 0",
            ),
        ] {
            let error = shared(how);
            assert!(
                error.starts_with("09000 ") && error.contains(says),
                "{how}: {error}"
            );
        }
        assert_eq!(head(), 0, "no call whose items share a savepoint settles");
        assert!(made().is_empty(), "nor commits a refused item's state");
    }

    #[pg_test]
    fn a_call_of_one_is_refused_in_a_write_that_opened_an_item() {
        beside();
        scope();
        calls();
        // An item opened and written in a savepoint of its own, judged or
        // its savepoint rolled back as `how` says, then the write settled
        // by the call of one's submit, with a payload of its own.
        Spi::run(
            r"
CREATE FUNCTION t.mixed(op text, item jsonb, payload jsonb, actor text, signed jsonb, how text) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  BEGIN
    PERFORM cella.item(0);
    INSERT INTO t.made (cents) VALUES ((item ->> 'cents')::bigint);
    IF how = 'judged' THEN
      PERFORM cella.judge(item);
    ELSE
      RAISE no_data_found;
    END IF;
  EXCEPTION WHEN no_data_found THEN NULL;
  END;
  PERFORM cella.submit(op, payload, actor, signed);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;",
        )
        .expect("a call of one beside an item");
        let item = json!({ "cents": 100 });
        let payload = json!({ "cents": 200 });
        let signed = signed(&device(1), JULIEN, &payload, NONCE);
        for how in ["judged", "rolled back"] {
            let error = Spi::get_one_with_args::<String>(
                "SELECT t.mixed($1, $2, $3, $4, $5, $6)",
                &[
                    OP.into(),
                    JsonB(item.clone()).into(),
                    JsonB(payload.clone()).into(),
                    JULIEN.into(),
                    JsonB(signed.clone()).into(),
                    how.into(),
                ],
            )
            .expect("a submit")
            .unwrap_or_else(|| panic!("a call of one beside an item ({how}) settled"));
            assert!(
                error.starts_with("09000 ")
                    && error.contains(
                        "is submitted as a call of one in a write that opened 1 item with cella.item"
                    ),
                "{how}: {error}"
            );
        }
        assert_eq!(head(), 0, "no entry signs a payload beside an item's state");
        assert!(made().is_empty(), "nor commits the item's state");
        settle(100);
        assert_eq!(head(), 1, "a call of one in a write with no item settles");
    }

    #[pg_test(
        error = "test:thing:make changed 1 row(s) of t.made after its verdict that no effect claims: a call's state is written in its items, before cella.submit, and an effect's before the cella.follow that judges it"
    )]
    fn a_state_write_after_a_call_s_verdict_refuses_it_at_commit() {
        beside();
        scope();
        calls();
        // Item 0 is judged in a savepoint of its own, kept open; the call
        // is submitted, and a row is written after its verdict, in that
        // savepoint, before the transaction commits.
        Spi::run(
            r"
CREATE FUNCTION t.after(op text, items jsonb, actor text, signed jsonb) RETURNS void LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin(op, actor, signed);
  BEGIN
    PERFORM cella.item(0);
    INSERT INTO t.made (cents) VALUES ((items -> 0 ->> 'cents')::bigint);
    PERFORM cella.judge(items -> 0);
    PERFORM cella.submit(op, items, '[]', actor, signed, false);
    INSERT INTO t.made (cents) VALUES (700);
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
END
$f$;",
        )
        .expect("a call that writes after its verdict");
        let items = json!([{ "cents": 100 }]);
        Spi::run_with_args(
            "SELECT t.after($1, $2, $3, $4)",
            &[
                OP.into(),
                JsonB(items.clone()).into(),
                JULIEN.into(),
                JsonB(signed(&device(1), JULIEN, &items, NONCE)).into(),
            ],
        )
        .expect("the call settles, its write after the verdict unseen until commit");
        assert_eq!(head(), 1);
        // What the transaction's commit runs first.
        crate::notary::settled();
    }

    #[pg_test]
    fn an_effect_of_a_call_claims_only_the_rows_of_its_own_savepoint() {
        beside();
        effects();
        calls();
        // A carry stands here without a pay.
        Spi::run("DELETE FROM cella.follows WHERE op = 'test:thing:pay'").expect("no pay");
        // Item 0 is judged in a savepoint of its own and the call
        // submitted; a row is written after its verdict and a carry
        // follows it, as `how` says: at the call's own level, in the
        // savepoint the verdict was appended in, two in one savepoint, or
        // each in a savepoint of its own opened after the verdict.
        Spi::run(
            r#"
CREATE FUNCTION t.effect(op text, items jsonb, actor text, signed jsonb, how text) RETURNS text LANGUAGE plpgsql AS $f$
DECLARE
  made bigint;
BEGIN
  PERFORM cella.begin(op, actor, signed);
  BEGIN
    PERFORM cella.item(0);
    INSERT INTO t.made (cents) VALUES ((items -> 0 ->> 'cents')::bigint);
    PERFORM cella.judge(items -> 0);
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
  IF how = 'in its verdict''s savepoint' THEN
    BEGIN
      SELECT verdict INTO made FROM cella.submit(op, items, '[]', actor, signed, false);
      INSERT INTO t.made (cents) VALUES (700);
      PERFORM cella.follow('test:thing:carry', '{"cents": 700}', made);
    EXCEPTION WHEN no_data_found THEN RAISE;
    END;
    RETURN NULL;
  END IF;
  SELECT verdict INTO made FROM cella.submit(op, items, '[]', actor, signed, false);
  IF how = 'at the call''s level' THEN
    INSERT INTO t.made (cents) VALUES (700);
    PERFORM cella.follow('test:thing:carry', '{"cents": 700}', made);
    RETURN NULL;
  END IF;
  BEGIN
    INSERT INTO t.made (cents) VALUES (700);
    PERFORM cella.follow('test:thing:carry', '{"cents": 700}', made);
    IF how = 'two in one savepoint' THEN
      INSERT INTO t.made (cents) VALUES (800);
      PERFORM cella.follow('test:thing:carry', '{"cents": 800}', made);
    END IF;
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
  BEGIN
    INSERT INTO t.made (cents) VALUES (800);
    PERFORM cella.follow('test:thing:carry', '{"cents": 800}', made);
  EXCEPTION WHEN no_data_found THEN RAISE;
  END;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;"#,
        )
        .expect("a call with effects");
        let items = json!([{ "cents": 100 }]);
        let signed = signed(&device(1), JULIEN, &items, NONCE);
        let effect = |how: &str| {
            Spi::get_one_with_args::<String>(
                "SELECT t.effect($1, $2, $3, $4, $5)",
                &[
                    OP.into(),
                    JsonB(items.clone()).into(),
                    JULIEN.into(),
                    JsonB(signed.clone()).into(),
                    how.into(),
                ],
            )
            .expect("a call")
        };
        for (how, says) in [
            (
                "at the call's level",
                "test:thing:carry follows entry 1 outside a savepoint of its own",
            ),
            (
                "in its verdict's savepoint",
                "test:thing:carry follows entry 1 outside a savepoint of its own",
            ),
            (
                "two in one savepoint",
                "test:thing:carry follows entry 1 in the savepoint of an earlier effect",
            ),
        ] {
            let error = effect(how).unwrap_or_else(|| panic!("an effect {how} settled"));
            assert!(
                error.starts_with("09000 ") && error.contains(says),
                "{how}: {error}"
            );
        }
        assert_eq!(
            head(),
            0,
            "no effect claims a row outside its own savepoint"
        );
        assert!(made().is_empty(), "nor commits one");
        assert_eq!(
            effect("each in its own"),
            None,
            "effects in their own savepoints settle"
        );
        assert_eq!(head(), 3);
        assert_eq!(made(), vec![100, 700, 800]);
        // What the transaction's commit runs first: every row is claimed.
        crate::notary::settled();
    }

    /// Each earlier version the notary ships, which `cella test notary`
    /// stages beside the current one, and the function its guards read the
    /// action through: `cella.op()` before 0.6.0.
    const EARLIER: [(&str, &str); 21] = [
        ("0.1.0-alpha", "op"),
        ("0.2.0", "op"),
        ("0.3.0", "op"),
        ("0.4.0", "op"),
        ("0.5.0", "op"),
        ("0.6.0", "action"),
        ("0.7.0", "action"),
        ("0.8.0", "action"),
        ("0.9.0", "action"),
        ("0.10.0", "action"),
        ("0.11.0", "action"),
        ("0.12.0", "action"),
        ("0.13.0", "action"),
        ("0.14.0", "action"),
        ("0.15.0", "action"),
        ("0.16.0", "action"),
        ("0.17.0", "action"),
        ("0.18.0", "action"),
        ("0.19.0", "action"),
        ("0.20.0", "action"),
        ("0.21.0", "action"),
    ];

    fn version() -> Option<String> {
        Spi::get_one::<String>("SELECT extversion FROM pg_extension WHERE extname = 'cella'")
            .expect("the version")
    }

    /// It drops the extension every other test reads, so it runs alone; it installs
    /// each earlier version with a guard whose SQL body calls `cella.op()`,
    /// or `cella.action()` from 0.6.0, and updates it to the current one,
    /// where the guard reads the action; and a function whose SQL body calls
    /// `cella.cents`, or `cella.minor` from 0.14.0, which that upgrade renames in place,
    /// still runs.
    #[pg_test]
    fn each_earlier_version_upgrades_in_place_and_keeps_the_guards_that_call_it() {
        alone();
        let current = version();
        for (earlier, reads) in EARLIER {
            // The minor units of an amount, `cella.cents` before 0.14.0.
            let minor = if matches!(
                earlier,
                "0.14.0"
                    | "0.15.0"
                    | "0.16.0"
                    | "0.17.0"
                    | "0.18.0"
                    | "0.19.0"
                    | "0.20.0"
                    | "0.21.0"
                    | "0.15.0"
                    | "0.16.0"
                    | "0.17.0"
                    | "0.18.0"
                    | "0.19.0"
                    | "0.20.0"
            ) {
                "minor"
            } else {
                "cents"
            };
            Spi::run(&format!(
                r"
SELECT set_config('cella.scope', '{SCOPE}', true);
DROP SCHEMA IF EXISTS t, old CASCADE;
DROP EXTENSION cella CASCADE;
CREATE EXTENSION cella VERSION '{earlier}';
CREATE SCHEMA old;
CREATE FUNCTION old.judging(payload jsonb) RETURNS text LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT 'judging ' || cella.{reads}();
END;
CREATE FUNCTION old.counting(a cella.amount) RETURNS bigint LANGUAGE sql STABLE
BEGIN ATOMIC
  SELECT cella.{minor}(a);
END;
ALTER EXTENSION cella UPDATE;"
            ))
            .expect("the upgrade");
            assert_eq!(
                version(),
                current,
                "{earlier} upgrades to the current version"
            );
            let effects = Spi::get_one::<bool>(
                "SELECT to_regclass('cella.follows') IS NOT NULL AND to_regprocedure('cella.follow(text, jsonb, bigint)') IS NOT NULL
                    AND EXISTS (SELECT FROM pg_constraint WHERE conname = 'log_basis' AND conrelid = 'cella.log'::regclass)",
            );
            assert_eq!(
                effects.expect("the effects"),
                Some(true),
                "{earlier} upgrades to a log that takes effects"
            );
            let multisets = Spi::get_one::<bool>(
                "SELECT cella.lthash_sum(h) = cella.lthash_add(cella.lthash('a'), cella.lthash('b'))
                 FROM (VALUES (cella.lthash('b')), (cella.lthash('a'))) v(h)",
            );
            assert_eq!(
                multisets.expect("the multiset hash"),
                Some(true),
                "{earlier} upgrades to the multiset hash"
            );
            let about = Spi::get_one::<bool>(
                "SELECT cella.about('circle:role:seat', '{\"role\": \"r-1\", \"circle\": \"web\", \"n\": 2}') = ARRAY['r-1', 'web']
                    AND to_regclass('cella.log_about') IS NOT NULL",
            );
            assert_eq!(
                about.expect("the records' index"),
                Some(true),
                "{earlier} upgrades to a log indexed by the records its entries are about"
            );
            let money = Spi::get_one::<bool>(
                "SELECT cella.minor(1250::bigint::cella.amount) = 1250 AND cella.parse('12.5', 'EUR') = 1250
                    AND cella.exponent('ISK') = 0 AND to_regprocedure('cella.cents(cella.amount)') IS NULL
                    AND old.counting(1250::bigint::cella.amount) = 1250",
            );
            assert_eq!(
                money.expect("the currencies"),
                Some(true),
                "{earlier} upgrades to amounts in minor units and a table of currencies"
            );
            let calls = Spi::get_one::<bool>(
                r#"SELECT to_regprocedure('cella.item(integer)') IS NOT NULL
                    AND to_regprocedure('cella.judge(jsonb)') IS NOT NULL
                    AND to_regprocedure('cella.submit(text, jsonb, jsonb, text, jsonb, boolean)') IS NOT NULL
                    AND cella.about('circle:role:seat', '{"$call": [{"role": "r-1"}, {"role": "r-2"}]}') = ARRAY['r-1', 'r-2']"#,
            );
            assert_eq!(
                calls.expect("the calls"),
                Some(true),
                "{earlier} upgrades to a call of several items logged as one entry"
            );
            let versions = Spi::get_one::<bool>(
                "SELECT to_regclass('cella.event_version') IS NOT NULL
                    AND to_regprocedure('cella.lets_version(text, text, integer)') IS NOT NULL",
            );
            assert_eq!(
                versions.expect("the versions"),
                Some(true),
                "{earlier} upgrades to a log that keeps each entry's versions"
            );
            let span = Spi::get_one::<bool>("SELECT to_regclass('cella.span') IS NOT NULL");
            assert_eq!(
                span.expect("the span"),
                Some(true),
                "{earlier} upgrades to a notary that asks a span at commit"
            );
            let algorithms = Spi::get_one::<bool>(
                "SELECT EXISTS (SELECT FROM pg_attribute WHERE attrelid = 'cella.signer'::regclass AND attname = 'algorithm')
                    AND EXISTS (SELECT FROM pg_attribute WHERE attrelid = 'cella.receipt'::regclass AND attname = 'alg')",
            );
            assert_eq!(
                algorithms.expect("the algorithms"),
                Some(true),
                "{earlier} upgrades to a notary where every key names its algorithm"
            );
            let begun = Spi::get_one::<bool>(
                "SELECT to_regprocedure('cella.begin(text, text, jsonb)') IS NOT NULL
                    AND to_regprocedure('cella.begin(text, text, bytea)') IS NULL
                    AND to_regprocedure('cella.rehearse(text, text, bytea)') IS NOT NULL
                    AND to_regclass('cella.enrols') IS NOT NULL
                    AND to_regprocedure('cella.lets_enrol(text)') IS NOT NULL
                    AND NOT cella.writing()",
            );
            assert_eq!(
                begun.expect("the begin"),
                Some(true),
                "{earlier} upgrades to a begin that checks its signature and a writing the notary keeps"
            );
            let heads = Spi::get_one::<bool>(
                "SELECT to_regclass('cella.signed_head') IS NOT NULL AND to_regclass('cella.signer_key') IS NOT NULL",
            );
            assert_eq!(
                heads.expect("the heads"),
                Some(true),
                "{earlier} upgrades to a log whose heads are signed"
            );
            let imports = Spi::get_one::<bool>(
                "SELECT to_regprocedure('cella.begin_import(bytea, text, text[])') IS NOT NULL
                    AND to_regprocedure('cella.submit_import(jsonb)') IS NOT NULL",
            );
            assert_eq!(
                imports.expect("the import's batch"),
                Some(true),
                "{earlier} upgrades to a notary that appends an import's batch"
            );
            let scope_acts = Spi::get_one::<bool>(
                "SELECT to_regprocedure('cella.begin_as_scope(text, jsonb)') IS NOT NULL
                    AND to_regprocedure('cella.by_scope()') IS NOT NULL
                    AND to_regprocedure('cella.lets_scope_act(text)') IS NOT NULL
                    AND to_regclass('cella.scope_acts') IS NOT NULL
                    AND NOT cella.by_scope()",
            );
            assert_eq!(
                scope_acts.expect("the scope's own write"),
                Some(true),
                "{earlier} upgrades to a notary that lets the scope sign the ops a slice lists"
            );
            scope();
            Spi::run(
                "GRANT USAGE ON SCHEMA old TO cella_guards;
                 INSERT INTO cella.guard (op, fn, owner) VALUES ('test:thing:make', 'old.judging(jsonb)', 'old');",
            )
            .expect("the guard");
            let request = json!({ "cents": 100 });
            refused(
                &request,
                JULIEN,
                &signed(&device(1), JULIEN, &request, NONCE),
                "judging test:thing:make",
            );
        }
    }

    #[pg_test]
    fn the_chain_breaks_where_it_is_tampered_with() {
        beside();
        scope();
        settle(100);
        assert!(verifies());
        let breaks = |tamper: &str| {
            Spi::get_one_with_args::<bool>("SELECT t.breaks($1)", &[tamper.into()])
                .expect("a tamper")
                == Some(true)
        };
        for tamper in [
            "UPDATE cella.log SET op = 'test:thing:drop'",
            "UPDATE cella.log SET date = '2026-10-26'",
            "UPDATE cella.log SET form = '{\"cents\": 101}'",
            "UPDATE cella.log SET sig = (SELECT sig FROM cella.receipt)",
            "UPDATE cella.receipt SET actor = 'mallory@test.example'",
            "UPDATE cella.receipt SET at = '2026-01-01T00:00:00.000000Z'",
            "UPDATE cella.head SET n = 2",
            "UPDATE cella.signer SET public = decode(repeat('11', 32), 'hex')",
        ] {
            assert!(breaks(tamper), "the log verified after: {tamper}");
        }
        assert!(verifies(), "each tamper rolled back");
    }

    /// The versions entry `n` keeps, `$v` of its logged payload.
    fn versions(n: i64) -> Option<Value> {
        Spi::get_one_with_args::<JsonB>(
            "SELECT form -> '$v' FROM cella.log WHERE n = $1",
            &[n.into()],
        )
        .expect("the entry")
        .map(|v| v.0)
    }

    /// An entry of an op no slice registered a version of keeps none.
    #[pg_test]
    fn an_entry_of_an_op_none_registered_keeps_no_versions() {
        beside();
        scope();
        settle(100);
        assert_eq!(
            versions(1),
            None,
            "an op no slice registered is stamped with none"
        );
        assert!(verifies());
    }

    /// An entry of an op whose domain events a slice registered keeps their
    /// versions as `$v`, under its payload's digest; a payload of its own
    /// `$v` is refused, as a key the vault reserves.
    #[pg_test]
    fn an_entry_keeps_the_versions_of_the_events_its_op_makes() {
        beside();
        scope();
        Spi::run(
            "SELECT cella.lets_version('test:thing:make', 'made', 1);
             SELECT cella.lets_version('test:thing:make', 'made', 2);
             SELECT cella.lets_version('test:thing:make', 'counted', 1);
             SELECT cella.lets_version('test:thing:drop', 'dropped', 1);",
        )
        .expect("the versions");
        let mine = json!({ "cents": 200, "$v": { "made": 9 } });
        let error =
            attempt(&mine, JULIEN, &signed(&device(1), JULIEN, &mine, NONCE)).expect("a refusal");
        assert!(
            error.contains("$v"),
            "a payload's own versions refused: {error}"
        );
        let request = json!({ "cents": 200 });
        assert_eq!(
            attempt(
                &request,
                JULIEN,
                &signed(
                    &device(1),
                    JULIEN,
                    &request,
                    "fedcba9876543210fedcba9876543210"
                )
            ),
            None
        );
        assert_eq!(
            versions(1),
            Some(json!({ "counted": 1, "made": 2 })),
            "the op's registered versions, the last registration of each"
        );
        assert!(verifies(), "the stamp is under the payload's digest");
        let owner = Spi::get_one::<String>(
            "SELECT string_agg(DISTINCT owner, ',') FROM cella.event_version WHERE op = 'test:thing:make'",
        );
        assert_eq!(owner.expect("the owner").as_deref(), Some("test"));
        let breaks = Spi::get_one_with_args::<bool>(
            "SELECT t.breaks($1)",
            &["UPDATE cella.log SET form = jsonb_set(form, '{$v,made}', '1') WHERE n = 1".into()],
        )
        .expect("a tamper");
        assert_eq!(breaks, Some(true), "a version rewritten breaks the chain");
        let refused = Spi::get_one::<bool>(
            "SELECT has_function_privilege('public', 'cella.lets_version(text, text, integer)', 'EXECUTE')",
        );
        assert_eq!(
            refused.expect("a privilege"),
            Some(false),
            "only a migration registers a version"
        );
    }

    /// The effect a decision carries in the heads' test, as many as it takes.
    const MARK: &str = "test:thing:mark";

    /// The signed heads: `(n, alg)` of each, in order.
    fn heads() -> Vec<(i64, String)> {
        Spi::connect(|c| {
            c.select(
                "SELECT n, alg FROM cella.signed_head ORDER BY n, alg",
                None,
                &[],
            )
            .expect("the heads")
            .map(|row| {
                (
                    row.get::<i64>(1).expect("n").expect("a number"),
                    row.get::<String>(2).expect("alg").expect("a name"),
                )
            })
            .collect()
        })
    }

    /// A log of 2,500 entries, a decision and the 2,499 effects it carries,
    /// since a test is one transaction and a transaction one write, holds a
    /// head at 1,000 and at 2,000, each signed in Ed25519 and ML-DSA-65 by
    /// the key in office, each signature checking on its own over the
    /// chain's hash there; an altered head breaks the log, one in an
    /// algorithm the notary knows no name for is left unchecked, and
    /// dropping every head leaves each entry's hash as it was and the log
    /// verifying.
    #[pg_test]
    fn the_scope_signs_its_chain_s_head_every_thousand_entries() {
        beside();
        scope();
        Spi::run(&format!("SELECT cella.lets_follow('{OP}', '{MARK}', 't')")).expect("the effect");
        let request = json!({ "cents": 1 });
        assert_eq!(
            attempt(
                &request,
                JULIEN,
                &signed(&device(1), JULIEN, &request, NONCE)
            ),
            None
        );
        for cents in 2..=2500_i64 {
            Spi::run_with_args(
                "SELECT cella.follow($1, $2, 1)",
                &[MARK.into(), JsonB(json!({ "cents": cents })).into()],
            )
            .expect("an effect");
        }
        assert_eq!(head(), 2500);
        let named = |n: i64| [(n, "ed25519".to_owned()), (n, "ml-dsa-65".to_owned())];
        assert_eq!(heads(), [named(1000), named(2000)].concat());
        assert!(verifies());

        let key = Key::read(&NOTARY_KEY).expect("the notary's key");
        for n in [1000_i64, 2000] {
            let hash: [u8; 32] = Spi::get_one_with_args::<Vec<u8>>(
                "SELECT hash FROM cella.log WHERE n = $1",
                &[n.into()],
            )
            .expect("the entry")
            .and_then(|h| h.try_into().ok())
            .expect("its hash");
            let digest = head::digest(SCOPE, n, &hash);
            for alg in [Alg::Ed25519, Alg::MlDsa65] {
                let sig = Spi::get_one_with_args::<Vec<u8>>(
                    "SELECT sig FROM cella.signed_head WHERE n = $1 AND alg = $2",
                    &[n.into(), alg.name().into()],
                )
                .expect("the head")
                .expect("its signature");
                assert_eq!(
                    head::verify(alg, Some(&key.public_in(alg)), &digest, &sig),
                    Ok(()),
                    "the head at {n} in {}",
                    alg.name()
                );
            }
        }
        let kept = Spi::get_one::<Vec<u8>>(
            "SELECT public FROM cella.signer_key WHERE signer = 1 AND alg = 'ml-dsa-65'",
        )
        .expect("the signer's key");
        assert_eq!(
            kept,
            Some(key.public_in(Alg::MlDsa65)),
            "kept once, as its key file holds it"
        );

        let breaks = |tamper: &str| {
            Spi::get_one_with_args::<bool>("SELECT t.breaks($1)", &[tamper.into()])
                .expect("a tamper")
                == Some(true)
        };
        for tamper in [
            "UPDATE cella.signed_head SET sig = set_byte(sig, 100, get_byte(sig, 100) # 1) WHERE n = 2000 AND alg = 'ml-dsa-65'",
            "UPDATE cella.signed_head SET sig = set_byte(sig, 10, get_byte(sig, 10) # 1) WHERE n = 1000 AND alg = 'ed25519'",
            "UPDATE cella.signer_key SET public = set_byte(public, 0, get_byte(public, 0) # 1)",
            "DELETE FROM cella.signer_key",
            "UPDATE cella.log SET form = '{\"cents\": 0}' WHERE n = 1500",
        ] {
            assert!(breaks(tamper), "the log verified after: {tamper}");
        }
        assert!(
            !breaks(
                "UPDATE cella.signed_head SET alg = 'slh-dsa-shake-128s' WHERE n = 1000 AND alg = 'ml-dsa-65'"
            ),
            "a signature in an algorithm the notary knows no name for is left to a checker that does"
        );

        let hashes = || {
            Spi::get_one::<Vec<u8>>(
                "SELECT cella.digest(string_agg(hash, '' ORDER BY n)) FROM cella.log",
            )
            .expect("the hashes")
        };
        let before = hashes();
        Spi::run("DELETE FROM cella.signed_head").expect("the heads dropped");
        assert_eq!(hashes(), before, "the heads change no entry's hash");
        assert!(verifies(), "a log verifies without its heads");
    }

    #[pg_test]
    fn the_log_verifies_after_a_checkpoint_from_its_hash() {
        beside();
        scope();
        settle(100);
        entry_after(first_hash());
        let after = |n: i64| {
            Spi::get_one_with_args::<bool>("SELECT cella.verify_log($1)", &[n.into()])
                .expect("verify_log(after)")
                .expect("a verdict")
        };
        assert!(
            after(0) && after(1) && after(2),
            "each write's end verifies"
        );
        // What precedes the checkpoint is trusted; what follows it is
        // checked as the whole log is.
        Spi::run("UPDATE cella.log SET form = '{\"cents\": 101}' WHERE n = 1").expect("a tamper");
        assert!(!verifies() && !after(0));
        assert!(after(1), "entry 1 is the checkpoint's");
        Spi::run("UPDATE cella.log SET form = '{\"cents\": 201}' WHERE n = 2").expect("a tamper");
        assert!(!after(1));
        assert!(!after(3), "the log holds no entry 3");
    }

    #[pg_test]
    fn a_receipt_no_verdict_names_is_refused_before_a_checkpoint_and_after_it() {
        beside();
        scope();
        // A receipt is numbered before its write locks the head, so entry
        // 2 may name a lower number than entry 1 does. The sequence is not
        // transactional: it stays past every number a test fixes.
        Spi::run(
            "SELECT setval('cella.receipt_seq', greatest(2000000, (SELECT last_value FROM cella.receipt_seq)))",
        )
        .expect("the receipts' numbers");
        let first = settle(100);
        entry_after(first_hash());
        let after = |n: i64| {
            Spi::get_one_with_args::<bool>("SELECT cella.verify_log($1)", &[n.into()])
                .expect("verify_log(after)")
                .expect("a verdict")
        };
        assert!(first > 1_000_000, "entry 1's receipt is above entry 2's");
        assert!(
            verifies() && after(1) && after(2),
            "a receipt numbered out of the log's order verifies"
        );
        let kept = Spi::get_one::<i64>(&format!(
            "SELECT entry FROM cella.receipt WHERE n = {first}"
        ))
        .expect("its entry");
        assert_eq!(kept, Some(1), "a receipt keeps the entry that names it");
        // A receipt naming no verdict, as entry 2's would with its nonce.
        let orphan = |n: i64| {
            Spi::run_with_args(
                "INSERT INTO cella.receipt (n, op, actor, device, nonce, request, signature, payload, at, hash, sig, key, salt, alg)
                 SELECT $1, op, actor, device, nonce || $1::text, request, signature, payload, at, hash, sig, key, salt, alg
                 FROM cella.receipt WHERE n = 1000000",
                &[n.into()],
            )
            .expect("an orphan receipt");
        };
        let gone =
            || Spi::run("DELETE FROM cella.receipt WHERE entry IS NULL").expect("the orphan gone");
        orphan(999_999);
        assert!(
            !verifies() && !after(1) && !after(2),
            "below the checkpoint's receipts, every verification refuses it"
        );
        gone();
        orphan(first + 1_000_000_000);
        assert!(
            !verifies() && !after(1) && !after(2),
            "above them, every verification refuses it"
        );
        gone();
        assert!(
            verifies() && after(1) && after(2),
            "the orphans gone, it verifies"
        );
        // A receipt keeping an entry the log has not, as one a log cut
        // short leaves, and a receipt keeping another entry than the one
        // naming it.
        Spi::run_with_args(
            "INSERT INTO cella.receipt (n, op, actor, device, nonce, request, signature, payload, at, hash, sig, key, salt, entry, alg)
             SELECT $1, op, actor, device, nonce || 'cut', request, signature, payload, at, hash, sig, key, salt, 3, alg
             FROM cella.receipt WHERE n = 1000000",
            &[(first + 1).into()],
        )
        .expect("a receipt past the head");
        assert!(
            !verifies() && !after(2),
            "a receipt past the head names no verdict"
        );
        Spi::run("DELETE FROM cella.receipt WHERE entry = 3").expect("it gone");
        Spi::run("UPDATE cella.receipt SET entry = 5 WHERE entry = 2").expect("a tamper");
        assert!(
            !after(1) && !after(2),
            "a receipt keeping another entry than the one naming it breaks the log"
        );
    }

    const CARRY: &str = "test:thing:carry";
    const PAY: &str = "test:thing:pay";

    /// The test scope with effects: a carry follows a make or a carry, and
    /// a pay follows a carry, which stands only with it; `t.pays` refuses
    /// a pay over 100 cents, naming the entry it follows and what would
    /// let it settle; `t.follows` appends an effect in a savepoint,
    /// answering the error it raised, if any.
    fn effects() {
        scope();
        Spi::run(&format!(
            r"
SELECT cella.lets_follow('{OP}', '{CARRY}', 't'), cella.lets_follow('{CARRY}', '{CARRY}', 't'),
       cella.lets_follow('{CARRY}', '{PAY}', 't', true);
CREATE FUNCTION t.pays(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE WHEN (payload->>'cents')::int > 100
    THEN cella.action() || ' of ' || (payload->>'cents') || ' cents after entry ' || cella.cause() || ' is over the 100 it may: pay 100 or less' END
$f$;
INSERT INTO cella.guard (op, fn, owner) VALUES ('{PAY}', 't.pays(jsonb)', 't');
CREATE FUNCTION t.follows(op text, payload jsonb, cause bigint) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.follow(op, payload, cause);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;"
        ))
        .expect("the effects");
    }

    /// Appends an effect of `cents`; `None` when it settles, else the error.
    fn follows(op: &str, cents: i64, cause: i64) -> Option<String> {
        Spi::get_one_with_args::<String>(
            "SELECT t.follows($1, $2, $3)",
            &[
                op.into(),
                JsonB(json!({ "cents": cents })).into(),
                cause.into(),
            ],
        )
        .expect("a follow")
    }

    fn forgoes(op: &str, cause: i64, why: &str) -> i64 {
        Spi::get_one_with_args::<i64>(
            "SELECT verdict FROM cella.forgo($1, $2, $3)",
            &[op.into(), cause.into(), why.into()],
        )
        .expect("a forgo")
        .expect("its entry")
    }

    /// Every entry: its number, op, the entry it follows and whether it settled.
    fn entries() -> Vec<(i64, String, Option<i64>, bool)> {
        Spi::connect(|c| {
            c.select(
                "SELECT n, op, cause, settled FROM cella.log ORDER BY n",
                None,
                &[],
            )
            .expect("the log")
            .map(|r| {
                (
                    r.get::<i64>(1).expect("n").expect("n"),
                    r.get::<String>(2).expect("op").expect("op"),
                    r.get::<i64>(3).expect("cause"),
                    r.get::<bool>(4).expect("settled").expect("settled"),
                )
            })
            .collect()
        })
    }

    fn refusal(error: Option<String>, why: &str) {
        let error = error.expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(error.contains(why), "refused for another reason: {error}");
    }

    #[pg_test]
    fn an_effect_follows_only_an_entry_its_own_write_appended() {
        beside();
        effects();
        refusal(follows(CARRY, 100, 1), "test:thing:carry follows no write");
        settle(100);
        entry_after(first_hash());
        refusal(
            follows(CARRY, 100, 2),
            "test:thing:carry cites entry 2, which this write did not append",
        );
        refusal(
            follows(CARRY, 100, 99),
            "test:thing:carry cites entry 99, which this write did not append",
        );
        refusal(
            follows(PAY, 100, 1),
            "test:thing:pay may not follow test:thing:make: cella.follows registers no such effect",
        );
        assert_eq!(head(), 2, "a refused effect takes no number");
    }

    #[pg_test]
    fn an_effect_settles_with_its_decision_and_names_it() {
        beside();
        effects();
        settle(100);
        assert_eq!(follows(CARRY, 100, 1), None);
        assert_eq!(follows(PAY, 100, 2), None);
        assert_eq!(
            entries(),
            [
                (1, OP.into(), None, true),
                (2, CARRY.into(), Some(1), true),
                (3, PAY.into(), Some(2), true)
            ]
        );
        let effect =
            Spi::get_two::<String, i64>("SELECT actor, receipt FROM cella.log WHERE n = 2")
                .expect("entry 2");
        assert_eq!(
            effect,
            (Some(JULIEN.into()), None),
            "an effect is its decision's actor's, with no receipt"
        );
        let receipts =
            Spi::get_one::<i64>("SELECT count(*) FROM cella.receipt").expect("the receipts");
        assert_eq!(receipts, Some(1), "one signature, one decision");
        assert!(verifies());
    }

    #[pg_test]
    fn a_write_goes_five_effects_deep() {
        beside();
        effects();
        settle(100);
        for cause in 1..=5 {
            assert_eq!(follows(CARRY, 100, cause), None, "effect {cause} deep");
        }
        refusal(
            follows(CARRY, 100, 6),
            "test:thing:carry would be 6 effects from its decision: a write goes 5 deep at most",
        );
        assert_eq!(head(), 6);
    }

    #[pg_test]
    fn a_refused_effect_is_forgone_and_the_rest_stand() {
        beside();
        effects();
        settle(100);
        assert_eq!(follows(CARRY, 100, 1), None);
        assert_eq!(follows(CARRY, 100, 1), None);
        assert_eq!(follows(PAY, 100, 3), None);
        // The pay after entry 2 is refused, rolled back to its savepoint:
        // its carry, which stands only with it, is forgone with it.
        let why =
            "test:thing:pay of 150 cents after entry 2 is over the 100 it may: pay 100 or less";
        refusal(follows(PAY, 150, 2), why);
        assert_eq!(head(), 4);
        // As a handler does: the carry and its pay in the carry's
        // savepoint; the pay refused, the savepoint rolled back, and both
        // forgone, the carry first.
        Spi::run(&format!(
            r#"
DO $$
DECLARE carry bigint;
BEGIN
  BEGIN
    SELECT verdict INTO carry FROM cella.follow('{CARRY}', '{{"cents": 100}}', 1);
    PERFORM cella.follow('{PAY}', '{{"cents": 150}}', carry);
  EXCEPTION WHEN SQLSTATE '09000' THEN
    SELECT verdict INTO carry FROM cella.forgo('{CARRY}', 1, '{CARRY} forgone with what it requires: ' || SQLERRM);
    PERFORM cella.forgo('{PAY}', carry, SQLERRM);
  END;
END $$"#
        ))
        .expect("the carry forgone with its pay");
        refusal(
            follows(PAY, 100, 5),
            "test:thing:pay cites entry 5, test:thing:carry, which was forgone",
        );
        assert_eq!(
            entries(),
            [
                (1, OP.into(), None, true),
                (2, CARRY.into(), Some(1), true),
                (3, CARRY.into(), Some(1), true),
                (4, PAY.into(), Some(3), true),
                (5, CARRY.into(), Some(1), false),
                (6, PAY.into(), Some(5), false),
            ]
        );
        let reason = Spi::get_one::<String>("SELECT form->>'reason' FROM cella.log WHERE n = 6")
            .expect("its reason");
        assert_eq!(
            reason.as_deref(),
            Some(
                "test:thing:pay of 150 cents after entry 5 is over the 100 it may: pay 100 or less"
            )
        );
        let blank = Spi::get_one_with_args::<String>(
            "SELECT t.tries($1)",
            &[format!("SELECT cella.forgo('{PAY}', 3, ' ')").into()],
        );
        refusal(blank.expect("a try"), "is forgone with no reason");
        // Entry 2 lacks the pay it requires, so this write would not
        // commit (`cella test e2e notarised` commits one); the log walks
        // it the same way.
        assert!(!verifies());
        forgoes(PAY, 2, why);
        assert!(
            !verifies(),
            "a forgone pay does not stand for the one its carry requires"
        );
    }

    #[pg_test]
    fn an_effect_s_cause_is_part_of_its_hash() {
        beside();
        effects();
        settle(100);
        assert_eq!(follows(CARRY, 100, 1), None);
        assert_eq!(follows(PAY, 100, 2), None);
        assert!(verifies());
        let breaks = |tamper: &str| {
            Spi::get_one_with_args::<bool>("SELECT t.breaks($1)", &[tamper.into()])
                .expect("a tamper")
                == Some(true)
        };
        for tamper in [
            "UPDATE cella.log SET cause_hash = (SELECT hash FROM cella.log WHERE n = 1) WHERE n = 3",
            "UPDATE cella.log SET cause = 1, cause_hash = (SELECT hash FROM cella.log WHERE n = 1) WHERE n = 3",
            "UPDATE cella.log SET settled = false WHERE n = 3",
            "DELETE FROM cella.follows WHERE op = 'test:thing:pay'",
            "UPDATE cella.follows SET required = true WHERE op = 'test:thing:carry'",
        ] {
            assert!(breaks(tamper), "the log verified after: {tamper}");
        }
        assert!(verifies(), "each tamper rolled back");
    }

    /// Entry 3, the pay a carry of entry 1 requires, rewritten to act for
    /// `actor`, hashed and signed again under the notary's key in office,
    /// as only a holder of that key could.
    fn pay_resigned_for(actor: &str) {
        let notary = Key::read(&NOTARY_KEY).expect("the seed");
        let one = |column: &str| {
            Spi::get_one::<Vec<u8>>(&format!("SELECT {column} FROM cella.log WHERE n = 3"))
                .expect("entry 3")
                .expect("its bytes")
        };
        let guards = Spi::get_one::<JsonB>("SELECT guards FROM cella.log WHERE n = 3")
            .expect("its guards")
            .expect("a list");
        let prev: [u8; 32] = one("prev").try_into().expect("32 bytes");
        let entry = Entry {
            n: 3,
            op: PAY.into(),
            actor: actor.into(),
            date: "2026-10-25".into(),
            payload: one("payload").try_into().expect("32 bytes"),
            basis: Basis::Cause {
                n: 2,
                hash: one("cause_hash").try_into().expect("32 bytes"),
                settled: true,
            },
            guards: crate::notary::listed_guards(&guards.0).expect("its guards listed"),
        };
        let hash = log::hash(&prev, &entry).expect("a hash");
        Spi::run_with_args(
            "UPDATE cella.log SET actor = $1, hash = $2, sig = $3 WHERE n = 3",
            &[
                actor.into(),
                hash.to_vec().into(),
                notary.sign(&hash).to_vec().into(),
            ],
        )
        .expect("entry 3 signed again");
        Spi::run_with_args("UPDATE cella.head SET hash = $1", &[hash.to_vec().into()])
            .expect("the head");
    }

    #[pg_test]
    fn an_effect_acts_only_for_its_decision_s_actor() {
        beside();
        effects();
        settle(100);
        assert_eq!(follows(CARRY, 100, 1), None);
        assert_eq!(follows(PAY, 100, 2), None);
        let actor =
            Spi::get_one::<String>("SELECT actor FROM cella.log WHERE n = 3").expect("entry 3");
        assert_eq!(
            actor.as_deref(),
            Some(JULIEN),
            "follow acts for the decision's actor"
        );
        pay_resigned_for(JULIEN);
        assert!(verifies(), "an effect signed again as it was verifies");
        pay_resigned_for(CAMILLE);
        assert!(
            !verifies(),
            "an effect acting for another than its decision's actor breaks the log"
        );
    }

    /// Entry 2 made by hand as `submit` makes one, under the notary's key
    /// in office, chained to entry 1 by `prev`.
    fn entry_after(prev: [u8; 32]) {
        let notary = Key::read(&NOTARY_KEY).expect("the seed");
        let request = json!({ "cents": 200 });
        let nonce = "fedcba9876543210fedcba9876543210";
        let s = signed(&device(1), JULIEN, &request, nonce);
        let sig: [u8; 64] = cella_guards::hex::unhex(s["sig"].as_str().expect("a sig"))
            .expect("hex")
            .try_into()
            .expect("64 bytes");
        let form = json!({ "cents": 200 });
        let payload = log::payload_digest(&form).expect("a digest");
        let receipt = Receipt {
            n: 1_000_000,
            op: OP.into(),
            actor: JULIEN.into(),
            device: device(1).verifying_key().to_bytes().to_vec(),
            alg: Alg::Ed25519,
            nonce: nonce.into(),
            request: sign::request_digest(&request, SALT).expect("a digest"),
            signature: sig.to_vec(),
            payload,
            time: "2026-10-25T12:00:00.000000Z".into(),
        };
        let receipt_hash = receipt.hash();
        let entry = Entry {
            n: 2,
            op: OP.into(),
            actor: JULIEN.into(),
            date: "2026-10-25".into(),
            payload,
            basis: Basis::Receipt {
                n: receipt.n,
                hash: receipt_hash,
            },
            guards: vec![],
        };
        let hash = log::hash(&prev, &entry).expect("a hash");
        Spi::run_with_args(
            "INSERT INTO cella.receipt (n, op, actor, device, nonce, request, signature, payload, at, hash, sig, key, salt, entry, alg)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, $12, 2, 'ed25519')",
            &[
                receipt.n.into(),
                OP.into(),
                JULIEN.into(),
                receipt.device.to_vec().into(),
                nonce.into(),
                receipt.request.to_vec().into(),
                sig.to_vec().into(),
                payload.to_vec().into(),
                receipt.time.clone().into(),
                receipt_hash.to_vec().into(),
                notary.sign(&receipt_hash).to_vec().into(),
                SALT.into(),
            ],
        )
        .expect("receipt 2");
        Spi::run_with_args(
            "INSERT INTO cella.log (n, op, actor, date, payload, form, receipt, guards, prev, hash, sig, key)
             VALUES (2, $1, $2, '2026-10-25', $3, $4, $5, '[]', $6, $7, $8, 1)",
            &[
                OP.into(),
                JULIEN.into(),
                payload.to_vec().into(),
                JsonB(form).into(),
                receipt.n.into(),
                prev.to_vec().into(),
                hash.to_vec().into(),
                notary.sign(&hash).to_vec().into(),
            ],
        )
        .expect("entry 2");
        Spi::run_with_args(
            "UPDATE cella.head SET n = 2, hash = $1",
            &[hash.to_vec().into()],
        )
        .expect("the head");
    }

    fn first_hash() -> [u8; 32] {
        let hash = Spi::get_one::<Vec<u8>>("SELECT hash FROM cella.log WHERE n = 1")
            .expect("entry 1")
            .expect("its hash");
        hash.try_into().expect("32 bytes")
    }

    #[pg_test]
    fn an_entry_chains_on_the_one_before() {
        beside();
        scope();
        settle(100);
        entry_after(first_hash());
        assert!(verifies());
    }

    #[pg_test]
    fn an_entry_chained_elsewhere_breaks_the_log() {
        beside();
        scope();
        settle(100);
        entry_after(log::GENESIS);
        assert!(!verifies());
    }

    /// The day in a zone, by the clock.
    fn day_in(zone: &str) -> pgrx::datum::Date {
        Spi::get_one_with_args::<pgrx::datum::Date>(
            "SELECT (clock_timestamp() AT TIME ZONE $1)::date",
            &[zone.into()],
        )
        .expect("the day")
        .expect("a date")
    }

    #[pg_test]
    fn the_verdict_date_is_the_scope_s_day() {
        beside();
        // Kiritimati and Baker Island are 26 hours apart: their days never
        // agree, so the date the notary reads is the zone's it was given.
        Spi::run("SELECT set_config('cella.timezone', 'Pacific/Kiritimati', true)")
            .expect("the zone");
        let date = Spi::get_one::<pgrx::datum::Date>("SELECT cella.verdict_date()")
            .expect("the verdict date")
            .expect("a date");
        assert_eq!(date, day_in("Pacific/Kiritimati"));
        assert_ne!(date, day_in("Etc/GMT+12"));
    }

    #[pg_test]
    fn a_fixed_clock_is_the_verdict_date_in_any_zone() {
        beside();
        Spi::run("SELECT set_config('cella.timezone', 'Pacific/Kiritimati', true), set_config('cella.clock', '2026-10-25', true)")
            .expect("the zone and the clock");
        let date =
            Spi::get_one::<String>("SELECT cella.verdict_date()::text").expect("the verdict date");
        assert_eq!(date.as_deref(), Some("2026-10-25"));
    }

    /// A subject's vault keys of a class, `(year, restricted)` by year: no
    /// key opens here, so the test seals none.
    fn keys(subject: &str, class: &str) -> Vec<(i32, Option<String>)> {
        Spi::connect(|c| {
            c.select(
                "SELECT year, restricted::text FROM vault.key WHERE subject = $1 AND class = $2 ORDER BY year",
                None,
                &[subject.into(), class.into()],
            )
            .expect("the keys")
            .map(|r| (r.get::<i32>(1).expect("year").expect("a year"), r.get::<String>(2).expect("restricted")))
            .collect()
        })
    }

    fn tombstone(subject: &str, class: &str) -> Option<(Option<i64>, String, bool)> {
        Spi::connect(|c| {
            let rows = c
                .select(
                    "SELECT receipt, date::text, restricted FROM vault.erased WHERE subject = $1 AND class = $2",
                    None,
                    &[subject.into(), class.into()],
                )
                .expect("the tombstone");
            rows.into_iter().next().map(|r| {
                (
                    r.get::<i64>(1).expect("receipt"),
                    r.get::<String>(2).expect("date").expect("a date"),
                    r.get::<bool>(3).expect("restricted").expect("restricted"),
                )
            })
        })
    }

    fn reerase(list: &Value) -> i64 {
        Spi::get_one_with_args::<i64>(
            "SELECT cella.vault_reerase($1)",
            &[JsonB(list.clone()).into()],
        )
        .expect("the re-erasure")
        .expect("a count")
    }

    /// A list as `cella backup` writes it, its erasures after the
    /// restored head: Ana's contact erased, Ben's payroll restricted.
    #[pg_test]
    fn a_restore_carries_out_each_erasure_its_vault_lacks_once() {
        beside();
        Spi::run(
            r"INSERT INTO vault.key (subject, class, year, sealed, wrap)
              SELECT subject, class, year, '\x00', decode(repeat('00', 32), 'hex') FROM (VALUES
                ('ana', 'contact', 2025), ('ana', 'contact', 2026), ('ana', 'profile', 2026),
                ('ben', 'payroll', 2020), ('ben', 'payroll', 2025)) k (subject, class, year)",
        )
        .expect("the keys");
        let list = json!({ "head": 9, "erasures": [
            { "subject": "ana", "class": "contact", "date": "2026-10-25", "receipt": 12, "restricted": false },
            { "subject": "ben", "class": "payroll", "date": "2026-10-25", "receipt": 14, "restricted": true },
        ] });
        assert_eq!(reerase(&list), 2);
        assert_eq!(keys("ana", "contact"), vec![]);
        assert_eq!(
            keys("ana", "profile"),
            vec![(2026, None)],
            "a class the list does not name is kept"
        );
        assert_eq!(
            tombstone("ana", "contact"),
            Some((None, "2026-10-25".into(), false))
        );
        // Restricted, not erased: the key past its clock on the erasure's
        // date goes, and the one the law still keeps is restricted.
        assert_eq!(
            keys("ben", "payroll"),
            vec![(2025, Some("2026-10-25".into()))]
        );
        assert_eq!(
            tombstone("ben", "payroll"),
            Some((None, "2026-10-25".into(), true))
        );
        assert_eq!(reerase(&list), 0, "run again, it carries out none");
        assert_eq!(
            keys("ben", "payroll"),
            vec![(2025, Some("2026-10-25".into()))]
        );

        // A newer list, after the sweep carried Ben's payroll out in full.
        let swept = json!({ "head": 11, "erasures": [
            { "subject": "ben", "class": "payroll", "date": "2026-10-25", "receipt": 14, "restricted": false },
        ] });
        assert_eq!(reerase(&swept), 1);
        assert_eq!(keys("ben", "payroll"), vec![]);
        assert_eq!(
            tombstone("ben", "payroll"),
            Some((None, "2026-10-25".into(), false))
        );
        assert_eq!(reerase(&swept), 0);
    }

    #[pg_test]
    fn a_list_naming_no_retention_class_is_refused() {
        beside();
        scope();
        let list = json!({ "erasures": [{ "subject": "ana", "class": "diary", "date": "2026-10-25", "restricted": false }] });
        let error = tries(&format!("SELECT cella.vault_reerase('{list}')")).expect("a refusal");
        assert!(
            error.contains("no retention class diary, which the list's erasure of ana names"),
            "{error}"
        );
    }

    /// The id of the wrap key the TEST-ONLY vault key derives, in hex.
    fn wrap_id() -> String {
        hex(&vault::wrap_id(&vault::wrap_key(&super::VAULT_KEY)))
    }

    /// `t.person`, whose email is Julien's contact data, registered as
    /// personal.
    fn personal() {
        Spi::run(
            "CREATE TABLE t.person (address text NOT NULL, email text);
             INSERT INTO cella.personal (schema, tab, col, class, subject, owner) VALUES ('t', 'person', 'email', 'contact', 'address', 't');",
        )
        .expect("the personal field");
    }

    /// Julien's email, written as entry 1 and sealed in the vault.
    fn give_email() {
        let request = json!({ "cents": 100 });
        let payload = json!({ "cents": 100, "email": { "$personal": { "field": "t.person.email", "subject": JULIEN, "value": "julien@petit.example" } } });
        assert_eq!(
            attempt(
                &payload,
                JULIEN,
                &signed(&device(1), JULIEN, &request, NONCE)
            ),
            None
        );
    }

    fn opened_email() -> Option<String> {
        Spi::get_one::<String>("SELECT cella.opened(1) ->> 'email'").expect("the entry, opened")
    }

    #[pg_test]
    fn a_vault_key_names_the_wrap_key_that_sealed_it_and_one_naming_another_is_refused_with_its_id()
    {
        beside();
        scope();
        personal();
        give_email();
        let named = Spi::get_one::<String>(
            "SELECT string_agg(DISTINCT encode(wrap, 'hex'), ',') FROM vault.key",
        )
        .expect("the wrap ids");
        assert_eq!(
            named,
            Some(wrap_id()),
            "the key is named by the current wrap key's id"
        );
        assert_ne!(
            named,
            Some(hex(&vault::wrap_key(&super::VAULT_KEY))),
            "never by the key itself"
        );
        assert_eq!(opened_email().as_deref(), Some("julien@petit.example"));

        let other = "ab".repeat(32);
        Spi::run(&format!(
            "UPDATE vault.key SET wrap = decode('{other}', 'hex')"
        ))
        .expect("another id");
        let error = tries("SELECT cella.opened(1)").expect("a refusal");
        assert!(
            error.contains(&format!(
                "is sealed under the wrap key {other}, which neither cella.vault_key_file nor cella.vault_key_previous derives"
            )),
            "{error}"
        );
    }

    #[pg_test]
    fn rewrap_moves_no_key_already_naming_the_current_wrap_key() {
        beside();
        scope();
        personal();
        give_email();
        assert_eq!(
            Spi::get_one::<i64>("SELECT cella.vault_rewrap()").expect("the rewrap"),
            Some(0)
        );
        assert_eq!(opened_email().as_deref(), Some("julien@petit.example"));
    }

    /// It drops the extension every other test reads, so it runs alone: a
    /// vault key 0.8.0 sealed names no wrap key, and the upgrade names the
    /// one that opens it; one that opens under no key file fails the
    /// upgrade, naming it.
    #[pg_test]
    fn the_upgrade_to_0_9_0_names_each_vault_key_s_wrap_key() {
        alone();
        let current = version();
        let at_0_8_0 = |sealed: &[u8]| {
            Spi::run(
                "DROP SCHEMA IF EXISTS t, old CASCADE;
                 DROP EXTENSION cella CASCADE;
                 CREATE EXTENSION cella VERSION '0.8.0';",
            )
            .expect("0.8.0");
            Spi::run_with_args(
                "INSERT INTO vault.key (subject, class, year, sealed) VALUES ($1, 'contact', 2026, $2)",
                &[JULIEN.into(), sealed.to_vec().into()],
            )
            .expect("a key 0.8.0 sealed");
        };
        let key = [5u8; 32];
        let sealed = vault::seal(
            &vault::wrap_key(&super::VAULT_KEY),
            &[3; vault::NONCE],
            &crate::vault::key_aad(JULIEN, "contact", 2026),
            &key,
        )
        .expect("sealed");
        at_0_8_0(&sealed);
        Spi::run("ALTER EXTENSION cella UPDATE").expect("the upgrade");
        assert_eq!(version(), current);
        let named = Spi::get_one::<String>("SELECT encode(wrap, 'hex') FROM vault.key")
            .expect("the wrap id");
        assert_eq!(named, Some(wrap_id()));
        let nullable =
            Spi::get_one::<bool>("SELECT NOT attnotnull FROM pg_attribute WHERE attrelid = 'vault.key'::regclass AND attname = 'wrap'")
                .expect("the column");
        assert_eq!(
            nullable,
            Some(false),
            "every key names its wrap key from 0.9.0"
        );

        at_0_8_0(b"opens under no key");
        scope();
        let error = tries("ALTER EXTENSION cella UPDATE").expect("a refusal");
        assert!(
            error.contains(&format!(
                "the key of {JULIEN}'s contact from 2026 opens under neither"
            )),
            "{error}"
        );
    }

    fn redacting() -> bool {
        Spi::get_one::<bool>("SELECT cella.redacting()")
            .expect("redacting")
            .expect("a flag")
    }

    /// `t.person`, as [`personal`] makes it, holding Ana's email, and a
    /// trigger that notes `cella.redacting()` on each change to it, or
    /// refuses the change once `t.refuse` holds a row.
    fn watched() {
        personal();
        Spi::run(
            "INSERT INTO t.person VALUES ('ana', 'ana@test.example');
             CREATE TABLE t.seen (redacting boolean NOT NULL);
             CREATE TABLE t.refuse ();
             CREATE FUNCTION t.watch() RETURNS trigger LANGUAGE plpgsql AS $f$
             BEGIN
               IF EXISTS (SELECT FROM t.refuse) THEN RAISE EXCEPTION 'refused'; END IF;
               INSERT INTO t.seen VALUES (cella.redacting());
               RETURN NEW;
             END
             $f$;
             CREATE TRIGGER watch BEFORE UPDATE ON t.person FOR EACH ROW EXECUTE FUNCTION t.watch();",
        )
        .expect("the watched person");
    }

    fn erase_ana() -> i64 {
        reerase(&json!({ "head": 1, "erasures": [
            { "subject": "ana", "class": "contact", "date": "2026-10-25", "receipt": 2, "restricted": false },
        ] }))
    }

    /// The notary's redaction is the one change a trigger sees as one, and
    /// once it ends, by success or by an error a caller caught, nothing is.
    #[pg_test]
    fn redacting_holds_only_while_the_notary_redacts() {
        beside();
        scope();
        watched();
        assert!(!redacting());
        Spi::run("UPDATE t.person SET email = 'other@test.example'").expect("a plain change");
        Spi::run("INSERT INTO t.refuse DEFAULT VALUES").expect("the refusal");
        let error = tries(
            "SELECT cella.vault_reerase('{\"head\": 1, \"erasures\": [{\"subject\": \"ana\", \"class\": \"contact\", \"date\": \"2026-10-25\", \"receipt\": 2, \"restricted\": false}]}')",
        )
        .expect("a refused redaction");
        assert!(error.contains("refused"), "{error}");
        assert!(!redacting(), "an error caught ends the redaction");
        Spi::run("DELETE FROM t.refuse").expect("no refusal");
        assert_eq!(erase_ana(), 1);
        assert!(!redacting(), "a redaction done ends");
        let seen = Spi::get_one::<Vec<bool>>("SELECT array_agg(redacting) FROM t.seen")
            .expect("what the trigger saw");
        assert_eq!(seen, Some(vec![false, true]));
    }

    /// A fold replays a redaction under `cella.fold_redacting`, a
    /// superuser's: no other role turns `cella.redacting()` on.
    #[pg_test]
    fn only_a_superuser_sets_fold_redacting() {
        beside();
        scope();
        Spi::run("SET LOCAL ROLE cella_guards").expect("the guards role");
        for statement in [
            "SET LOCAL cella.fold_redacting = on",
            "SELECT set_config('cella.fold_redacting', 'on', true)",
        ] {
            let error = tries(statement).expect("a refusal");
            assert!(error.starts_with("42501"), "{statement}: {error}");
        }
        assert!(!redacting());
        Spi::run("RESET ROLE").expect("the superuser");
        Spi::run("SET LOCAL cella.fold_redacting = on").expect("the superuser's");
        assert!(redacting());
        Spi::run("SET LOCAL cella.fold_redacting = off").expect("off");
        assert!(!redacting());
    }

    /// Runs `statement` on the dblink session `conn`, which commits it
    /// unless the session holds a transaction open.
    fn on(conn: &str, statement: &str) {
        Spi::run_with_args(
            "SELECT dblink_exec($1, $2)",
            &[conn.into(), statement.into()],
        )
        .unwrap_or_else(|e| panic!("{conn}: {statement}: {e}"));
    }

    /// The one text `query` answers on the dblink session `conn`.
    fn ask(conn: &str, query: &str) -> Option<String> {
        Spi::get_one_with_args::<String>(
            "SELECT (array_agg(v))[1] FROM dblink($1, $2) AS r(v text)",
            &[conn.into(), query.into()],
        )
        .unwrap_or_else(|e| panic!("{conn}: {query}: {e}"))
    }

    /// Opens a write on the dblink session `conn` as `actor` from `key`,
    /// as a handler does, at `READ COMMITTED` set and read back: begun,
    /// then its state, a row taking `seat`; returns the submit that
    /// settles it, unsent.
    fn take(conn: &str, key: &SigningKey, actor: &str, seat: &str, nonce: &str) -> String {
        let request = json!({ "seat": seat });
        let envelope = signed(key, actor, &request, nonce);
        on(conn, "BEGIN");
        on(conn, "SET TRANSACTION ISOLATION LEVEL READ COMMITTED");
        assert_eq!(
            ask(conn, "SELECT current_setting('transaction_isolation')").as_deref(),
            Some("read committed"),
            "{conn} writes at READ COMMITTED"
        );
        ask(
            conn,
            &format!("SELECT cella.begin('{OP}', '{actor}', '{envelope}')"),
        );
        on(
            conn,
            &format!("INSERT INTO t.seat VALUES ('{seat}', '{actor}')"),
        );
        format!(
            "SELECT verdict::text FROM cella.submit('{OP}', '{request}', '{actor}', '{envelope}')"
        )
    }

    /// What marks the guards role as the two-session tests made it, so
    /// their cleanup drops it and no other.
    const RACE_ROLE: &str = "made by the two-session tests of the notary, dropped after";

    /// Undoes what the two-session tests commit outside the test's own
    /// transaction: each dblink session cancelled and closed, the
    /// database `cella_race` dropped, and the guards role dropped where
    /// they made it. It runs before each, for what a crashed run left, and
    /// after each, whether it passed, panicked or raised.
    fn race_cleanup() {
        Spi::run(
            "SELECT dblink_cancel_query(n), dblink_disconnect(n)
             FROM unnest(coalesce(dblink_get_connections(), '{}')) n",
        )
        .expect("the sessions closed");
        Spi::run(
            "SELECT dblink_exec(
               format('host=localhost port=%s user=%s dbname=%s', current_setting('port'), current_user, current_database()),
               'DROP DATABASE IF EXISTS cella_race WITH (FORCE)')",
        )
        .expect("the race database dropped");
        let ours = Spi::get_one_with_args::<bool>(
            "SELECT EXISTS (SELECT FROM pg_roles r WHERE r.rolname = 'cella_guards'
               AND shobj_description(r.oid, 'pg_authid') = $1)",
            &[RACE_ROLE.into()],
        )
        .expect("the roles");
        if ours == Some(true) {
            Spi::run(
                "SELECT dblink_exec(
                   format('host=localhost port=%s user=%s dbname=%s', current_setting('port'), current_user, current_database()),
                   'DROP ROLE cella_guards')",
            )
            .expect("the guards role dropped");
        }
    }

    /// Runs `body` in a subtransaction of its own, then `race_cleanup`,
    /// whether `body` returned, panicked or raised: a raise is caught,
    /// the subtransaction rolled back so the test's transaction runs SQL
    /// again, cleaned up after, and raised again.
    fn cleaned<R>(body: impl FnOnce() -> R) -> R {
        // SAFETY: the subtransaction is begun and ended here, each end
        // restoring the memory context and resource owner, as PL/pgSQL's
        // exception block does.
        let (context, owner) =
            unsafe { (pg_sys::CurrentMemoryContext, pg_sys::CurrentResourceOwner) };
        unsafe {
            pg_sys::BeginInternalSubTransaction(std::ptr::null());
            pg_sys::MemoryContextSwitchTo(context);
        }
        let ran = pg_sys::PgTryBuilder::new(std::panic::AssertUnwindSafe(|| Ok(body())))
            .catch_others(Err)
            .execute();
        unsafe {
            if ran.is_ok() {
                pg_sys::ReleaseCurrentSubTransaction();
            } else {
                pg_sys::RollbackAndReleaseCurrentSubTransaction();
            }
            pg_sys::MemoryContextSwitchTo(context);
            pg_sys::CurrentResourceOwner = owner;
        }
        race_cleanup();
        // Raised again as a panic of its own: the error the subtransaction
        // caught is flushed with it, so it cannot be re-thrown as it was.
        ran.unwrap_or_else(|e| {
            use pgrx::pg_sys::panic::CaughtError;
            let (CaughtError::RustPanic { ereport, .. }
            | CaughtError::ErrorReport(ereport)
            | CaughtError::PostgresError(ereport)) = e;
            panic!("{}", ereport.message())
        })
    }

    /// Two writes from two sessions, each taking the one seat a guard
    /// lets be taken once, each at `READ COMMITTED`. A settles and holds
    /// the head's lock, uncommitted; B, its seat written and its submit's
    /// statement begun before A commits, blocks on that lock; A commits;
    /// B's guard, run once B holds the lock, sees A's seat and refuses, as
    /// it would serially. With `seeded`, a verdict committed first makes
    /// the head; without, A makes it. Either way B waits on A's
    /// transaction in the head lock's `INSERT … ON CONFLICT`, before its
    /// `SELECT … FOR UPDATE`.
    /// Each runs alone, as it may commit the guards role, its sessions
    /// writing a database of their own, all of it undone after however
    /// the test ends.
    fn race(seeded: bool) {
        race_injecting(seeded, || ());
    }

    /// `race`, calling `inject` once B waits on A: a no-op for the race
    /// itself, a panic or a raise for the tests of its cleanup.
    fn race_injecting(seeded: bool, inject: impl FnOnce()) {
        Spi::run("CREATE EXTENSION IF NOT EXISTS dblink").expect("dblink");
        race_cleanup();
        cleaned(|| raced(seeded, inject));
    }

    fn raced(seeded: bool, inject: impl FnOnce()) {
        let conn = Spi::get_one::<String>(
            "SELECT format('host=localhost port=%s user=%s dbname=', current_setting('port'), current_user)",
        )
        .expect("the server")
        .expect("a connection string");
        Spi::run_with_args(
            "SELECT dblink_connect('admin', $1 || current_database())",
            &[conn.clone().into()],
        )
        .expect("the admin session");
        on("admin", "CREATE DATABASE cella_race");
        let had_role = Spi::get_one::<bool>(
            "SELECT EXISTS (SELECT FROM pg_roles WHERE rolname = 'cella_guards')",
        )
        .expect("the roles")
        .expect("a role or none");
        if !had_role {
            // Made and marked in one remote transaction, so no role stands
            // unmarked for the cleanup to miss.
            on(
                "admin",
                &format!(
                    "CREATE ROLE cella_guards NOLOGIN NOSUPERUSER NOBYPASSRLS NOINHERIT;
                     COMMENT ON ROLE cella_guards IS '{RACE_ROLE}'"
                ),
            );
        }
        let race = format!("{conn}cella_race");
        let session = format!(
            "SELECT set_config('cella.scope', '{SCOPE}', false) || set_config('cella.clock', '2026-10-25', false)"
        );
        for name in ["setup", "a", "b"] {
            Spi::run_with_args(
                "SELECT dblink_connect($1, $2)",
                &[name.into(), race.clone().into()],
            )
            .expect("a session");
            ask(name, &session);
        }
        on(
            "setup",
            &format!(
                r"
SET cella.unbound = on;
CREATE EXTENSION cella;
CREATE SCHEMA t;
CREATE TABLE t.device (actor text NOT NULL, device bytea NOT NULL);
CREATE FUNCTION t.keyring(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE WHEN EXISTS (SELECT FROM t.device d WHERE d.actor = $1 AND d.device = $2) AND $3 = 'ed25519' THEN NULL
    ELSE 'the device is not a current key of ' || $1 END
$f$;
CREATE TABLE t.seat (seat text NOT NULL, actor text NOT NULL);
DO $$ BEGIN PERFORM cella.notarise('t.seat'); END $$;
CREATE FUNCTION t.once(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$
  SELECT CASE WHEN (SELECT count(*) FROM t.seat s WHERE s.seat = payload->>'seat') > 1
    THEN 'seat ' || (payload->>'seat') || ' is taken already' END
$f$;
GRANT USAGE ON SCHEMA cella, t TO cella_guards;
GRANT SELECT ON t.device, t.seat TO cella_guards;
CREATE FUNCTION t.span(op text, n bigint) RETURNS text[] LANGUAGE sql STABLE AS $f$
  SELECT ARRAY['t']
$f$;
INSERT INTO cella.keyring (fn, owner) VALUES ('t.keyring(text, bytea, text)', 't');
INSERT INTO cella.guard (op, fn, owner) VALUES ('{OP}', 't.once(jsonb)', 't');
INSERT INTO cella.span (fn, owner) VALUES ('t.span(text, bigint)', 't');
INSERT INTO t.device VALUES ('{JULIEN}', '\x{julien}'), ('{CAMILLE}', '\x{camille}');
SET cella.unbound = off;
",
                julien = hex(&device(1).verifying_key().to_bytes()),
                camille = hex(&device(2).verifying_key().to_bytes()),
            ),
        );
        // Seeded, a verdict on another seat commits first, making the head.
        let before = i64::from(seeded);
        if seeded {
            let seed = take(
                "setup",
                &device(1),
                JULIEN,
                "1",
                "00000000000000000000000000000001",
            );
            assert_eq!(
                ask("setup", &seed).as_deref(),
                Some("1"),
                "the seed settles"
            );
            on("setup", "COMMIT");
        }
        let pid = |name: &str| {
            ask(name, "SELECT pg_backend_pid()::text")
                .and_then(|p| p.parse::<i32>().ok())
                .expect("a pid")
        };
        let (a, b) = (pid("a"), pid("b"));

        // A settles and holds the head's lock, uncommitted.
        let submit_a = take("a", &device(1), JULIEN, "7", NONCE);
        let verdict_a = (before + 1).to_string();
        assert_eq!(
            ask("a", &submit_a).as_deref(),
            Some(verdict_a.as_str()),
            "A settles"
        );
        let xid_a = ask("a", "SELECT pg_current_xact_id()::text").expect("A's transaction");
        // B's seat is written, and its submit's statement and the snapshot
        // it opens with begin, before A commits: it blocks on the lock.
        let submit_b = take(
            "b",
            &device(2),
            CAMILLE,
            "7",
            "fedcba9876543210fedcba9876543210",
        );
        Spi::run_with_args("SELECT dblink_send_query('b', $1)", &[submit_b.into()])
            .expect("B sent");
        Spi::run(
            "CREATE OR REPLACE FUNCTION pg_temp.blocked(b int, a int) RETURNS boolean LANGUAGE plpgsql AS $f$
             BEGIN
               FOR i IN 1..1000 LOOP
                 IF a = ANY (pg_blocking_pids(b)) THEN RETURN true; END IF;
                 PERFORM pg_sleep(0.01);
               END LOOP;
               RETURN false;
             END $f$",
        )
        .expect("the wait");
        let blocked =
            Spi::get_one_with_args::<bool>("SELECT pg_temp.blocked($1, $2)", &[b.into(), a.into()])
                .expect("B's locks");
        assert_eq!(blocked, Some(true), "B waits on A");
        assert_eq!(
            Spi::get_one::<bool>("SELECT dblink_is_busy('b') = 1").expect("B busy"),
            Some(true),
            "B's submit has not returned"
        );
        inject();
        // What B waits on: A's transaction, inside the head lock's
        // `INSERT … ON CONFLICT DO NOTHING`, holding the head's table for
        // it. A head row already standing does not change it: A's lock
        // updated the row, and the insert's conflict check waits on the
        // updater before B reaches `SELECT … FOR UPDATE`, so B never holds
        // the row's tuple lock.
        let on_a = ask(
            "setup",
            &format!(
                "SELECT EXISTS (SELECT FROM pg_locks WHERE pid = {b} AND NOT granted
                   AND locktype = 'transactionid' AND transactionid::text = '{xid_a}')::text"
            ),
        );
        assert_eq!(on_a.as_deref(), Some("true"), "B waits on A's transaction");
        let on_head = ask(
            "setup",
            &format!(
                "SELECT (bool_or(locktype = 'relation' AND mode = 'RowExclusiveLock')
                   AND NOT bool_or(locktype = 'tuple'))::text
                 FROM pg_locks WHERE pid = {b} AND granted AND relation = 'cella.head'::regclass"
            ),
        );
        assert_eq!(
            on_head.as_deref(),
            Some("true"),
            "B waits in the head lock's insert, holding no tuple lock"
        );

        on("a", "COMMIT");
        let verdict_b = Spi::get_one::<String>(
            "SELECT (array_agg(v))[1] FROM dblink_get_result('b', false) AS r(v text)",
        )
        .expect("B's result");
        let error_b = Spi::get_one::<String>("SELECT dblink_error_message('b')")
            .expect("B's error")
            .unwrap_or_default();
        // The end of B's results, which dblink answers empty.
        Spi::run("SELECT count(*) FROM dblink_get_result('b', false) AS r(v text)")
            .expect("B's results read");
        on("b", "ROLLBACK");

        assert_eq!(verdict_b, None, "B settles no verdict: {error_b}");
        assert!(
            error_b.contains("seat 7 is taken already"),
            "B is refused by the guard, as it would be serially: {error_b}"
        );
        let entries = (before + 1).to_string();
        assert_eq!(
            ask("setup", "SELECT count(*)::text FROM cella.log").as_deref(),
            Some(entries.as_str()),
            "exactly one of A and B is accepted"
        );
        assert_eq!(
            ask(
                "setup",
                "SELECT count(*)::text FROM t.seat WHERE seat = '7'"
            )
            .as_deref(),
            Some("1"),
            "seat 7 is taken once"
        );
    }

    /// A and B race for the log's first head, which A's lock makes.
    #[pg_test]
    fn a_guard_judges_the_state_after_the_first_head_lock() {
        alone();
        race(false);
    }

    /// A and B race for a head a committed verdict made.
    #[pg_test]
    fn a_guard_judges_the_state_after_an_existing_head_lock() {
        alone();
        race(true);
    }

    /// Runs the race with `fault` injected once B waits on A, the
    /// database, its sessions and the guards role standing; returns the
    /// failure the race raised, having checked that each was undone.
    fn race_failing(fault: impl FnOnce()) -> String {
        let pids = std::cell::RefCell::new(Vec::new());
        let ran = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            race_injecting(false, || {
                // B is busy with its submit, so the sessions on the race
                // database are found from here, not asked.
                let admin = ask("admin", "SELECT pg_backend_pid()::text").expect("a pid");
                Spi::run("SELECT pg_stat_clear_snapshot()").expect("a fresh snapshot");
                let mut found = Spi::get_one::<Vec<i32>>(
                    "SELECT coalesce(array_agg(pid), '{}') FROM pg_stat_activity
                     WHERE datname = 'cella_race' AND backend_type = 'client backend'",
                )
                .expect("the sessions")
                .unwrap_or_default();
                assert_eq!(found.len(), 3, "setup, A and B are on the race database");
                found.push(admin.parse::<i32>().expect("a pid"));
                *pids.borrow_mut() = found;
                assert_eq!(
                    Spi::get_one_with_args::<bool>(
                        "SELECT EXISTS (SELECT FROM pg_database WHERE datname = 'cella_race')
                           AND EXISTS (SELECT FROM pg_roles r WHERE r.rolname = 'cella_guards'
                             AND shobj_description(r.oid, 'pg_authid') = $1)",
                        &[RACE_ROLE.into()],
                    )
                    .expect("the race's state"),
                    Some(true),
                    "the database and the guards role stand when the fault strikes"
                );
                fault();
            });
        }));
        let failure = match ran {
            Ok(()) => panic!("the race passed with a fault injected"),
            Err(e) => e
                .downcast_ref::<String>()
                .cloned()
                .or_else(|| e.downcast_ref::<&str>().map(|m| (*m).to_owned()))
                .unwrap_or_default(),
        };
        assert_eq!(
            Spi::get_one::<bool>(
                "SELECT EXISTS (SELECT FROM pg_database WHERE datname = 'cella_race')"
            )
            .expect("the databases"),
            Some(false),
            "the race database is dropped"
        );
        assert_eq!(
            Spi::get_one::<bool>("SELECT dblink_get_connections() IS NULL").expect("the sessions"),
            Some(true),
            "no dblink session stays open"
        );
        assert_eq!(
            Spi::get_one_with_args::<bool>(
                "SELECT EXISTS (SELECT FROM pg_roles r WHERE r.rolname = 'cella_guards'
                   AND shobj_description(r.oid, 'pg_authid') = $1)",
                &[RACE_ROLE.into()],
            )
            .expect("the roles"),
            Some(false),
            "the guards role the race made is dropped"
        );
        // A closed session's backend exits after its connection does, so
        // it is looked for again, on a fresh snapshot each time, up to 10s.
        let pids = pids.into_inner();
        let mut left = Vec::new();
        for _ in 0..1000 {
            Spi::run("SELECT pg_stat_clear_snapshot()").expect("a fresh snapshot");
            left = Spi::get_one_with_args::<Vec<i32>>(
                "SELECT coalesce(array_agg(pid), '{}') FROM pg_stat_activity WHERE pid = ANY ($1)",
                &[pids.clone().into()],
            )
            .expect("the backends")
            .unwrap_or_default();
            if left.is_empty() {
                break;
            }
            Spi::run("SELECT pg_sleep(0.01)").expect("a wait");
        }
        assert!(
            left.is_empty(),
            "the sessions' backends are gone: {left:?} of {pids:?}"
        );
        failure
    }

    /// A Rust panic in the race fails it, and its cleanup still undoes
    /// the database, the sessions and the guards role.
    #[pg_test]
    fn the_race_is_cleaned_up_after_a_panic() {
        alone();
        let failure = race_failing(|| panic!("an injected panic"));
        assert!(
            failure.contains("an injected panic"),
            "the panic is raised again: {failure}"
        );
    }

    /// An error Postgres raises through SPI in the race fails it, and its
    /// cleanup still undoes the database, the sessions and the guards role.
    #[pg_test]
    fn the_race_is_cleaned_up_after_an_spi_error() {
        alone();
        let failure = race_failing(|| {
            Spi::run("SELECT 1 / 0").expect("unreachable: the raise unwinds");
        });
        assert!(
            failure.contains("division by zero"),
            "the raise is raised again: {failure}"
        );
    }

    /// The grantee an import key acts for, in the tests' batches.
    const IMPORTER: &str = "operations";
    const IMPORTED: &str = "t:thing:make";

    /// An import key, from a TEST-ONLY seed.
    fn import_key() -> SigningKey {
        device(5)
    }

    /// What org core makes beside the notary for an import, cut to what
    /// the notary reads: `cella.import`, one per key, and an
    /// `open_import` granting every key a batch for `operations`; `t.thing`,
    /// `t.part`, whose thing a deferred key holds, and `u.other`,
    /// registered state tables; `t:thing:make`, a command of
    /// `t` with a guard that refuses every write; and `t.imports`, which
    /// begins an import from `members.csv` into `t`, runs `state` and
    /// appends `batch`, answering the error it raised, if any; and
    /// `t.imports_then`, which runs `after` once the batch is appended.
    fn importing() {
        scope();
        Spi::run(&format!(
            r"
CREATE TABLE cella.import (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, key bytea NOT NULL UNIQUE, mandate bigint NOT NULL,
  actor text NOT NULL, source text NOT NULL, slices text[] NOT NULL, opened date NOT NULL);
CREATE FUNCTION cella.open_import(key bytea, source text, slices text[]) RETURNS bigint LANGUAGE sql AS $f$
  INSERT INTO cella.import (key, mandate, actor, source, slices, opened) VALUES ($1, 1, '{IMPORTER}', $2, $3, cella.verdict_date()) RETURNING id
$f$;
CREATE TABLE t.thing (id text PRIMARY KEY, cents integer NOT NULL);
CREATE TABLE t.part (id text PRIMARY KEY, thing text NOT NULL REFERENCES t.thing DEFERRABLE INITIALLY DEFERRED);
CREATE SCHEMA u;
CREATE TABLE u.other (id text PRIMARY KEY);
SELECT cella.notarise('t.thing'), cella.notarise('t.part'), cella.notarise('u.other');
INSERT INTO cella.power (op, power, amount, owner) VALUES ('{IMPORTED}', 'make-thing', NULL, 't');
CREATE FUNCTION t.never(payload jsonb) RETURNS text LANGUAGE sql STABLE AS $f$ SELECT 'no thing is made today' $f$;
GRANT USAGE ON SCHEMA t TO cella_guards;
INSERT INTO cella.guard (op, fn, owner) VALUES ('{IMPORTED}', 't.never(jsonb)', 't');
CREATE FUNCTION t.imports(key bytea, state text, batch jsonb) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin_import(key, 'members.csv', ARRAY['t']);
  EXECUTE state;
  PERFORM cella.submit_import(batch);
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;
CREATE FUNCTION t.imports_then(key bytea, state text, batch jsonb, after text) RETURNS text LANGUAGE plpgsql AS $f$
BEGIN
  PERFORM cella.begin_import(key, 'members.csv', ARRAY['t']);
  EXECUTE state;
  PERFORM cella.submit_import(batch);
  EXECUTE after;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RETURN SQLSTATE || ' ' || SQLERRM;
END
$f$;
"
        ))
        .expect("the import's fixture");
    }

    /// A thing whose every field's author and date are unknown, carrying
    /// its row.
    fn thing(id: &str, cents: i64) -> Value {
        json!({ "thing": id, "cents": cents, "provenance": { "at": "Things, row 2", "fields": { "*": { "author": "unknown", "date": "unknown" } } },
                "writes": [{ "table": "t.thing", "rows": [{ "id": id, "cents": cents }] }] })
    }

    /// A part of thing `of`, carrying its row.
    fn part(id: &str, of: &str) -> Value {
        json!({ "part": id, "of": of, "provenance": { "fields": { "*": { "author": "unknown", "date": "unknown" } } },
                "writes": [{ "table": "t.part", "rows": [{ "id": id, "thing": of }] }] })
    }

    /// A batch entry: `payload` under `op`, its request the payload, signed
    /// by `key` as the importer's.
    fn entry(key: &SigningKey, op: &str, payload: &Value, nonce: &str) -> Value {
        json!({ "op": op, "payload": payload, "signed": signed_in(SCOPE, key, op, IMPORTER, payload, nonce) })
    }

    fn nonce(i: u8) -> String {
        format!("{i:02x}").repeat(16)
    }

    fn imports(key: &SigningKey, state: &str, batch: &[Value]) -> Option<String> {
        Spi::get_one_with_args::<String>(
            "SELECT t.imports($1, $2, $3)",
            &[
                key.verifying_key().to_bytes().to_vec().into(),
                state.into(),
                JsonB(Value::Array(batch.to_vec())).into(),
            ],
        )
        .expect("an import")
    }

    fn import_refused(state: &str, batch: &[Value], why: &str) {
        let error = imports(&import_key(), state, batch).expect("a refusal");
        assert!(error.starts_with("09000 "), "not a refusal: {error}");
        assert!(error.contains(why), "refused for another reason: {error}");
        assert_eq!(head(), 0, "a refused batch appends no entry");
        let things = Spi::get_one::<i64>("SELECT count(*) FROM t.thing").expect("the things");
        assert_eq!(things, Some(0), "a refused batch writes no state");
    }

    const MAKE: &str = "INSERT INTO t.thing VALUES ('a', 100), ('b', 200)";

    #[pg_test]
    fn a_batch_is_appended_in_one_go_each_entry_signed_by_its_import_key_and_judged_by_no_guard() {
        beside();
        importing();
        personal();
        let key = import_key();
        let mut named = thing("b", 200);
        named["provenance"]["fields"] = json!({
            "cents": { "author": { "known": { "$personal": { "field": "t.person.email", "subject": "lea", "value": "Léa" } } }, "date": { "known": "2021-09-14" } },
            "*": { "author": "unknown", "date": { "inferred": "2023-04-02", "from": "the file's modified date" } },
        });
        // The importer signs the name it read; the payload marks it personal.
        let mut read = named.clone();
        read["provenance"]["fields"]["cents"]["author"]["known"] = json!("Léa");
        let mut marked = entry(&key, IMPORTED, &read, &nonce(2));
        marked["payload"] = named;
        let batch = [entry(&key, IMPORTED, &thing("a", 100), &nonce(1)), marked];
        assert_eq!(imports(&key, MAKE, &batch), None);
        assert_eq!(head(), 2, "both entries, after every entry before them");
        assert!(verifies(), "each receipt verifies under the import key");
        let entries = Spi::get_one::<JsonB>(
            "SELECT jsonb_agg(jsonb_build_object('actor', l.actor, 'import', l.form -> 'import', 'guards', l.guards,
                                                 'device', encode(r.device, 'hex'), 'at', l.form -> 'provenance' ->> 'at') ORDER BY l.n)
             FROM cella.log l JOIN cella.receipt r ON r.n = l.receipt",
        )
        .expect("the entries")
        .expect("two");
        let import = Spi::get_one::<i64>("SELECT id FROM cella.import")
            .expect("the import")
            .expect("one");
        // Each dated by its record's earliest known date, or the day it is
        // imported where its provenance claims none.
        let one = |effective: &str| {
            json!({ "actor": IMPORTER, "import": { "id": import, "source": "members.csv", "effective": effective }, "guards": [],
                    "device": hex(&key.verifying_key().to_bytes()), "at": "Things, row 2" })
        };
        assert_eq!(entries.0, json!([one("2026-10-25"), one("2021-09-14")]));
        let logged =
            Spi::get_one::<String>("SELECT string_agg(date::text, ' ' ORDER BY n) FROM cella.log")
                .expect("the log's dates");
        assert_eq!(
            logged.as_deref(),
            Some("2026-10-25 2026-10-25"),
            "each logged the day it is imported"
        );
        let receipts = Spi::get_one::<i64>("SELECT count(DISTINCT receipt) FROM cella.log")
            .expect("the receipts");
        assert_eq!(receipts, Some(2), "each entry its own receipt");
        let author = Spi::get_one::<JsonB>(
            "SELECT form -> 'provenance' -> 'fields' -> 'cents' -> 'author' -> 'known' FROM cella.log WHERE n = 2",
        )
        .expect("the author")
        .expect("logged");
        assert!(
            author.0.get("$commit").is_some(),
            "a personal author is kept as its commitment: {}",
            author.0
        );
        let date = Spi::get_one::<String>(
            "SELECT form -> 'provenance' -> 'fields' -> '*' -> 'date' ->> 'from' FROM cella.log WHERE n = 2",
        )
        .expect("the date");
        assert_eq!(date.as_deref(), Some("the file's modified date"));
        let things = Spi::get_one::<i64>("SELECT count(*) FROM t.thing").expect("the things");
        assert_eq!(things, Some(2), "the batch's state is in");
    }

    #[pg_test]
    fn a_batch_with_one_entry_out_of_shape_appends_none_of_it() {
        beside();
        importing();
        let (key, other) = (import_key(), device(6));
        let good = entry(&key, IMPORTED, &thing("a", 100), &nonce(1));
        import_refused(
            MAKE,
            &[
                good.clone(),
                entry(&other, IMPORTED, &thing("b", 200), &nonce(2)),
            ],
            "entry 1 of import 1: t:thing:make is signed by device",
        );
        let unsaid = json!({ "thing": "b", "cents": 200, "provenance": { "fields": { "thing": { "author": "unknown", "date": "unknown" } } } });
        import_refused(
            MAKE,
            &[good.clone(), entry(&key, IMPORTED, &unsaid, &nonce(2))],
            "says nothing of cents",
        );
        import_refused(
            MAKE,
            &[
                good.clone(),
                entry(&key, "u:other:make", &thing("b", 200), &nonce(2)),
            ],
            "u:other:make is a write of u, not of the slices the batch writes, t",
        );
        import_refused(
            MAKE,
            &[
                good.clone(),
                entry(&key, "t:thing:unmake", &thing("b", 200), &nonce(2)),
            ],
            "t:thing:unmake is no command",
        );
        import_refused(
            MAKE,
            &[
                good.clone(),
                entry(&key, IMPORTED, &thing("b", 200), &nonce(1)),
            ],
            "is used twice in the batch",
        );
        let mut restated = entry(&key, IMPORTED, &thing("b", 200), &nonce(2));
        restated["payload"]["cents"] = json!(300);
        import_refused(
            MAKE,
            &[good.clone(), restated],
            "is not what the member signed",
        );
        let mut later = thing("b", 200);
        later["provenance"]["fields"]["*"]["date"] = json!({ "known": "2026-10-26" });
        import_refused(
            MAKE,
            &[good.clone(), entry(&key, IMPORTED, &later, &nonce(2))],
            "of *: its date 2026-10-26 is after the day it is imported, 2026-10-25",
        );
        import_refused(
            "INSERT INTO u.other VALUES ('x')",
            &[good.clone()],
            "u.other is outside the slices import",
        );
        import_refused(MAKE, &[], "a batch is an array of one entry or more");
    }

    #[pg_test]
    fn a_batch_is_appended_once_under_the_import_that_opened_it_and_never_beside_a_write() {
        beside();
        importing();
        let key = import_key();
        let unbegun =
            Spi::get_one::<String>("SELECT t.tries($q$SELECT cella.submit_import('[]')$q$)")
                .expect("an attempt");
        assert!(
            unbegun.is_some_and(|e| e.contains("no import was begun")),
            "a batch needs its import"
        );
        let twice = format!(
            "PERFORM cella.submit_import('{}'::jsonb)",
            json!([entry(&key, IMPORTED, &thing("a", 100), &nonce(2))])
        );
        let state = format!("INSERT INTO t.thing VALUES ('a', 100); DO $d$ BEGIN {twice}; END $d$");
        let batch = [entry(&key, IMPORTED, &thing("a", 100), &nonce(1))];
        let error = imports(&key, &state, &batch).expect("a refusal");
        assert!(
            error.contains("appended already: a batch is appended in one go"),
            "{error}"
        );
        let request = json!({ "cents": 1 });
        let beside_write = format!(
            "PERFORM cella.submit('{OP}', '{request}'::jsonb, '{JULIEN}', '{}'::jsonb)",
            signed(&device(1), JULIEN, &request, NONCE)
        );
        let error = imports(
            &device(7),
            &format!("DO $d$ BEGIN {beside_write}; END $d$"),
            &batch,
        )
        .expect("a refusal");
        assert!(
            error.contains("is not the write this transaction began"),
            "{error}"
        );
        assert_eq!(head(), 0);
    }

    #[pg_test]
    fn a_batch_s_rows_are_bound_to_the_entries_that_sign_them() {
        beside();
        importing();
        let key = import_key();
        let a = || entry(&key, IMPORTED, &thing("a", 100), &nonce(1));
        let b = |cents| entry(&key, IMPORTED, &thing("b", cents), &nonce(2));
        import_refused(
            MAKE,
            &[a()],
            "wrote the row of t.thing b, which no entry of its batch carries",
        );
        import_refused(
            "INSERT INTO t.thing VALUES ('a', 100)",
            &[a(), b(200)],
            "entry 1 of import",
        );
        import_refused(
            "INSERT INTO t.thing VALUES ('a', 100)",
            &[a(), b(200)],
            "t:thing:make carries the row of t.thing b, which the transaction did not write",
        );
        import_refused(
            "INSERT INTO t.thing VALUES ('a', 100), ('b', 250)",
            &[a(), b(200)],
            "carries the row of t.thing b with cents 200, but the transaction wrote 250",
        );
        import_refused(
            MAKE,
            &[
                a(),
                b(200),
                entry(&key, IMPORTED, &thing("a", 100), &nonce(3)),
            ],
            "entry 2 of import",
        );
        import_refused(
            MAKE,
            &[
                a(),
                b(200),
                entry(&key, IMPORTED, &thing("a", 100), &nonce(3)),
            ],
            "carries the row of t.thing a, which entry 0 carries already: an id is written once",
        );
        let mut short = thing("b", 200);
        short["writes"][0]["rows"][0] = json!({ "id": "b" });
        import_refused(
            MAKE,
            &[a(), entry(&key, IMPORTED, &short, &nonce(2))],
            "carries the row of t.thing b without its cents",
        );
        let dangling =
            "INSERT INTO t.thing VALUES ('a', 100); INSERT INTO t.part VALUES ('p', 'zz')";
        import_refused(
            dangling,
            &[a(), entry(&key, IMPORTED, &part("p", "zz"), &nonce(2))],
            "carries the row of t.part p, which refers to t.thing zz, a record neither the scope nor the batch holds",
        );
        // A row the scope held before the batch is never the batch's to
        // change, nor any row its to delete.
        Spi::run("SET LOCAL cella.unbound = on; INSERT INTO t.thing VALUES ('z', 1); SET LOCAL cella.unbound = off")
            .expect("a row before the batch");
        for (state, why) in [
            (
                "UPDATE t.thing SET cents = 2 WHERE id = 'z'",
                "changed the row of t.thing z, which the scope held before its batch",
            ),
            (
                "DELETE FROM t.thing WHERE id = 'z'",
                "deleted the row of t.thing z: an import brings rows in and deletes none",
            ),
        ] {
            let error = imports(&key, state, &[a()]).expect("a refusal");
            assert!(
                error.starts_with("09000 ") && error.contains(why),
                "{error}"
            );
        }
        assert_eq!(head(), 0, "a refused batch appends no entry");
        // A part of a thing the scope holds, and one of a thing the batch
        // brings, each with its row as its entry carries it.
        let state =
            "INSERT INTO t.thing VALUES ('a', 100); UPDATE t.thing SET cents = 150 WHERE id = 'a';
                     INSERT INTO t.part VALUES ('p', 'a'), ('q', 'z')";
        let batch = [
            entry(&key, IMPORTED, &thing("a", 150), &nonce(1)),
            entry(&key, IMPORTED, &part("p", "a"), &nonce(2)),
            entry(&key, IMPORTED, &part("q", "z"), &nonce(3)),
        ];
        assert_eq!(imports(&key, state, &batch), None);
        assert_eq!(head(), 3, "each entry, its rows bound to it");
        let rows = Spi::get_one::<JsonB>("SELECT form -> 'writes' FROM cella.log WHERE n = 2")
            .expect("the entry")
            .expect("its rows");
        assert_eq!(
            rows.0,
            json!([{ "table": "t.part", "rows": [{ "id": "p", "thing": "a" }] }])
        );
    }

    /// Once its batch is appended, an import's transaction writes nothing
    /// more: an insert, an update or a delete after it, in a slice the
    /// batch writes, is refused and the batch rolled back with it, so what
    /// commits is what its entries sign; a batch with no write after it
    /// commits.
    #[pg_test]
    fn an_import_s_transaction_writes_nothing_after_its_batch_is_appended() {
        beside();
        importing();
        let key = import_key();
        let batch = [entry(&key, IMPORTED, &thing("a", 100), &nonce(1))];
        let then = |after: &str| {
            Spi::get_one_with_args::<String>(
                "SELECT t.imports_then($1, $2, $3, $4)",
                &[
                    key.verifying_key().to_bytes().to_vec().into(),
                    "INSERT INTO t.thing VALUES ('a', 100)".into(),
                    JsonB(Value::Array(batch.to_vec())).into(),
                    after.into(),
                ],
            )
            .expect("an import")
        };
        for after in [
            "INSERT INTO t.thing VALUES ('z', 1)",
            "UPDATE t.thing SET cents = 1 WHERE id = 'a'",
            "DELETE FROM t.thing WHERE id = 'a'",
        ] {
            let error = then(after).expect("a refusal");
            assert!(error.starts_with("09000 "), "not a refusal: {error}");
            assert!(
                error.contains("batch is appended, so its transaction writes nothing more: t.thing changed after it"),
                "{after}: refused for another reason: {error}"
            );
            assert_eq!(head(), 0, "{after}: the batch is rolled back with it");
            let things = Spi::get_one::<i64>("SELECT count(*) FROM t.thing").expect("the things");
            assert_eq!(things, Some(0), "{after}: no state commits");
        }
        assert_eq!(
            then("SELECT 1"),
            None,
            "a batch with no write after it commits"
        );
        assert_eq!(head(), 1);
    }
}
