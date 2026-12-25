//! A deploy extends a key file made before signed heads, through the built
//! binary on a cluster of the test's own: a scope signed under a key file's
//! Ed25519 seed, the file then holding that seed alone, as one made before
//! heads does, is extended by `cella migrate`, which keeps the seed, so the
//! next entry is signed by the same signer, and the notary signs its heads
//! in Ed25519 and ML-DSA-65. Its Postgres loads the extension the dev
//! cluster loads (`cella db start`), and goes when the test ends.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

use cella_guards::head::Alg;
use cella_guards::hex::hex;
use cella_guards::log::Key;
use cella_guards::sign::{Request, request_digest};
use ed25519_dalek::{Signer, SigningKey};
use serde_json::{Value, json};

const SCOPE: &str = "extend.example";
const JULIEN: &str = "julien@extend.example";
const SALT: &str = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";
/// The TEST-ONLY seeds of the key file the scope is signed under first.
const ED: [u8; 32] = [5; 32];
const ML: [u8; 32] = [6; 32];

/// A Postgres cluster of the test's own, its socket and its key files in a
/// short directory under /tmp, stopped and removed when dropped.
struct Cluster {
    dir: PathBuf,
}

impl Cluster {
    fn new() -> Self {
        let repo = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../../..");
        let loads: String = std::fs::read_to_string(repo.join(".data/pg/cella.conf"))
            .expect("the dev cluster's cella.conf: run cella db start")
            .lines()
            .filter(|l| {
                [
                    "extension_control_path ",
                    "dynamic_library_path ",
                    "shared_preload_libraries ",
                ]
                .iter()
                .any(|k| l.starts_with(k))
            })
            .map(|l| format!("{l}\n"))
            .collect();
        let dir = PathBuf::from(format!("/tmp/cella-extend-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let cluster = Self { dir };
        let data = cluster.dir.join("pg");
        run(Command::new("initdb")
            .arg("-D")
            .arg(&data)
            .args(["-U", "postgres", "--auth=trust"]));
        std::fs::write(cluster.dir.join("vault.key"), [1; 32]).unwrap();
        let conf = format!(
            "listen_addresses = ''\nunix_socket_directories = '{dir}'\nport = 5432\n{loads}cella.key_file = '{dir}/notary.key'\ncella.vault_key_file = '{dir}/vault.key'\n",
            dir = cluster.dir.display()
        );
        let mut file = std::fs::OpenOptions::new()
            .append(true)
            .open(data.join("postgresql.conf"))
            .unwrap();
        file.write_all(conf.as_bytes()).unwrap();
        run(Command::new("pg_ctl")
            .arg("-D")
            .arg(&data)
            .arg("-l")
            .arg(cluster.dir.join("pg.log"))
            .args(["-w", "start"]));
        cluster
    }

    fn key(&self) -> PathBuf {
        self.dir.join("notary.key")
    }

    fn url(&self, db: &str) -> String {
        format!(
            "postgresql:///{db}?host={}&port=5432&user=postgres",
            self.dir.display()
        )
    }

    /// psql as the superuser on `db`, the script on its input; its output,
    /// one value per field, tab apart.
    fn psql(&self, db: &str, script: &str) -> String {
        let mut child = Command::new("psql")
            .args([
                "-X",
                "-q",
                "-t",
                "-A",
                "-F",
                "\t",
                "-v",
                "ON_ERROR_STOP=1",
                "-d",
            ])
            .arg(self.url(db))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("psql, from the devshell");
        child
            .stdin
            .take()
            .unwrap()
            .write_all(script.as_bytes())
            .unwrap();
        let out = child.wait_with_output().unwrap();
        assert!(
            out.status.success(),
            "psql on {db} failed: {}\n{script}",
            String::from_utf8_lossy(&out.stderr)
        );
        String::from_utf8_lossy(&out.stdout).trim().to_owned()
    }

    fn migrate(&self, db: &str) -> String {
        let out = Command::new(env!("CARGO_BIN_EXE_cella"))
            .args(["migrate", "--url", &self.url(db)])
            .output()
            .expect("the built cella");
        let said = format!(
            "{}{}",
            String::from_utf8_lossy(&out.stdout),
            String::from_utf8_lossy(&out.stderr)
        );
        assert!(out.status.success(), "cella migrate failed:\n{said}");
        said
    }
}

impl Drop for Cluster {
    fn drop(&mut self) {
        let _ = Command::new("pg_ctl")
            .arg("-D")
            .arg(self.dir.join("pg"))
            .args(["-m", "immediate", "-w", "stop"])
            .output();
        let _ = std::fs::remove_dir_all(&self.dir);
    }
}

fn run(cmd: &mut Command) {
    let out = cmd.output().expect("a Postgres tool, from the devshell");
    assert!(
        out.status.success(),
        "{cmd:?} failed: {}",
        String::from_utf8_lossy(&out.stderr)
    );
}

fn literal(v: &Value) -> String {
    format!("'{}'::jsonb", v.to_string().replace('\'', "''"))
}

/// Creates a circle by a write Julien's TEST-ONLY device signs.
fn create(c: &Cluster, device: &SigningKey, nonce: u32, id: &str) {
    let op = "circle:circle:create";
    let request = json!({ "id": id, "name": id, "purpose": "p", "motion": "m-1" });
    let nonce = format!("{nonce:032x}");
    let public = device.verifying_key().to_bytes();
    let r = Request {
        scope: SCOPE,
        op,
        actor: JULIEN,
        device: &public,
        alg: Alg::Ed25519,
        digest: request_digest(&request, SALT).unwrap(),
        nonce: &nonce,
    };
    let sig = device.sign(r.message().unwrap().as_bytes()).to_bytes();
    let signed = json!({ "request": request, "device": hex(&public), "salt": SALT, "nonce": nonce, "sig": hex(&sig) });
    let signed = literal(&signed);
    let payload = literal(
        &json!({ "circle": id, "name": id, "purpose": "p", "bundle": [], "motion": "m-1" }),
    );
    c.psql(
        "scope",
        &format!(
            "BEGIN;
SELECT set_config('cella.clock', '2026-12-01', true);
SELECT cella.begin('{op}', '{JULIEN}', {signed});
INSERT INTO circle.circle (id, name, purpose) VALUES ('{id}', '{id}', 'p');
SELECT cella.submit('{op}', {payload}, '{JULIEN}', {signed});
COMMIT;"
        ),
    );
}

#[test]
fn a_deploy_extends_a_key_file_made_before_heads_and_keeps_its_signer() {
    let c = Cluster::new();
    let mut file = ED.to_vec();
    file.extend_from_slice(&ML);
    std::fs::write(c.key(), &file).unwrap();
    c.psql("postgres", "CREATE DATABASE scope");
    c.migrate("scope");
    let device = SigningKey::from_bytes(&[3; 32]);
    c.psql(
        "scope",
        &format!(
            "ALTER DATABASE scope SET cella.scope = '{SCOPE}';
SET cella.unbound = on;
CREATE SCHEMA t;
CREATE TABLE t.device (actor text NOT NULL, device bytea NOT NULL);
CREATE FUNCTION t.keyring(actor text, device bytea, alg text) RETURNS text LANGUAGE sql STABLE AS $$
  SELECT CASE WHEN EXISTS (SELECT FROM t.device d WHERE d.actor = $1 AND d.device = $2) THEN NULL ELSE 'no such device' END
$$;
GRANT USAGE ON SCHEMA t TO cella_guards;
GRANT SELECT ON t.device TO cella_guards;
INSERT INTO t.device VALUES ('{JULIEN}', '\\x{}');
UPDATE cella.keyring SET fn = 't.keyring(text, bytea, text)', owner = 't';
DELETE FROM cella.state WHERE schema = 't';
DELETE FROM cella.guard WHERE op LIKE 'circle:%';",
            hex(&device.verifying_key().to_bytes())
        ),
    );

    // Signed under the Ed25519 seed, every thousand entries unset, so no
    // head is signed and no ML-DSA-65 key kept, as before heads.
    create(&c, &device, 1, "a");
    let signer = c.psql("scope", "SELECT key FROM cella.log ORDER BY n DESC LIMIT 1");
    assert_eq!(
        c.psql("scope", "SELECT count(*) FROM cella.signed_head"),
        "0"
    );

    // The file a key made before heads is: the Ed25519 seed alone.
    std::fs::write(c.key(), ED).unwrap();
    let said = c.migrate("scope");
    assert!(said.contains("extended"), "{said}");
    let extended = std::fs::read(c.key()).unwrap();
    assert_eq!(extended.len(), Key::LEN);
    assert_eq!(extended[..32], ED, "the Ed25519 seed is kept");
    assert_ne!(extended[32..], ML, "the ML-DSA-65 seed is drawn afresh");
    let again = c.migrate("scope");
    assert!(
        !again.contains("extended"),
        "a 64-byte file is left as it is: {again}"
    );
    assert_eq!(std::fs::read(c.key()).unwrap(), extended);

    // The next entry: the same signer, and a head in both algorithms.
    c.psql("scope", "ALTER DATABASE scope SET cella.head_every = 1");
    create(&c, &device, 2, "b");
    let n = c.psql("scope", "SELECT n FROM cella.log ORDER BY n DESC LIMIT 1");
    assert_eq!(
        c.psql("scope", &format!("SELECT key FROM cella.log WHERE n = {n}")),
        signer
    );
    assert_eq!(c.psql("scope", "SELECT count(*) FROM cella.signer"), "1");
    assert_eq!(
        c.psql("scope", &format!("SELECT string_agg(alg || ' ' || key, ', ' ORDER BY alg) FROM cella.signed_head WHERE n = {n}")),
        format!("ed25519 {signer}, ml-dsa-65 {signer}")
    );
    let key = Key::read(&extended).unwrap();
    assert_eq!(
        c.psql("scope", &format!("SELECT encode(public, 'hex') FROM cella.signer_key WHERE signer = {signer} AND alg = 'ml-dsa-65'")),
        hex(&key.public_in(Alg::MlDsa65))
    );
    assert_eq!(c.psql("scope", "SELECT cella.verify_log()"), "t");
}
