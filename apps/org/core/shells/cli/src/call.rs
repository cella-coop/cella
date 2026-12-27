//! A slice's call as a user command, `cella <slice> <call>`
//! (architecture/shells.md, "User commands"): read from the scope's own
//! description, `GET /api/openapi.json`, kept by its fingerprint; signed
//! in by the terminal's key; a command posted with an `Idempotency-Key`,
//! each signature its run asks for checked against the terminal's own op,
//! actor, device and scope and built by `cella_guards::sign`; and its
//! outcome printed item by item, each refusal with its reason and fix. A
//! query is printed as the JSON it answers.

use std::ffi::OsString;
use std::fs;
use std::path::PathBuf;

use clap::CommandFactory as _;
use ed25519_dalek::{Signer as _, SigningKey};
use rand_core::{OsRng, RngCore as _};
use serde_json::{Map, Value, json};

use crate::cli::Cli;
use crate::device::escaped;
use crate::keychain;
use crate::remote::{Answer, Opened, Server, domain, hex};
use crate::run::{Fail, Result};
use crate::scope::{Known, Scopes};

/// What a user command asks, as its words give it.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Asked {
    pub slice: String,
    pub call: Option<String>,
    pub scope: Option<String>,
    pub dry: bool,
    pub all: bool,
    pub help: bool,
    pub verbose: bool,
    pub items: Option<PathBuf>,
    pub form: Option<String>,
    pub atomic: Option<bool>,
    /// Each record the record flag, `--<slice>`, names, in order.
    pub records: Vec<String>,
    /// Each field flag, `--<field> <value>`, in order.
    pub fields: Vec<(String, String)>,
}

/// A usage error, exit 2, said before anything is signed.
fn usage(msg: impl Into<String>) -> Fail {
    Fail {
        code: 2,
        msg: Some(msg.into()),
        failed: Vec::new(),
    }
}

/// The words of a slice's call, where `args` (the program's name first)
/// are one: a first word that is no built-in command, or a built-in
/// command with subcommands followed by a word that is none of them, so a
/// slice whose name is a built-in command's hangs its calls under it.
/// Anything else, a flag first among them, is clap's.
#[must_use]
pub fn routed(args: &[OsString]) -> Option<Vec<String>> {
    let words: Vec<String> = args
        .iter()
        .skip(1)
        .map(|a| a.to_str().map(str::to_owned))
        .collect::<Option<_>>()?;
    let at = words.iter().position(|w| w != "-v" && w != "--verbose")?;
    let first = words[at].as_str();
    if first.starts_with('-') || first == "help" {
        return None;
    }
    let cli = Cli::command();
    let Some(built) = cli.find_subcommand(first) else {
        return Some(words);
    };
    let next = words.get(at + 1)?;
    let call = built.has_subcommands()
        && !next.starts_with('-')
        && next != "help"
        && built.find_subcommand(next).is_none();
    call.then_some(words)
}

/// Reads a user command's words: `-v` anywhere, the slice, its call where
/// a word follows it, then the terminal's flags and the call's own.
pub fn asked(words: &[String]) -> Result<Asked> {
    let mut a = Asked::default();
    let mut rest = words.iter().peekable();
    let mut positional = Vec::new();
    while let Some(w) = rest.next() {
        let (name, inline) = match w.strip_prefix("--") {
            Some(f) => match f.split_once('=') {
                Some((n, v)) => (n, Some(v.to_owned())),
                None => (f, None),
            },
            None => {
                match w.as_str() {
                    "-v" => a.verbose = true,
                    "-h" => a.help = true,
                    _ if w.starts_with('-') && w.len() > 1 => {
                        return Err(usage(format!("{w}: a call's flags are --<name> <value>")));
                    }
                    _ => positional.push(w.clone()),
                }
                continue;
            }
        };
        let mut value = || {
            inline
                .clone()
                .or_else(|| rest.next_if(|v| !v.starts_with("--")).cloned())
                .ok_or_else(|| usage(format!("--{name} takes a value")))
        };
        match name {
            "verbose" => a.verbose = true,
            "help" => a.help = true,
            "dry-run" => a.dry = true,
            "all" => a.all = true,
            "scope" => a.scope = Some(value()?),
            "items" => a.items = Some(PathBuf::from(value()?)),
            "form" => a.form = Some(value()?),
            "atomic" => {
                a.atomic = Some(match value()?.as_str() {
                    "true" => true,
                    "false" => false,
                    v => return Err(usage(format!("--atomic is true or false, not {v}"))),
                });
            }
            "" => return Err(usage("a flag names a field: --<field> <value>")),
            _ => {
                let v = value()?;
                a.fields.push((name.to_owned(), v));
            }
        }
    }
    let mut positional = positional.into_iter();
    a.slice = positional
        .next()
        .ok_or_else(|| usage("cella <slice> <call>: name a slice"))?;
    a.call = positional.next();
    if let Some(extra) = positional.next() {
        return Err(usage(format!(
            "{extra}: a call takes flags, --<field> <value>, after its name"
        )));
    }
    let slice = a.slice.clone();
    let (records, fields): (Vec<_>, Vec<_>) = a.fields.into_iter().partition(|(n, _)| *n == slice);
    a.records = records.into_iter().map(|(_, v)| v).collect();
    a.fields = fields;
    Ok(a)
}

