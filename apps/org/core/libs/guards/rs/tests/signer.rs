//! The device's signer and the notary write one canonical JSON: the
//! TypeScript `@cella/org-sign` signs over and this crate checks, on a
//! request whose keys mix characters past U+FFFF with ones from U+E000 up,
//! and on fifty thousand generated values, byte for byte, with the request
//! digest of every generated object. The signer runs in Node, which reads
//! its TypeScript as it is; run by `cella test guards`.

use std::io::Write;
use std::path::PathBuf;
use std::process::{Command, Stdio};

use cella_guards::{hex, log::canonical, sign::request_digest};
use serde_json::{Map, Value, json};

/// The signer's answers, one line each: `canonical` of every value and the
/// `digest` under `salt` of every request. Lines split at `\n` alone, since
/// a value's strings hold U+2028 and U+2029 as they are.
const SIGNER: &str = r"
const { canonical, digest } = await import(process.env.CELLA_SIGN)
const chunks = []
for await (const chunk of process.stdin) {
  chunks.push(chunk)
}
for (const line of Buffer.concat(chunks).toString('utf8').split('\n').filter(Boolean)) {
  const { value, salt } = JSON.parse(line)
  const answer = salt === undefined ? canonical(value) : await digest(value, salt)
  process.stdout.write(JSON.stringify(answer) + '\n')
}
";

/// What the signer answers for each `(value, salt)`, in order.
fn signer(asks: &[(Value, Option<&str>)]) -> Vec<String> {
    let sign = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../../sign/ts/src/index.ts");
    let mut node = Command::new("node")
        .args(["--input-type=module", "--eval", SIGNER])
        .env(
            "CELLA_SIGN",
            sign.canonicalize().expect("the signer's source"),
        )
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("node runs the device's signer: run this from cella's devshell");
    let mut input = String::new();
    for (value, salt) in asks {
        let mut ask = Map::new();
        ask.insert("value".into(), value.clone());
        if let Some(salt) = salt {
            ask.insert("salt".into(), json!(salt));
        }
        input.push_str(&Value::Object(ask).to_string());
        input.push('\n');
    }
    let mut stdin = node.stdin.take().expect("the signer's stdin");
    let feed = std::thread::spawn(move || stdin.write_all(input.as_bytes()));
    let out = node.wait_with_output().expect("the signer's answers");
    assert!(
        out.status.success(),
        "the signer failed: {}",
        String::from_utf8_lossy(&out.stderr)
    );
    feed.join()
        .expect("the feed")
        .expect("the signer reads every value");
    let answers: Vec<String> = String::from_utf8(out.stdout)
        .expect("UTF-8 answers")
        .lines()
        .map(|l| serde_json::from_str(l).expect("an answer as a JSON string"))
        .collect();
    assert_eq!(answers.len(), asks.len(), "an answer for each value");
    answers
}

fn digest(request: &Value, salt: &str) -> String {
    hex::hex(&request_digest(request, salt).expect("a request digest"))
}

/// `SplitMix64`: the same values every run, with no dependency.
struct Rng(u64);

impl Rng {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^ (z >> 31)
    }

    fn below(&mut self, n: usize) -> usize {
        let n = u64::try_from(n).expect("a bound");
        usize::try_from(self.next() % n).expect("below n")
    }

    fn pick<T: Copy>(&mut self, xs: &[T]) -> T {
        xs[self.below(xs.len())]
    }
}

/// The code points where two orders or two escapings could part: ASCII and
/// its controls, the quote and the backslash, DEL, Latin-1, the line
/// separators, the last before the surrogates, the private use area and the
/// forms above it, the last of the plane and characters past it.
const POINTS: [u32; 29] = [
    0x00, 0x08, 0x0a, 0x1f, 0x20, 0x22, 0x2f, 0x5c, 0x61, 0x7a, 0x7f, 0x80, 0xe9, 0x3b1, 0x2028,
    0x2029, 0x65e5, 0xd7ff, 0xe000, 0xf900, 0xfb50, 0xff21, 0xff71, 0xfffd, 0xffff, 0x10000,
    0x1f600, 0x20bb7, 0x10_ffff,
];

/// The integers a request may hold, up to JavaScript's safe ones.
const SAFE: i64 = (1 << 53) - 1;

fn text(r: &mut Rng) -> String {
    (0..r.below(4))
        .map(|_| char::from_u32(r.pick(&POINTS)).expect("a scalar value"))
        .collect()
}

fn value(r: &mut Rng, depth: u32) -> Value {
    match r.below(if depth > 2 { 4 } else { 6 }) {
        0 => [Value::Null, json!(true), json!(false)][r.below(3)].clone(),
        1 => {
            let any = i64::try_from(r.below(1_000_000_000)).expect("below a billion");
            json!(r.pick(&[0, 1, -1, 42, SAFE, -SAFE, any]))
        }
        2 | 3 => Value::String(text(r)),
        4 => Value::Array((0..r.below(4)).map(|_| value(r, depth + 1)).collect()),
        _ => Value::Object(
            (0..r.below(5))
                .map(|_| (text(r), value(r, depth + 1)))
                .collect(),
        ),
    }
}

#[test]
fn a_request_keyed_past_the_plane_and_above_u_e000_is_signed_and_checked_over_one_digest() {
    // circle:view:save takes any JSON object as its spec: a report names the
    // views it reads, here 𠮷野 (U+20BB7, past the plane) and ＡＢＣ (U+FF21).
    let request = json!({
        "circle": "web",
        "collection": "project",
        "name": "月次",
        "spec": { "from": { "\u{20BB7}野": "project.projects", "ＡＢＣ": "invoice.invoices" } },
        "published": false,
    });
    let emoji = json!({ "\u{1F600}": 1, "\u{FFFD}": 2 });
    let salt = "00".repeat(32);
    let answers = signer(&[
        (emoji.clone(), None),
        (request.clone(), None),
        (request.clone(), Some(&salt)),
    ]);
    assert_eq!(answers[0], "{\"\u{1F600}\":1,\"\u{FFFD}\":2}");
    assert_eq!(answers[0], canonical(&emoji).unwrap());
    assert_eq!(answers[1], canonical(&request).unwrap());
    assert_eq!(answers[2], digest(&request, &salt));
}

#[test]
fn the_signer_and_the_notary_agree_on_every_generated_value_and_digest() {
    let mut r = Rng(3);
    let values: Vec<Value> = (0..50_000).map(|_| value(&mut r, 0)).collect();
    let salt = "ab".repeat(32);
    let requests: Vec<&Value> = values[..5_000].iter().filter(|v| v.is_object()).collect();
    let mut asks: Vec<(Value, Option<&str>)> = values.iter().map(|v| (v.clone(), None)).collect();
    asks.extend(requests.iter().map(|v| ((*v).clone(), Some(salt.as_str()))));
    let answers = signer(&asks);
    let (canonicals, digests) = answers.split_at(values.len());
    for (v, signed) in values.iter().zip(canonicals) {
        assert_eq!(*signed, canonical(v).unwrap(), "the canonical JSON of {v}");
    }
    for (v, signed) in requests.iter().zip(digests) {
        assert_eq!(*signed, digest(v, &salt), "the request digest of {v}");
    }
}