/// One flag a command takes: a field its form declares, by its name, its
/// kind, whether a call must give it, for a choice the values it takes,
/// and for money the currency it is typed in, `base` or the field that
/// carries it.
#[derive(Debug, PartialEq, Eq)]
pub struct Flag {
    pub name: String,
    pub kind: String,
    pub required: bool,
    pub values: Vec<String>,
    pub currency: Option<String>,
}

impl Flag {
    /// Whether the flag `name` is this one: its own name, or for a family,
    /// `<family>.*`, any name it begins, `<family>.<name>`.
    #[must_use]
    pub fn takes(&self, name: &str) -> bool {
        match self.name.strip_suffix(".*") {
            Some(family) => name
                .strip_prefix(family)
                .and_then(|rest| rest.strip_prefix('.'))
                .is_some_and(|rest| !rest.is_empty()),
            None => self.name == name,
        }
    }
}

/// The flags a command takes, read from its operation in the description
/// (architecture/shells.md, "User commands"): the fields its body declares for
/// the form `form` names, else for its first form; `None` where the
/// description declares none, as a scope's server built before its forms
/// declared them describes it, so its flags are free.
#[must_use]
pub fn flags(op: &Value, form: Option<&str>) -> Option<Vec<Flag>> {
    let fields = op["requestBody"]["content"]["application/json"]["schema"]["oneOf"]
        .as_array()?
        .iter()
        .filter(|b| b["properties"]["fields"].is_object())
        .find(|b| {
            form.is_none_or(|f| {
                b["properties"]["form"]["enum"]
                    .as_array()
                    .is_some_and(|e| e.iter().any(|x| x == f))
            })
        })
        .map(|b| &b["properties"]["fields"])?;
    if fields["additionalProperties"] != Value::Bool(false) {
        return None;
    }
    let texts = |v: &Value| -> Vec<String> {
        v.as_array()
            .map(|l| {
                l.iter()
                    .filter_map(Value::as_str)
                    .map(str::to_owned)
                    .collect()
            })
            .unwrap_or_default()
    };
    let required = texts(&fields["required"]);
    let flag = |name: &str, s: &Value| Flag {
        name: name.to_owned(),
        kind: s["x-cella-kind"].as_str().unwrap_or("text").to_owned(),
        required: required.iter().any(|r| r == name),
        values: texts(&s["enum"]),
        currency: s["x-cella-currency"].as_str().map(str::to_owned),
    };
    let families = fields["patternProperties"]
        .as_object()
        .into_iter()
        .flatten()
        .filter_map(|(_, s)| s["x-cella-field"].as_str().map(|name| flag(name, s)));
    Some(
        fields["properties"]
            .as_object()?
            .iter()
            .map(|(name, s)| flag(name, s))
            .chain(families)
            .collect(),
    )
}

/// A command's flags as its help lists them, each with its kind, whether
/// a call must give it and a choice's values; or that they are free.
fn listing(slice: &str, flags: Option<&[Flag]>) -> String {
    let Some(flags) = flags else {
        return "flags: its scope's server declares none, so they are free, --<field> <value>"
            .into();
    };
    let mut out = format!("flags:\n  --{slice} <id>  the record it is on; repeated, one item each");
    for f in flags {
        let mut said = Vec::new();
        if f.kind == "texts" {
            said.push("repeated for each".to_owned());
        }
        if f.required {
            said.push("required".to_owned());
        }
        if !f.values.is_empty() {
            said.push(format!("one of {}", f.values.join(", ")));
        }
        match f.currency.as_deref() {
            Some("base") => said.push("in the base currency".to_owned()),
            Some(field) => said.push(format!("in the currency --{field} names")),
            None => {}
        }
        let kind = if f.kind == "texts" { "text" } else { &f.kind };
        match f.name.strip_suffix(".*") {
            Some(family) => {
                said.insert(0, "one for each of its names".to_owned());
                out.push_str(&format!("\n  --{family}.<name> <{kind}>"));
            }
            None => out.push_str(&format!("\n  --{} <{kind}>", f.name)),
        }
        if !said.is_empty() {
            out.push_str(&format!("  {}", said.join(", ")));
        }
    }
    out
}

/// A usage error for each field flag the command does not declare, said
/// before anything is signed.
pub fn undeclared(a: &Asked, flags: &[Flag]) -> Result {
    let Some((name, _)) = a
        .fields
        .iter()
        .find(|(n, _)| !flags.iter().any(|f| f.takes(n)))
    else {
        return Ok(());
    };
    let call = a.call.as_deref().unwrap_or_default();
    let names: Vec<String> = flags
        .iter()
        .map(|f| match f.name.strip_suffix(".*") {
            Some(family) => format!("--{family}.<name>"),
            None => format!("--{}", f.name),
        })
        .collect();
    Err(usage(format!(
        "--{name} is no flag of cella {} {call}; it takes {}, and --{} for its record",
        a.slice,
        if names.is_empty() {
            "no field".to_owned()
        } else {
            names.join(", ")
        },
        a.slice
    )))
}

/// A command's body as rest takes it (architecture/shells.md, "Rest"): its
/// fields by name, a repeated one a list, as is one `lists` names, its
/// declared lists of texts, and its record; or, where the record flag is
/// repeated or `--items` reads a file, its items, each with the shared
/// fields where it leaves them out.
pub fn body(a: &Asked, items: Option<&Value>, lists: &[&str]) -> Result<Value> {
    let mut fields = Map::new();
    for (name, value) in &a.fields {
        match fields.get_mut(name) {
            None if lists.contains(&name.as_str()) => {
                fields.insert(name.clone(), json!([value]));
            }
            None => {
                fields.insert(name.clone(), json!(value));
            }
            Some(Value::Array(list)) => list.push(json!(value)),
            Some(one) => *one = json!([one.take(), value]),
        }
    }
    let mut out = Map::new();
    if a.records.len() > 1 || items.is_some() {
        let mut all: Vec<Value> = a
            .records
            .iter()
            .map(|id| json!({ "id": id, "fields": fields }))
            .collect();
        if let Some(read) = items {
            let bad = || usage("--items is a JSON list of items, each { \"id\", \"fields\" }");
            for item in read.as_array().ok_or_else(bad)? {
                let o = item.as_object().ok_or_else(bad)?;
                if o.keys().any(|k| k != "id" && k != "fields") {
                    return Err(bad());
                }
                let mut own = fields.clone();
                if let Some(f) = o.get("fields") {
                    own.extend(f.as_object().ok_or_else(bad)?.clone());
                }
                let mut i = json!({ "fields": own });
                if let Some(id) = o.get("id") {
                    i["id"] = id.as_str().map(|s| json!(s)).ok_or_else(bad)?;
                }
                all.push(i);
            }
        }
        if all.is_empty() {
            return Err(usage("--items holds no item"));
        }
        out.insert("items".into(), Value::Array(all));
        if let Some(atomic) = a.atomic {
            out.insert("atomic".into(), json!(atomic));
        }
    } else {
        if a.atomic.is_some() {
            return Err(usage(
                "--atomic is a plural call's: repeat the record flag, or give --items",
            ));
        }
        out.insert("fields".into(), Value::Object(fields));
        if let Some(id) = a.records.first() {
            out.insert("id".into(), json!(id));
        }
    }
    if let Some(form) = &a.form {
        out.insert("form".into(), json!(form));
    }
    Ok(Value::Object(out))
}

/// Runs a user command from its words.
pub fn run(words: &[String]) -> Result {
    let a = asked(words)?;
    let items = match &a.items {
        Some(path) => {
            let text =
                fs::read_to_string(path).map_err(|e| usage(format!("{}: {e}", path.display())))?;
            Some(
                serde_json::from_str::<Value>(&text)
                    .map_err(|e| usage(format!("{}: {e}", path.display())))?,
            )
        }
        None => None,
    };
    let scopes = Scopes::read()?;
    let known = scopes
        .find(a.scope.as_deref())
        .map_err(|f| Fail { code: 2, ..f })?;
    let key = keychain::get(&known.address)?.ok_or_else(|| {
        usage(format!(
            "this terminal holds no key for {}; `cella device enrol --label <label>` makes one",
            known.address
        ))
    })?;
    let server = Server::new(&known.url);
    if let Opened::Refused(why) = server.open(&known.address, &key)? {
        return Err(Fail::new(format!(
            "the server opens no session by this terminal's key: {why}"
        )));
    }
    let mut kept = Description::read(&server, known, false)?;
    let Some(call) = a.call.as_deref() else {
        return listed(&server, &kept, &a);
    };
    let mut found = kept.find(&a.slice, call);
    if found.is_none() && kept.cached {
        kept = Description::read(&server, known, true)?;
        found = kept.find(&a.slice, call);
    }
    let Some((method, op)) = found else {
        return Err(usage(if kept.calls(&a.slice).is_empty() {
            format!(
                "{} serves no slice {}",
                domain(&known.address).unwrap_or_default(),
                a.slice
            )
        } else {
            format!(
                "{} serves no call {} {call}; `cella {}` lists its calls",
                domain(&known.address).unwrap_or_default(),
                a.slice,
                a.slice
            )
        }));
    };
    let declared = (method == "post")
        .then(|| flags(&op, a.form.as_deref()))
        .flatten();
    if a.help {
        println!("{}", op["summary"].as_str().unwrap_or_default());
        println!();
        println!("{}", op["description"].as_str().unwrap_or_default());
        if method == "post" {
            println!();
            println!("{}", listing(&a.slice, declared.as_deref()));
        }
        return Ok(());
    }
    let path = format!("/api/{}/{call}", a.slice);
    if method == "get" {
        return query(&server, &kept, &a, &path);
    }
    if let Some(flags) = &declared {
        undeclared(&a, flags)?;
    }
    let lists: Vec<&str> = declared
        .iter()
        .flatten()
        .filter(|f| f.kind == "texts")
        .map(|f| f.name.as_str())
        .collect();
    let sent = body(&a, items.as_ref(), &lists)?;
    let answer = command(&server, known, &key, &a, &path, &sent)?;
    kept.heard(&answer);
    printed(&answer, &labels(&a, items.as_ref()), a.dry)
}

/// A query's read, its flags its argument, printed as the JSON it answers.
fn query(server: &Server, kept: &Description, a: &Asked, path: &str) -> Result {
    let args: Vec<String> = a
        .fields
        .iter()
        .map(|(n, v)| format!("{}={}", escaped(n), escaped(v)))
        .collect();
    let at = if args.is_empty() {
        path.to_owned()
    } else {
        format!("{path}?{}", args.join("&"))
    };
    let answer = server.get(&at)?;
    kept.heard(&answer);
    match answer.status {
        200 => {
            println!(
                "{}",
                serde_json::to_string_pretty(&answer.body).unwrap_or_default()
            );
            Ok(())
        }
        400 => Err(usage(answer.reason())),
        _ => Err(Fail::new(answer.reason())),
    }
}

/// A command's post and its relay: while the server asks for a
/// signature, the terminal checks what it is asked and signs it, and the
/// proof goes back to the run; a dry run asks for none.
fn command(
    server: &Server,
    known: &Known,
    key: &SigningKey,
    a: &Asked,
    path: &str,
    sent: &Value,
) -> Result<Answer> {
    let once = random(16);
    let mut answer = if a.dry {
        server.post(&format!("{path}?dry"), sent, None)?
    } else {
        server.post(path, sent, Some(&once))?
    };
    let mut signed = false;
    while answer.status == 202 && answer.body["sign"].is_object() {
        let ask = &answer.body["sign"];
        let call = a.call.as_deref().unwrap_or_default();
        let proof = proof(ask, &a.slice, call, &known.address, key).map_err(|f| {
            if signed {
                Fail::new(format!(
                    "the call was signed and decided, and then {}; what follows it is a page's to sign",
                    f.msg.unwrap_or_default()
                ))
            } else {
                f
            }
        })?;
        signed = true;
        if a.verbose {
            eprintln!(
                "signed {}: {}",
                ask["op"].as_str().unwrap_or_default(),
                ask["request"]
            );
        }
        let run = ask["run"].clone();
        answer = server.post(path, &json!({ "run": run, "proof": proof }), None)?;
    }
    Ok(answer)
}

/// The proof of what the server asks the terminal to sign: refused where
/// it is another op than the one the call's address names, one address
/// naming one permission, or for another actor, device or scope than the
/// terminal's own; else its message built by `cella_guards::sign`, the
/// builder the notary checks it with, under a fresh salt and nonce, and
/// signed by the terminal's key.
pub fn proof(ask: &Value, slice: &str, call: &str, actor: &str, key: &SigningKey) -> Result<Value> {
    let said = |k: &str| ask[k].as_str().unwrap_or_default();
    let device = hex(&key.verifying_key().to_bytes());
    let parts: Vec<&str> = said("op").split(':').collect();
    let refuse = |what: &str| {
        Err(Fail::new(format!(
            "the server asked this terminal to sign {what}; it signed nothing"
        )))
    };
    if !matches!(parts.as_slice(), [s, _, v] if *s == slice && *v == call) {
        return refuse(&format!("{}, not {slice}'s {call}", said("op")));
    }
    if said("actor") != actor {
        return refuse(&format!("for {}, not {actor}", said("actor")));
    }
    if said("device") != device {
        return refuse(&format!("by the device {}, not its own", said("device")));
    }
    if domain(actor) != Some(said("scope")) {
        return refuse(&format!("in the scope {}, not {actor}'s", said("scope")));
    }
    let salt = random(32);
    let nonce = random(16);
    let digest = cella_guards::sign::request_digest(&ask["request"], &salt)
        .map_err(|e| Fail::new(format!("the request to sign: {e}")))?;
    let message = cella_guards::sign::Request {
        scope: said("scope"),
        op: said("op"),
        actor,
        device: &key.verifying_key().to_bytes(),
        alg: cella_guards::sign::Alg::Ed25519,
        digest,
        nonce: &nonce,
    }
    .message()
    .map_err(|e| Fail::new(format!("the request to sign: {e}")))?;
    let sig = key.sign(message.as_bytes());
    Ok(json!({ "device": device, "salt": salt, "nonce": nonce, "sig": hex(&sig.to_bytes()) }))
}

/// How each item of a call is named as it prints: by its record, else by
/// its place, as the server's reasons name it.
fn labels(a: &Asked, items: Option<&Value>) -> Vec<String> {
    let mut out: Vec<Option<String>> = a.records.iter().map(|r| Some(r.clone())).collect();
    if let Some(list) = items.and_then(Value::as_array) {
        out.extend(list.iter().map(|i| i["id"].as_str().map(str::to_owned)));
    }
    out.into_iter()
        .enumerate()
        .map(|(place, id)| id.unwrap_or_else(|| format!("item {place}")))
        .collect()
}

/// Prints a command's outcome as the plural call answers it, a call of one
/// by its op, a dry run naming what it left unjudged; exits 1 where
/// anything was refused, 2 on a 400.
pub fn printed(answer: &Answer, labels: &[String], dry: bool) -> Result {
    let b = &answer.body;
    let done = &b["done"];
    let state = done["state"].as_str().unwrap_or_default();
    if answer.status >= 400
        && !(answer.status == 422 && (state == "refused" || b["called"].is_object()))
    {
        return Err(if answer.status == 400 {
            usage(answer.reason())
        } else {
            Fail::new(answer.reason())
        });
    }
    let op = done["op"].as_str().unwrap_or_default();
    let entry = |e: &Value| {
        e.as_i64()
            .map(|n| format!(", entry {n}"))
            .unwrap_or_default()
    };
    let mut refused = false;
    if let Some(called) = b["called"].as_object() {
        let name = |place: &Value| {
            let p = place.as_u64().and_then(|p| usize::try_from(p).ok());
            p.and_then(|p| labels.get(p).cloned())
                .unwrap_or_else(|| format!("item {}", p.unwrap_or_default()))
        };
        let applied: Vec<String> = called["applied"]
            .as_array()
            .map(|l| l.iter().map(name).collect())
            .unwrap_or_default();
        if applied.is_empty() {
            println!("applied: none");
        } else {
            println!("applied: {}{}", applied.join(", "), entry(&called["entry"]));
        }
        for r in called["refused"].as_array().into_iter().flatten() {
            refused = true;
            println!(
                "refused: {}: {}",
                name(&r["item"]),
                r["reason"].as_str().unwrap_or_default()
            );
            if let Some(fix) = r["fix"].as_str() {
                println!("  fix: {fix}");
            }
        }
    } else {
        match state {
            "settled" => println!("applied: {op}{}", entry(&done["entry"])),
            "pending" => println!("pending: {op}, taken and not yet decided"),
            "refused" => {
                refused = true;
                println!("refused: {}", done["reason"].as_str().unwrap_or_default());
            }
            _ => return Err(Fail::new(answer.reason())),
        }
    }
    if dry {
        let unjudged: Vec<&str> = b["dry"]["unjudged"]
            .as_array()
            .map(|l| l.iter().filter_map(Value::as_str).collect())
            .unwrap_or_default();
        println!(
            "dry run: nothing was signed or logged; unjudged: {}",
            if unjudged.is_empty() {
                "none".to_owned()
            } else {
                unjudged.join(", ")
            }
        );
    }
    if refused {
        Err(Fail {
            code: 1,
            msg: None,
            failed: Vec::new(),
        })
    } else {
        Ok(())
    }
}

/// Lists a slice's calls: its queries, and the commands the person's
/// powers reach, each other with `--all`, marked with the power it needs.
fn listed(server: &Server, kept: &Description, a: &Asked) -> Result {
    let calls = kept.calls(&a.slice);
    if calls.is_empty() {
        return Err(usage(format!("the scope serves no slice {}", a.slice)));
    }
    let held: Option<Vec<String>> = match server.get("/api/membership/powers")? {
        r if r.status == 200 => Some(
            r.body
                .as_array()
                .map(|rows| {
                    rows.iter()
                        .filter_map(|p| p["power"].as_str().map(str::to_owned))
                        .collect()
                })
                .unwrap_or_default(),
        ),
        _ => None,
    };
    let width = calls.iter().map(|(n, ..)| n.len()).max().unwrap_or(0);
    let mut hidden = 0;
    println!("cella {}: the calls its scope serves", a.slice);
    for (name, method, op) in &calls {
        let summary = op["summary"].as_str().unwrap_or_default();
        let power = op["x-cella-power"].as_str();
        let shown = method == "get"
            || power.is_none_or(|p| held.as_ref().is_none_or(|h| h.iter().any(|x| x == p)));
        if shown {
            println!("  {name:width$}  {summary}");
        } else if a.all {
            println!(
                "  {name:width$}  {summary}  (needs {})",
                power.unwrap_or_default()
            );
        } else {
            hidden += 1;
        }
    }
    if hidden > 0 {
        println!(
            "and {hidden} command{} your powers do not reach; --all lists {}",
            if hidden == 1 { "" } else { "s" },
            if hidden == 1 { "it" } else { "them" }
        );
    }
    Ok(())
}

/// The description a scope serves, kept by its fingerprint.
struct Description {
    doc: Value,
    path: PathBuf,
    /// Whether it was read from where it is kept, not from the server.
    cached: bool,
}

impl Description {
    /// The kept description, or, where none is kept or `fresh`, the one
    /// the server serves, kept for the next run.
    fn read(server: &Server, known: &Known, fresh: bool) -> Result<Self> {
        let path = Scopes::cached(&known.address)?;
        if !fresh
            && let Some(doc) = fs::read_to_string(&path)
                .ok()
                .and_then(|t| serde_json::from_str::<Value>(&t).ok())
                .filter(|d| d["paths"].is_object())
        {
            return Ok(Self {
                doc,
                path,
                cached: true,
            });
        }
        let answer = server.get("/api/openapi.json")?;
        if answer.status != 200 || !answer.body["paths"].is_object() {
            return Err(Fail::new(format!(
                "{}: no description of its calls ({})",
                server.page("/api/openapi.json"),
                answer.reason()
            )));
        }
        if let Some(dir) = path.parent() {
            let _ = fs::create_dir_all(dir);
        }
        let _ = fs::write(&path, answer.body.to_string());
        Ok(Self {
            doc: answer.body,
            path,
            cached: false,
        })
    }

    /// Forgets the kept description where a call names another
    /// fingerprint, so the next run reads it again.
    fn heard(&self, answer: &Answer) {
        let version = self.doc["info"]["version"].as_str();
        if answer
            .described
            .as_deref()
            .is_some_and(|v| Some(v) != version)
        {
            let _ = fs::remove_file(&self.path);
        }
    }

    /// The call `slice` serves as `call`: its method and its operation.
    fn find(&self, slice: &str, call: &str) -> Option<(String, Value)> {
        let at = &self.doc["paths"][format!("/api/{slice}/{call}")];
        ["post", "get"]
            .into_iter()
            .find_map(|m| at.get(m).map(|op| (m.to_owned(), op.clone())))
    }

    /// Every call `slice` serves, by name: its method and its operation.
    fn calls(&self, slice: &str) -> Vec<(String, String, Value)> {
        let prefix = format!("/api/{slice}/");
        let mut out: Vec<(String, String, Value)> = self.doc["paths"]
            .as_object()
            .into_iter()
            .flatten()
            .filter_map(|(path, ops)| {
                let name = path.strip_prefix(&prefix)?;
                (!name.contains(['/', '{'])).then_some((name, ops))
            })
            .flat_map(|(name, ops)| {
                ["post", "get"].into_iter().filter_map(move |m| {
                    ops.get(m)
                        .map(|op| (name.to_owned(), m.to_owned(), op.clone()))
                })
            })
            .collect();
        out.sort_by(|x, y| (&x.1 == "get", &x.0).cmp(&(&y.1 == "get", &y.0)));
        out
    }
}

/// `n` random bytes in hex.
fn random(n: usize) -> String {
    let mut bytes = vec![0u8; n];
    OsRng.fill_bytes(&mut bytes);
    hex(&bytes)
}

#[cfg(test)]
mod tests {
    use std::ffi::OsString;

    use ed25519_dalek::SigningKey;
    use serde_json::json;

    use serde_json::Value;

    use super::{Asked, Flag, asked, body, flags, listing, proof, routed, undeclared};

    fn words(s: &str) -> Vec<String> {
        s.split_whitespace().map(str::to_owned).collect()
    }

    fn args(s: &str) -> Vec<OsString> {
        std::iter::once("cella")
            .chain(s.split_whitespace())
            .map(OsString::from)
            .collect()
    }

    /// A word that is no built-in command names a slice; a built-in with
    /// subcommands followed by a word that is none of them names its
    /// slice's call; anything else is the built-in's.
    #[test]
    fn a_call_is_routed_by_its_first_words() {
        assert!(routed(&args("expense submit --expense e1")).is_some());
        assert!(routed(&args("-v expense submit")).is_some());
        assert!(routed(&args("expense")).is_some());
        assert!(routed(&args("scope list")).is_none());
        assert!(routed(&args("scope")).is_none());
        assert!(routed(&args("analytics status")).is_none());
        assert!(routed(&args("analytics publish --x 1")).is_some());
        assert!(routed(&args("analytics --help")).is_none());
        assert!(routed(&args("migrate --url x")).is_none());
        assert!(routed(&args("--help")).is_none());
        assert!(routed(&args("help expense")).is_none());
        assert!(routed(&args("")).is_none());
    }

    #[test]
    fn a_call_s_words_are_its_slice_its_call_and_its_flags() {
        let a = asked(&words(
            "expense submit --expense e1 --note=late --expense e2 --dry-run --tag a --tag b -v",
        ))
        .unwrap();
        assert_eq!(
            a,
            Asked {
                slice: "expense".into(),
                call: Some("submit".into()),
                dry: true,
                verbose: true,
                records: vec!["e1".into(), "e2".into()],
                fields: vec![
                    ("note".into(), "late".into()),
                    ("tag".into(), "a".into()),
                    ("tag".into(), "b".into())
                ],
                ..Asked::default()
            }
        );
        assert_eq!(asked(&words("expense submit --note")).unwrap_err().code, 2);
        assert_eq!(asked(&words("expense submit e1")).unwrap_err().code, 2);
        assert_eq!(
            asked(&words("expense submit --atomic maybe"))
                .unwrap_err()
                .code,
            2
        );
    }

    /// One record is the call's, repeated it is one item each, the other
    /// flags shared by all; --items adds items, the shared flags filling
    /// what each leaves out.
    #[test]
    fn a_body_is_what_rest_takes() {
        let one = asked(&words("task create --title Paint --tag a --tag b")).unwrap();
        assert_eq!(
            body(&one, None, &[]).unwrap(),
            json!({ "fields": { "title": "Paint", "tag": ["a", "b"] } })
        );
        let on = asked(&words("expense submit --expense e1")).unwrap();
        assert_eq!(
            body(&on, None, &[]).unwrap(),
            json!({ "fields": {}, "id": "e1" })
        );
        let many = asked(&words(
            "expense refuse --expense e1 --expense e2 --why late --atomic false --form expenses.refuse",
        ))
        .unwrap();
        assert_eq!(
            body(&many, None, &[]).unwrap(),
            json!({
                "items": [
                    { "id": "e1", "fields": { "why": "late" } },
                    { "id": "e2", "fields": { "why": "late" } }
                ],
                "atomic": false,
                "form": "expenses.refuse"
            })
        );
        let filed = asked(&words("expense refuse --why late")).unwrap();
        let items = json!([{ "id": "e3", "fields": { "why": "twice" } }, { "fields": {} }]);
        assert_eq!(
            body(&filed, Some(&items), &[]).unwrap(),
            json!({ "items": [
                { "id": "e3", "fields": { "why": "twice" } },
                { "fields": { "why": "late" } }
            ] })
        );
        assert_eq!(body(&filed, Some(&json!({})), &[]).unwrap_err().code, 2);
        let lone = asked(&words("expense refuse --expense e1 --atomic true")).unwrap();
        assert_eq!(body(&lone, None, &[]).unwrap_err().code, 2);
        let listed = asked(&words("expense save --contributor ana")).unwrap();
        assert_eq!(
            body(&listed, None, &["contributor"]).unwrap(),
            json!({ "fields": { "contributor": ["ana"] } })
        );
    }

    /// A command's flags are the fields its description declares for its
    /// form, each by its kind; a form declaring none leaves them free; a
    /// flag it does not declare is a usage error.
    #[test]
    fn a_command_s_flags_are_its_declared_fields() {
        let fields = |declared: Value, form: &str| json!({ "type": "object", "properties": { "fields": declared, "form": { "enum": [form] } } });
        let op = json!({ "requestBody": { "content": { "application/json": { "schema": { "oneOf": [
            fields(json!({
                "type": "object",
                "properties": {
                    "day": { "type": "string", "x-cella-kind": "date" },
                    "category": { "type": "string", "x-cella-kind": "text", "enum": ["travel", "food"] },
                    "vat": { "type": "string", "x-cella-kind": "money", "x-cella-currency": "base" }
                },
                "required": ["day", "category"],
                "additionalProperties": false
            }), "expenses.capture"),
            fields(json!({ "type": "object", "additionalProperties": { "type": "string" } }), "other.capture"),
            { "type": "object", "properties": { "run": {} } }
        ] } } } } });
        let declared = flags(&op, None).unwrap();
        assert_eq!(
            declared,
            vec![
                Flag {
                    name: "category".into(),
                    kind: "text".into(),
                    required: true,
                    values: vec!["travel".into(), "food".into()],
                    currency: None,
                },
                Flag {
                    name: "day".into(),
                    kind: "date".into(),
                    required: true,
                    values: vec![],
                    currency: None,
                },
                Flag {
                    name: "vat".into(),
                    kind: "money".into(),
                    required: false,
                    values: vec![],
                    currency: Some("base".into()),
                },
            ]
        );
        assert_eq!(flags(&op, Some("expenses.capture")), Some(declared));
        assert_eq!(
            flags(&op, Some("other.capture")),
            None,
            "a form declaring none"
        );
        let declared = flags(&op, None).unwrap();
        assert!(
            undeclared(
                &asked(&words("expense capture --day 2026-12-19 --vat 2")).unwrap(),
                &declared
            )
            .is_ok()
        );
        let wrong = undeclared(
            &asked(&words("expense capture --day 2026-12-19 --note x")).unwrap(),
            &declared,
        )
        .unwrap_err();
        assert_eq!(wrong.code, 2);
        assert!(wrong.msg.unwrap().starts_with(
            "--note is no flag of cella expense capture; it takes --category, --day, --vat"
        ));
        assert!(
            listing("expense", Some(&declared))
                .contains("--category <text>  required, one of travel, food")
        );
        assert!(
            listing("expense", Some(&declared)).contains("--vat <money>  in the base currency")
        );
    }

    /// A family a form declares, `arg.*`, takes a flag for each of its
    /// names, `--arg.<name>`, and no other.
    #[test]
    fn a_family_takes_a_flag_for_each_of_its_names() {
        let op = json!({ "requestBody": { "content": { "application/json": { "schema": { "oneOf": [
            { "type": "object", "properties": { "fields": {
                "type": "object",
                "properties": { "kind": { "type": "string", "x-cella-kind": "text" } },
                "patternProperties": { "^arg\\..+$": { "type": "string", "x-cella-kind": "text", "x-cella-field": "arg.*" } },
                "additionalProperties": false
            } } }
        ] } } } } });
        let declared = flags(&op, None).unwrap();
        assert_eq!(declared.len(), 2);
        assert!(declared[1].takes("arg.grantee"));
        assert!(!declared[1].takes("arg."));
        assert!(!declared[1].takes("argue"));
        assert!(
            undeclared(
                &asked(&words("circle put --kind grant --arg.grantee role:finance")).unwrap(),
                &declared
            )
            .is_ok()
        );
        let wrong =
            undeclared(&asked(&words("circle put --grantee x")).unwrap(), &declared).unwrap_err();
        assert_eq!(wrong.code, 2);
        assert!(wrong.msg.unwrap().contains("it takes --kind, --arg.<name>"));
        assert!(
            listing("circle", Some(&declared))
                .contains("--arg.<name> <text>  one for each of its names")
        );
    }

    /// The terminal signs only its own op, as its own actor and device,
    /// in its own scope, and the notary's builder checks what it signed.
    #[test]
    fn the_terminal_signs_only_what_it_called() {
        let key = SigningKey::from_bytes(&[7; 32]);
        let device = super::hex(&key.verifying_key().to_bytes());
        let ask = json!({
            "run": "r", "op": "expense:expense:submit", "request": { "id": "e1" },
            "scope": "lanterne.example", "actor": "thomas@lanterne.example", "device": device
        });
        let actor = "thomas@lanterne.example";
        let p = proof(&ask, "expense", "submit", actor, &key).unwrap();
        let unhex = |s: &str| {
            (0..s.len())
                .step_by(2)
                .map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap())
                .collect::<Vec<u8>>()
        };
        let digest =
            cella_guards::sign::request_digest(&ask["request"], p["salt"].as_str().unwrap())
                .unwrap();
        cella_guards::sign::Request {
            scope: "lanterne.example",
            op: "expense:expense:submit",
            actor,
            device: &key.verifying_key().to_bytes(),
            alg: cella_guards::sign::Alg::Ed25519,
            digest,
            nonce: p["nonce"].as_str().unwrap(),
        }
        .verify(&unhex(p["sig"].as_str().unwrap()))
        .unwrap();
        for (k, v) in [
            ("op", json!("expense:expense:approve")),
            ("op", json!("task:task:submit")),
            ("actor", json!("yusuf@lanterne.example")),
            ("device", json!("00")),
            ("scope", json!("elsewhere.example")),
        ] {
            let mut other = ask.clone();
            other[k] = v;
            assert!(
                proof(&other, "expense", "submit", actor, &key).is_err(),
                "{k}"
            );
        }
    }
}
