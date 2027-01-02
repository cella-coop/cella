//! Which e2e scenarios a diff reaches (`cella test e2e --since REV`). A
//! scenario reaches the slices whose packages it imports, itself or through
//! the helpers beside it in `_e2e/`, and those its line `// covers: <slice>
//! …` names; `// covers: all` reaches them all. An import of the shell's
//! source reaches what the scenario calls there ([`CALLS`]): the
//! registry's `reacting`, the slices it reaches and every slice whose `on`
//! hooks a command of theirs, or of those hooks' own feats, as the
//! installed slices declare them ([`shell`]); `source`, `linking`,
//! `queried` and `imported`, the slice owning the collection, the slice,
//! or the slice reading the import's kind its call names by a literal; a
//! type, none. One that takes the registry's whole list of slices, passes
//! one of those a value no literal spells, or calls anything else of the
//! shell's source reaches every slice, its reason naming the line that made
//! it so, unless the scenario walks the slices one at a time, its line
//! `// walks: collections` or `// walks: slices` ([`Walk`]): it reaches each
//! slice its walk takes, and the registry's list, a collection's reads by
//! its name ([`WALKED`]) and a value its walk names are its walk. Under `--since` it walks only the slices the diff reaches,
//! their collections and settings pages ([`walk`]), which the run hands it
//! as `CELLA_E2E_WALK`. A diff reaches a scenario
//! where a slice it touches shares a feat with one the scenario reaches,
//! or where it changes the scenario's own file or a helper the scenario
//! imports, directly or through other helpers; another scenario's file, or
//! a removed one, reaches no other, nor does a removed helper no scenario
//! imports now ([`settled`]). What the whole suite saw each scenario reach
//! adds to this map in a landing gate ([`crate::observed`]). It reaches every scenario where it
//! touches any other file outside a slice's package that a scenario may
//! read, a file in `_e2e/` no scenario imports among them
//! ([tests](../../../../../../_corpus/doc/architecture/sql.md#tests)). The
//! other suites of `cella test --since REV` it picks by the same diff
//! ([`select`]): the slice tests of the slices sharing a feat with one it
//! touches, and the guards', the notary's, the CLI's, the tools' and the
//! pruned tree's where it touches what each reads: a check's tool the
//! tools' alone, `cella check`'s own code and the jurisdiction data the
//! CLI's alone, and a core slice's test that slice's. `cella check --since
//! REV` type-checks by the same diff only the pruned trees of the feats and
//! joints keeping a slice it touches ([`pruned_reached`]), every one where
//! it touches a file outside a slice's package, and none where it touches
//! only what no check of theirs reads.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::process::{Command, Stdio};

use crate::run::{Fail, Result};

/// The feats each slice of an app is made of, by the slice's name: a
/// feat's own and its ancestors', a graft's the feats it joins and those
/// of the node it sits at.
pub type Tree = BTreeMap<String, BTreeSet<String>>;

/// What a scenario reaches, or what a diff touches.
#[derive(Clone, Debug, PartialEq)]
pub enum Reach {
    /// Every slice, and why.
    All(String),
    /// These slices, by name.
    Slices(BTreeSet<String>),
}

/// The slices of the app at `app`, from its `feat.toml`s and its nodes'
/// `grafts/` and `plugins/`, at every depth.
pub fn tree(app: &Path) -> Tree {
    let mut out = Tree::new();
    node(app, &[], &mut out);
    out
}

fn node(dir: &Path, lineage: &[String], out: &mut Tree) {
    for (name, path) in entries(&dir.join("feats")) {
        if !path.join("feat.toml").exists() {
            continue;
        }
        let mut mine = lineage.to_vec();
        mine.push(name.clone());
        out.insert(name, mine.iter().cloned().collect());
        node(&path, &mine, out);
    }
    for (name, _) in entries(&dir.join("grafts"))
        .into_iter()
        .chain(entries(&dir.join("plugins")))
    {
        let feats = joined(&name, lineage);
        out.insert(name, feats);
    }
}

fn entries(dir: &Path) -> Vec<(String, std::path::PathBuf)> {
    let Ok(read) = fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut out: Vec<_> = read
        .flatten()
        .filter(|e| e.path().is_dir())
        .map(|e| (e.file_name().to_string_lossy().into_owned(), e.path()))
        .collect();
    out.sort();
    out
}

/// A graft's feats: those its name joins and its node's lineage.
fn joined(graft: &str, lineage: &[String]) -> BTreeSet<String> {
    graft
        .split('-')
        .map(str::to_owned)
        .chain(lineage.iter().cloned())
        .collect()
}

/// What a scenario reads and reaches.
#[derive(Clone, Debug, PartialEq)]
pub struct Scenario {
    /// The slices it reaches.
    pub reach: Reach,
    /// Its own file and the helpers it imports, directly or through other
    /// helpers, each by its path from the repository's root.
    pub reads: BTreeSet<String>,
    /// What it walks one at a time, by its line `// walks: <what>`.
    pub walks: Option<Walk>,
    /// Whether it is of the smoke set, by its line `// tier: smoke`: what
    /// a diff reaching every scenario runs in their place ([`unsmoked`]).
    pub smoke: bool,
}

/// What a scenario walks one at a time, as `a11y` scans each collection's
/// pages and `denial` reads each slice's schema: under `--since`, only the
/// slices the diff reaches ([`walk`]).
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Walk {
    /// Each collection the slices own and each settings page they serve.
    Collections,
    /// Each slice.
    Slices,
}

/// The scenarios of a run, by the path of each one's file from the
/// repository's root.
pub type Suite = BTreeMap<String, Scenario>;

/// What the installed slices of an app declare that a scenario's calls into
/// the shell's source name, read from each slice's TypeScript.
#[derive(Debug, Default, PartialEq)]
pub struct Shell {
    /// Each collection's owner, by the collection's name.
    pub collections: BTreeMap<String, String>,
    /// Each settings page's server, by the page's name.
    pub settings: BTreeMap<String, String>,
    /// Each import kind's reader, by the kind.
    pub kinds: BTreeMap<String, String>,
    /// The commands each slice's `on` hooks, by the slice's name.
    pub hooks: BTreeMap<String, BTreeSet<String>>,
}

/// What the slices of the app at `app` declare: the keys of each one's
/// `collections`, `settings`, `imports` (but a collection's of that name)
/// and `on`, a command's `<slice>:<noun>:<verb>`.
pub fn shell(app: &Path) -> Shell {
    let mut dirs = BTreeMap::new();
    packages(app, &mut dirs);
    let mut out = Shell::default();
    for (slice, dir) in dirs {
        let mut files = Vec::new();
        sources(&dir, &mut files);
        for file in files {
            let Ok(text) = fs::read_to_string(&file) else {
                continue;
            };
            let held = blocks(&text, "collections");
            let within: Vec<(usize, usize)> = held
                .iter()
                .chain(&blocks(&text, "extends"))
                .map(|b| (b.0, b.1))
                .collect();
            for (_, _, keys) in held {
                for k in keys {
                    out.collections.entry(k).or_insert_with(|| slice.clone());
                }
            }
            for (_, _, keys) in blocks(&text, "settings") {
                for k in keys {
                    out.settings.entry(k).or_insert_with(|| slice.clone());
                }
            }
            for (at, _, keys) in blocks(&text, "imports") {
                if within.iter().any(|&(s, e)| s < at && at < e) {
                    continue;
                }
                for k in keys {
                    out.kinds.entry(k).or_insert_with(|| slice.clone());
                }
            }
            for (_, _, keys) in blocks(&text, "on") {
                for k in keys.into_iter().filter(|k| k.matches(':').count() == 2) {
                    out.hooks.entry(slice.clone()).or_default().insert(k);
                }
            }
        }
    }
    out
}

/// Each slice's package directory, by its name, as [`tree`] finds them.
fn packages(dir: &Path, out: &mut BTreeMap<String, std::path::PathBuf>) {
    for (name, path) in entries(&dir.join("feats")) {
        if !path.join("feat.toml").exists() {
            continue;
        }
        packages(&path, out);
        out.insert(name, path);
    }
    for (name, path) in entries(&dir.join("grafts"))
        .into_iter()
        .chain(entries(&dir.join("plugins")))
    {
        out.insert(name, path);
    }
}

/// A package's own TypeScript: its tests, its SQL, what it builds and the
/// slices nested in it aside.
fn sources(dir: &Path, out: &mut Vec<std::path::PathBuf>) {
    let Ok(read) = fs::read_dir(dir) else {
        return;
    };
    for e in read.flatten() {
        let path = e.path();
        let name = e.file_name().to_string_lossy().into_owned();
        if path.is_dir() {
            let skip = [
                "node_modules",
                "_tests",
                "sql",
                "dist",
                "feats",
                "grafts",
                "plugins",
            ];
            if !skip.contains(&name.as_str()) && !name.starts_with('.') {
                sources(&path, out);
            }
        } else if name.ends_with(".ts") && !name.ends_with(".d.ts") {
            out.push(path);
        }
    }
}

fn ident(c: u8) -> bool {
    c.is_ascii_alphanumeric() || c == b'_' || c == b'$'
}

/// Where the string literal opening at `at` closes.
fn closing(b: &[u8], at: usize) -> usize {
    let q = b[at];
    let mut i = at + 1;
    while i < b.len() && b[i] != q {
        i += if b[i] == b'\\' { 2 } else { 1 };
    }
    i.min(b.len().saturating_sub(1))
}

/// Where the bracket opening at `at` closes, strings and line comments
/// skipped.
fn matching(b: &[u8], at: usize) -> usize {
    let mut depth = 0;
    let mut i = at;
    while i < b.len() {
        match b[i] {
            b'\'' | b'"' | b'`' => i = closing(b, i),
            b'/' if b.get(i + 1) == Some(&b'/') => {
                while i < b.len() && b[i] != b'\n' {
                    i += 1;
                }
            }
            b'{' | b'(' | b'[' => depth += 1,
            b'}' | b')' | b']' => {
                depth -= 1;
                if depth == 0 {
                    return i;
                }
            }
            _ => {}
        }
        i += 1;
    }
    b.len()
}

/// The first non-blank byte from `at`.
fn next(b: &[u8], mut at: usize) -> Option<u8> {
    while at < b.len() && b[at].is_ascii_whitespace() {
        at += 1;
    }
    b.get(at).copied()
}

/// Each object literal `field: { … }` in `text`, by where it starts and
/// ends, with its own keys: a name or a string before a `:`, or a name
/// alone, as `{ invoices }` holds it.
fn blocks(text: &str, field: &str) -> Vec<(usize, usize, Vec<String>)> {
    let b = text.as_bytes();
    let lead = format!("{field}: {{");
    let mut out = Vec::new();
    let mut from = 0;
    while let Some(at) = text[from..].find(&lead) {
        let start = from + at;
        from = start + lead.len();
        if start > 0 && (ident(b[start - 1]) || b[start - 1] == b'.') {
            continue;
        }
        let open = from - 1;
        let end = matching(b, open);
        let mut keys = Vec::new();
        let mut i = open + 1;
        let mut expect = true;
        while i < end {
            let c = b[i];
            if c.is_ascii_whitespace() {
                i += 1;
                continue;
            }
            if c == b'/' && b.get(i + 1) == Some(&b'/') {
                while i < end && b[i] != b'\n' {
                    i += 1;
                }
                continue;
            }
            match c {
                b',' => {
                    expect = true;
                    i += 1;
                }
                b'\'' | b'"' => {
                    let close = closing(b, i);
                    if expect && next(b, close + 1) == Some(b':') {
                        keys.push(text[i + 1..close].to_owned());
                    }
                    expect = false;
                    i = close + 1;
                }
                b'{' | b'(' | b'[' | b'`' => {
                    expect = false;
                    i = if c == b'`' {
                        closing(b, i)
                    } else {
                        matching(b, i)
                    } + 1;
                }
                c if ident(c) => {
                    let mut e = i;
                    while e < end && ident(b[e]) {
                        e += 1;
                    }
                    if expect && matches!(next(b, e), Some(b':' | b',' | b'}')) {
                        keys.push(text[i..e].to_owned());
                    }
                    expect = false;
                    i = e;
                }
                _ => {
                    expect = false;
                    i += 1;
                }
            }
        }
        out.push((start, end, keys));
    }
    out
}

/// The calls of the shell's source a scenario's reach reads, each by the
/// module it is exported from and the argument its call names its slice
/// by; any other name of the shell's source reaches every slice.
pub const CALLS: [(&str, &str, Arg); 6] = [
    ("lib/server/slices.ts", "reacting", Arg::Reacting),
    // The writes due, each run through `reacting` as the scope.
    ("lib/server/due.ts", "sweep", Arg::Reacting),
    ("lib/server/slices.ts", "source", Arg::Collection(0)),
    ("lib/server/slices.ts", "queried", Arg::Slice(0)),
    ("lib/server/calls.ts", "linking", Arg::Collection(1)),
    ("lib/server/feats/import.ts", "imported", Arg::Kind(1)),
];

/// What a scenario walking the slices may take of the shell's source as its
/// walk, each by its module: the registry's list of slices, and the reads
/// of a collection by its name, its columns, look, views, the extensions
/// providing its fields, and its item's and its offers' calls. Any slice
/// they read is one the walk reaches.
pub const WALKED: [(&str, &str); 9] = [
    ("lib/server/slices.ts", "slices"),
    ("lib/slices.ts", "columns"),
    ("lib/slices.ts", "look"),
    ("lib/slices.ts", "views"),
    ("lib/slices.ts", "providing"),
    ("lib/slices.ts", "extending"),
    ("lib/server/calls.ts", "needing"),
    ("lib/server/calls.ts", "item"),
    ("lib/server/calls.ts", "offers"),
];

/// What a call of the shell's source reaches, by the argument naming it.
#[derive(Clone, Copy, Debug, PartialEq)]
pub enum Arg {
    /// The slices the scenario reaches and those hooking their commands.
    Reacting,
    /// The owner of the collection the argument at this place names.
    Collection(usize),
    /// The slice the argument at this place names.
    Slice(usize),
    /// The reader of the import kind the argument at this place names.
    Kind(usize),
}

/// The names an import binds, each as exported and as bound, a type's left
/// out: `None` where it binds the module whole, by a default, a namespace
/// or no name at all.
type Bound = Option<Vec<(String, String)>>;

/// Each module a file imports, with the names it binds and where they
/// stand.
fn imports(text: &str) -> Vec<(String, Bound, (usize, usize))> {
    let mut out = Vec::new();
    for lead in [
        "from '",
        "from \"",
        "import '",
        "import \"",
        "import('",
        "import(\"",
    ] {
        let close = lead.chars().last().unwrap_or('\'');
        let mut from = 0;
        while let Some(at) = text[from..].find(lead) {
            let at = from + at;
            from = at + lead.len();
            let Some(end) = text[from..].find(close) else {
                continue;
            };
            let spec = text[from..from + end].to_owned();
            let (names, span) = if lead.starts_with("from") {
                clause(text, at)
            } else if lead.starts_with("import(") {
                destructured(text, at)
            } else {
                (None, (at, at))
            };
            out.push((spec, names, span));
        }
    }
    out
}

/// The names a static import binds, from its `import` to its `from` at
/// `at`, and where they stand.
fn clause(text: &str, at: usize) -> (Bound, (usize, usize)) {
    let b = text.as_bytes();
    let mut start = None;
    let mut i = at;
    while let Some(found) = text[..i].rfind("import") {
        let before = found == 0 || !ident(b[found - 1]);
        let after = b.get(found + 6).is_some_and(|c| !ident(*c));
        if before && after {
            start = Some(found + 6);
            break;
        }
        i = found;
    }
    let Some(start) = start else {
        return (None, (at, at));
    };
    let words = text[start..at].trim();
    let span = (start, at);
    if let Some(rest) = words.strip_prefix("type ")
        && rest.trim_start().starts_with('{')
    {
        return (Some(Vec::new()), span);
    }
    match words.strip_prefix('{').and_then(|w| w.strip_suffix('}')) {
        Some(inner) => (Some(bound(inner, " as ")), span),
        None => (None, span),
    }
}

/// The names `const { … } = await import(…)` binds, the `import(` at `at`.
fn destructured(text: &str, at: usize) -> (Bound, (usize, usize)) {
    let before = text[..at].trim_end();
    let before = before.strip_suffix("await").unwrap_or(before).trim_end();
    let Some(before) = before.strip_suffix('=') else {
        return (None, (at, at));
    };
    let before = before.trim_end();
    let Some(inner) = before.strip_suffix('}') else {
        return (None, (at, at));
    };
    let Some(open) = inner.rfind('{') else {
        return (None, (at, at));
    };
    (Some(bound(&inner[open + 1..], ":")), (open, at))
}

/// Each `name` or `name <by> local` of a list, a `type` one left out.
fn bound(inner: &str, by: &str) -> Vec<(String, String)> {
    inner
        .split(',')
        .map(str::trim)
        .filter(|n| !n.is_empty() && !n.starts_with("type "))
        .map(|n| match n.split_once(by) {
            Some((name, local)) => (name.trim().to_owned(), local.trim().to_owned()),
            None => (n.to_owned(), n.to_owned()),
        })
        .collect()
}

/// Where `text`'s string literals and comments stand, a template's
/// substitutions with them.
fn quoted(text: &str) -> Vec<(usize, usize)> {
    let b = text.as_bytes();
    let mut out = Vec::new();
    let mut i = 0;
    while i < b.len() {
        let end = match (b[i], b.get(i + 1)) {
            (b'\'' | b'"' | b'`', _) => closing(b, i) + 1,
            (b'/', Some(b'/')) => text[i..].find('\n').map_or(b.len(), |n| i + n),
            (b'/', Some(b'*')) => text[i + 2..].find("*/").map_or(b.len(), |n| i + n + 4),
            _ => {
                i += 1;
                continue;
            }
        };
        out.push((i, end));
        i = end;
    }
    out
}

/// The arguments of each call of `local` in `text`, outside `skip`, the
/// spans of the imports binding it, the strings and the comments; `Err` the
/// line of a use that is not a call.
fn calls(
    text: &str,
    local: &str,
    skip: &[(usize, usize)],
) -> std::result::Result<Vec<(usize, Vec<String>)>, usize> {
    let b = text.as_bytes();
    let mut out = Vec::new();
    let mut from = 0;
    while let Some(at) = text[from..].find(local) {
        let at = from + at;
        let end = at + local.len();
        from = end;
        if (at > 0 && (ident(b[at - 1]) || b[at - 1] == b'.'))
            || b.get(end).is_some_and(|c| ident(*c))
            || skip.iter().any(|&(s, e)| s <= at && at < e)
        {
            continue;
        }
        let line = text[..at].matches('\n').count() + 1;
        let mut i = end;
        while i < b.len() && b[i].is_ascii_whitespace() {
            i += 1;
        }
        // A key of an object literal, not the name bound.
        if b.get(i) == Some(&b':') && b.get(i + 1) != Some(&b':') {
            continue;
        }
        if b.get(i) != Some(&b'(') {
            return Err(line);
        }
        let close = matching(b, i);
        out.push((line, arguments(&text[i + 1..close.min(b.len())])));
    }
    Ok(out)
}

/// A call's arguments, split at its own commas.
fn arguments(inner: &str) -> Vec<String> {
    let b = inner.as_bytes();
    let mut out = Vec::new();
    let mut start = 0;
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'\'' | b'"' | b'`' => i = closing(b, i),
            b'{' | b'(' | b'[' => i = matching(b, i),
            b',' => {
                out.push(inner[start..i].trim().to_owned());
                start = i + 1;
            }
            _ => {}
        }
        i += 1;
    }
    let last = inner[start..].trim();
    if !last.is_empty() {
        out.push(last.to_owned());
    }
    out
}

/// The text a string literal holds, where `arg` is one with no
/// substitution.
fn literal(arg: &str) -> Option<&str> {
    let q = arg.chars().next()?;
    if !['\'', '"', '`'].contains(&q) || arg.len() < 2 || !arg.ends_with(q) {
        return None;
    }
    let inner = &arg[1..arg.len() - 1];
    (!inner.contains(q) && !inner.contains("${")).then_some(inner)
}

/// What a file's imports of the shell's source reach: the slices its calls
/// name, whether it calls `reacting`, or every slice and why.
#[derive(Debug, Default, PartialEq)]
struct Through {
    slices: BTreeSet<String>,
    reacting: bool,
    all: Option<String>,
}

/// What `text`, the file `name`, reaches through the shell's source, the
/// scenario walking `walks`: the registry's list of slices, and a value its
/// walk names, are its walk, and reach nothing more.
fn through(text: &str, name: &str, tree: &Tree, shell: &Shell, walks: Option<Walk>) -> Through {
    let mut out = Through::default();
    let imported = imports(text);
    let skip: Vec<(usize, usize)> = imported.iter().map(|i| i.2).chain(quoted(text)).collect();
    for (spec, names, _) in &imported {
        if !(spec.starts_with("../") || spec.starts_with('#')) {
            continue;
        }
        let Some(names) = names else {
            out.all
                .get_or_insert_with(|| format!("{name} imports the shell's {spec} whole"));
            continue;
        };
        for (export, local) in names {
            if walks.is_some() && WALKED.iter().any(|(m, n)| spec.ends_with(m) && n == export) {
                continue;
            }
            let Some(&(_, _, arg)) = CALLS
                .iter()
                .find(|(m, n, _)| spec.ends_with(m) && n == export)
            else {
                out.all.get_or_insert_with(|| {
                    format!("{name} imports {export} from the shell's {spec}")
                });
                continue;
            };
            let found = match calls(text, local, &skip) {
                Ok(found) => found,
                Err(line) => {
                    out.all.get_or_insert_with(|| {
                        format!("{name}:{line} takes the shell's {export} as a value")
                    });
                    continue;
                }
            };
            let place = match arg {
                Arg::Reacting => {
                    out.reacting = true;
                    continue;
                }
                Arg::Collection(n) | Arg::Slice(n) | Arg::Kind(n) => n,
            };
            let walked = match walks {
                Some(Walk::Slices) => true,
                Some(Walk::Collections) => matches!(arg, Arg::Collection(_)),
                None => false,
            };
            for (line, args) in found {
                let Some(value) = args.get(place).and_then(|a| literal(a)) else {
                    if !walked {
                        out.all.get_or_insert_with(|| {
                            format!(
                                "{name}:{line} passes the shell's {export} a value no literal spells"
                            )
                        });
                    }
                    continue;
                };
                // A name no slice declares is core's, which every diff
                // outside a slice reaches.
                let slice = match arg {
                    Arg::Collection(_) => shell.collections.get(value).cloned(),
                    Arg::Kind(_) => {
                        if tree.contains_key("import") {
                            out.slices.insert("import".to_owned());
                        }
                        shell.kinds.get(value).cloned()
                    }
                    _ => tree.contains_key(value).then(|| value.to_owned()),
                };
                out.slices.extend(slice);
            }
        }
    }
    out
}

/// The slices `slices` reach once every write's reactions run: each slice
/// whose `on` hooks a command of one of them, or of one of their feats,
/// until none is added.
fn reacting(slices: &mut BTreeSet<String>, tree: &Tree, shell: &Shell) {
    loop {
        let owners: BTreeSet<String> = slices
            .iter()
            .flat_map(|s| feats(s, tree).into_iter().chain([s.clone()]))
            .collect();
        let more: Vec<String> = shell
            .hooks
            .iter()
            .filter(|(h, ops)| {
                !slices.contains(*h)
                    && ops
                        .iter()
                        .any(|op| owners.contains(op.split(':').next().unwrap_or(op)))
            })
            .map(|(h, _)| h.clone())
            .collect();
        if more.is_empty() {
            return;
        }
        slices.extend(more);
    }
}

/// What the scenario `file` reads and reaches, its helpers read from the
/// directory it sits in, each path taken from `root`.
pub fn scenario(root: &Path, file: &Path, tree: &Tree, shell: &Shell) -> Result<Scenario> {
    let dir = file.parent().unwrap_or(Path::new("."));
    let own =
        fs::read_to_string(file).map_err(|e| Fail::new(format!("{}: {e}", file.display())))?;
    let walks = match own.lines().find_map(|l| l.strip_prefix("// walks: ")) {
        None => None,
        Some("collections") => Some(Walk::Collections),
        Some("slices") => Some(Walk::Slices),
        Some(other) => {
            return Err(Fail::new(format!(
                "{}: walks {other}, neither collections nor slices",
                file.display()
            )));
        }
    };
    let smoke = match own.lines().find_map(|l| l.strip_prefix("// tier: ")) {
        None => false,
        Some("smoke") => true,
        Some(other) => {
            return Err(Fail::new(format!(
                "{}: tier {other}, and smoke is the only tier",
                file.display()
            )));
        }
    };
    // What its walk takes, each slice one at a time.
    let mut slices: BTreeSet<String> = match walks {
        None => BTreeSet::new(),
        Some(Walk::Collections) => shell
            .collections
            .values()
            .chain(shell.settings.values())
            .filter(|s| tree.contains_key(*s))
            .cloned()
            .collect(),
        Some(Walk::Slices) => tree.keys().cloned().collect(),
    };
    let mut all = None;
    let mut react = false;
    let mut seen = BTreeSet::new();
    let mut todo = vec![file.to_path_buf()];
    while let Some(next) = todo.pop() {
        if !seen.insert(next.clone()) {
            continue;
        }
        let text =
            fs::read_to_string(&next).map_err(|e| Fail::new(format!("{}: {e}", next.display())))?;
        if next == file
            && let Some(line) = text.lines().find_map(|l| l.strip_prefix("// covers: "))
        {
            for name in line.split_whitespace() {
                if name == "all" {
                    all.get_or_insert_with(|| "its covers line says all".to_owned());
                    continue;
                }
                // The core's alone, which every diff outside a slice reaches.
                if name == "core" {
                    continue;
                }
                if !tree.contains_key(name) {
                    return Err(Fail::new(format!(
                        "{}: covers {name}, a slice the tree lacks",
                        file.display()
                    )));
                }
                slices.insert(name.to_owned());
            }
        }
        for spec in specs(&text) {
            if let Some(helper) = spec.strip_prefix("./") {
                todo.push(dir.join(helper));
            } else if let Some(slice) = package(&spec, tree) {
                slices.insert(slice);
            }
        }
        let name = next.file_name().unwrap_or_default().to_string_lossy();
        let shelled = through(&text, &name, tree, shell, walks);
        slices.extend(shelled.slices);
        react |= shelled.reacting;
        if let Some(why) = shelled.all {
            all.get_or_insert(why);
        }
    }
    // Every file it reads, whatever it reaches, since a helper it imports
    // reaches it wherever the diff changes that helper.
    let reads = seen.iter().map(|p| rel(root, p)).collect();
    if react {
        reacting(&mut slices, tree, shell);
    }
    let reach = match all {
        Some(why) => Reach::All(why),
        None => Reach::Slices(slices),
    };
    Ok(Scenario {
        reach,
        reads,
        walks,
        smoke,
    })
}

/// A file's path from the repository's root, as the diff names it.
pub fn rel(root: &Path, file: &Path) -> String {
    file.strip_prefix(root)
        .unwrap_or(file)
        .to_string_lossy()
        .into_owned()
}

/// Every module a file imports, statically or by `import()`.
fn specs(text: &str) -> Vec<String> {
    imports(text).into_iter().map(|(spec, _, _)| spec).collect()
}

/// The slice a workspace package is, by its name: `@cella/<app>-graft-<g>`
/// a graft, `@cella/<app>-<f>` a feat the tree holds; a core package is
/// none.
fn package(spec: &str, tree: &Tree) -> Option<String> {
    let name = spec.strip_prefix("@cella/")?.split('/').next()?;
    let (_, rest) = name.split_once('-')?;
    let slice = rest.strip_prefix("graft-").unwrap_or(rest);
    tree.contains_key(slice).then(|| slice.to_owned())
}

/// What a file the diff touches reaches, by its path from the repository's
/// root: a slice's package that slice, and a file in a core slice's
/// `_tests/` that core slice ([`core_tested`]); a file no scenario reads,
/// a markdown doc, the records, the research, the agents' settings, the
/// site, the diagrams, the docs shell, a tool only a check runs, a tools'
/// test, `cella check`'s own code ([`checking`]), the jurisdiction data
/// ([`jurisdiction`]), a file in an app's `_e2e/`, which only the e2e
/// reads and [`reaches`] judges by what imports it, and a file the map
/// does not place ([`mapped`]), none; every other file, the global ones
/// [`mapped`] names, such as the app's core, the shell, the CLI, the
/// notary, the fixtures, the other tools, a manifest, a lockfile or the
/// flake, every slice.
pub fn touched(rel: &str) -> Reach {
    if unread(rel) || checked(rel) || checking(rel) || jurisdiction(rel) || in_e2e(rel) {
        return Reach::Slices(BTreeSet::new());
    }
    if let Some(slice) = core_tested(rel) {
        return Reach::Slices([slice].into());
    }
    let parts: Vec<&str> = rel.split('/').collect();
    let mut lineage = Vec::new();
    let mut i = 2;
    if parts.len() > 3 && parts[0] == "apps" {
        while i + 2 < parts.len() {
            match parts[i] {
                "feats" => {
                    lineage.push(parts[i + 1].to_owned());
                    i += 2;
                }
                "grafts" | "plugins" => {
                    return Reach::Slices([parts[i + 1].to_owned()].into());
                }
                _ => break,
            }
        }
    }
    match lineage.last() {
        Some(feat) => Reach::Slices([feat.clone()].into()),
        None if mapped(rel) => Reach::All(format!("{rel} is outside a slice's package")),
        None => Reach::Slices(BTreeSet::new()),
    }
}

/// Whether the map places a file outside every slice's package: each such
/// file is global, read by most suites and scenarios, and reaches every
/// slice. The global files are an app's core (its libraries, feats,
/// grafts, shells and the notary), its fixtures and its root files
/// (`app.toml`, the contracts' fingerprints), the tools, the brand the
/// shell's styles import, the workspace's manifests and lockfiles (cargo's
/// and pnpm's), the root `tsconfig.json`, and the flake with `nix/`. A
/// file it does not place, such as the forge's flows, `corpus.toml`, the
/// secrets or a new top-level folder, reaches nothing in a landing gate,
/// and a run names it as unmapped ([`Selection::unmapped`]), so the map
/// can be taught it: the whole suite after merge, which runs every suite
/// whatever the diff, tries it (the operator, 1 Jan 2027: "CD runs the
/// whole suite, that is our backstop").
pub fn mapped(rel: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    let global = [
        "Cargo.toml",
        "Cargo.lock",
        "flake.nix",
        "flake.lock",
        "package.json",
        "pnpm-lock.yaml",
        "pnpm-workspace.yaml",
        "tsconfig.json",
    ];
    global.contains(&rel)
        || matches!(parts[0], "tools" | "nix") && parts.len() > 1
        || rel.starts_with("packages/brand/")
        || parts.len() > 2 && parts[0] == "apps" && !unread(rel)
}

/// A file no test reads: a markdown doc, the records, the research, the
/// agents' settings, the site, the diagrams or the docs shell.
pub fn unread(rel: &str) -> bool {
    let first = rel.split('/').next().unwrap_or(rel);
    rel.ends_with(".md")
        || ["_corpus", "research", ".claude"].contains(&first)
        || rel.starts_with("apps/site/")
        || rel.starts_with("packages/diagrams/")
        || rel.starts_with("apps/docs/")
}

/// The tools only a check runs, which `cella check` judges the tree by:
/// the feat check and the rule modules beside it in [`RULES`], the
/// fixture, public, flows, brand and cites checks, and every module only
/// they import, such as the plural calls' (`tools/calls.mjs`), the forms'
/// and the shared SQL model's (`tools/sql.mjs`). A test holds the list
/// true: no module but these and the tools' tests imports one, and no
/// command of the CLI's but `cella check` runs one
/// (`a_check_s_tool_is_read_by_the_checks_alone`).
const CHECKS: [&str; 30] = [
    "tools/attachments.mjs",
    "tools/brand.mjs",
    "tools/calls.mjs",
    "tools/cites.mjs",
    "tools/currency.mjs",
    "tools/events.mjs",
    "tools/faces.mjs",
    "tools/feat-check.mjs",
    "tools/fields.mjs",
    "tools/fixture-check.mjs",
    "tools/floats.mjs",
    "tools/flows.mjs",
    "tools/forms.mjs",
    "tools/guarded.mjs",
    "tools/guards.mjs",
    "tools/legal.mjs",
    "tools/linking.mjs",
    "tools/names.mjs",
    "tools/powers.mjs",
    "tools/public.mjs",
    "tools/reasons.mjs",
    "tools/rules.mjs",
    "tools/specs.mjs",
    "tools/sql-check.mjs",
    "tools/sql.mjs",
    "tools/states.mjs",
    "tools/tabs.mjs",
    "tools/ui-check.mjs",
    "tools/whose.mjs",
    "tools/writes.mjs",
];

/// The feat check's rule modules, each a module its runner calls.
const RULES: &str = "tools/feat-check/";

/// A tool only a check runs, or a tools' test: what the tools' tests read
/// and no other suite does.
fn checked(rel: &str) -> bool {
    CHECKS.contains(&rel) || rel.starts_with(RULES) || rel.starts_with("tools/_tests/")
}

/// `cella check`'s own code, which only it and the release running it
/// read, and only the CLI's tests build: the check's steps and its lock
/// check.
const CHECKING: [&str; 2] = [
    "apps/org/core/shells/cli/src/check.rs",
    "apps/org/core/shells/cli/src/pnpm.rs",
];

/// Whether a file is `cella check`'s own code.
fn checking(rel: &str) -> bool {
    CHECKING.contains(&rel)
}

/// Whether a file is an app's jurisdiction data,
/// `apps/<app>/core/notary/jurisdiction-data.json`, which `cella migrate`
/// writes into each database it migrates. Each slice's row in it is made
/// from that slice's own `models/jurisdictions/`, so a diff changing a row
/// touches the slice too, and `cella check registry` refuses a file they
/// do not make; what the file itself reaches is the CLI's tests, which
/// migrate the tree. A pruned tree makes its own.
fn jurisdiction(rel: &str) -> bool {
    in_core(rel, "notary") && rel.ends_with("/core/notary/jurisdiction-data.json")
}

/// The core slice a file in its `_tests/` tests, as `cella test slice` names
/// it: a core feat's or a core graft's, `core/feats/<feat>/_tests/` or
/// `core/grafts/<graft>/_tests/`, a core library's, `core/libs/<lib>/ts/_tests/`,
/// or a shell's but the web shell's, `core/shells/<shell>/_tests/`. No
/// other suite reads such a file, and no test of another slice imports it.
fn core_tested(rel: &str) -> Option<String> {
    let parts: Vec<&str> = rel.split('/').collect();
    if parts.len() < 6 || parts[0] != "apps" || parts[2] != "core" {
        return None;
    }
    let (slice, tests) = match parts[3] {
        "feats" | "grafts" => (parts[4], 5),
        "libs" if parts[5] == "ts" => (parts[4], 6),
        "shells" if parts[4] != "web" => (parts[4], 5),
        _ => return None,
    };
    (parts.len() > tests + 1 && parts[tests] == "_tests").then(|| slice.to_owned())
}

/// Whether a file is in the core directory `dir` of an app,
/// `apps/<app>/core/<dir>/`, `dir` one folder or more, `libs/guards`.
fn in_core(rel: &str, dir: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    let dir: Vec<&str> = dir.split('/').collect();
    parts.len() > 3 + dir.len()
        && parts[0] == "apps"
        && parts[2] == "core"
        && parts[3..3 + dir.len()] == dir[..]
}

/// A suite of `cella test` a diff reaches by its files, the slice tests
/// and the e2e aside, which it reaches by its slices.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Part {
    Guards,
    /// The CLI's tests but its seed stories.
    Cli,
    /// The CLI's seed stories, `tests/seed_story.rs`: each seeds Lanterne
    /// with a story through `tools/seed.mjs`, nearly all of the CLI's time.
    Stories,
    Notary,
    Tools,
    Pruned,
}

impl Part {
    /// Every part, in the order `cella test` runs them.
    pub const ALL: [Part; 6] = [
        Part::Guards,
        Part::Cli,
        Part::Stories,
        Part::Notary,
        Part::Tools,
        Part::Pruned,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Part::Guards => "guards",
            Part::Cli => "cli",
            Part::Stories => "stories",
            Part::Notary => "notary",
            Part::Tools => "tools",
            Part::Pruned => "pruned",
        }
    }
}

/// The parts a file the diff touches reaches, by what each part reads:
/// the workspace's cargo manifest or lockfile, the flake, `nix/` or the
/// guards' crate, which every part builds on, all of them; the notary or a
/// Rust library of core every part but the guards'; the device's signer,
/// whose canonical JSON the guards' tests hold byte for byte against the
/// crate's, the guards' beside what the CLI reaches; what the seed stories
/// run, the CLI's and the analytics shell's crates, the fixtures, the
/// tools and pnpm's manifest and lockfile, the CLI's tests, the stories,
/// the tools' and the pruned tree's; a tool only a check runs or a tools'
/// test the tools' alone; `cella check`'s own code and the jurisdiction
/// data the CLI's alone; a file in an app's `_e2e/` the CLI's, whose reach
/// tests read the org's scenarios, and the tools', which read its browser
/// helper; any other global file ([`mapped`]), the rest of core, the
/// shell, the brand, an app's root files, the CLI's tests, the tools' and
/// the pruned tree's, which is core alone; a slice's file, a core slice's
/// test, a file no test reads and a file the map does not place none.
pub fn parts(rel: &str) -> BTreeSet<Part> {
    use Part::{Cli, Guards, Notary, Pruned, Stories, Tools};
    if unread(rel) {
        return BTreeSet::new();
    }
    if checked(rel) {
        return [Tools].into();
    }
    if checking(rel) || jurisdiction(rel) {
        return [Cli].into();
    }
    if in_e2e(rel) {
        return [Cli, Tools].into();
    }
    let built_on = ["Cargo.toml", "Cargo.lock", "flake.nix", "flake.lock"].contains(&rel)
        || rel.starts_with("nix/")
        || in_core(rel, "libs/guards");
    if built_on {
        return Part::ALL.into();
    }
    if !matches!(touched(rel), Reach::All(_)) {
        return BTreeSet::new();
    }
    let rust_lib = {
        let p: Vec<&str> = rel.split('/').collect();
        p.len() > 6 && p[2] == "core" && p[3] == "libs" && p[5] == "rs"
    };
    if in_core(rel, "notary") || rust_lib {
        return [Cli, Stories, Notary, Tools, Pruned].into();
    }
    if in_core(rel, "libs/sign") {
        return [Guards, Cli, Stories, Tools, Pruned].into();
    }
    let seeding = in_core(rel, "shells/cli")
        || in_core(rel, "shells/analytics")
        || rel.split('/').nth(2) == Some("fixtures")
        || rel.starts_with("tools/")
        || ["package.json", "pnpm-lock.yaml", "pnpm-workspace.yaml"].contains(&rel);
    if seeding {
        return [Cli, Stories, Tools, Pruned].into();
    }
    [Cli, Tools, Pruned].into()
}

/// Whether cargo reads a file: a Rust source, a cargo manifest or
/// lockfile, the flake or `nix/`, or any file in a crate's folder, one
/// holding a `Cargo.toml` below the workspace's root, as the notary's SQL
/// scripts are; a markdown doc in one is none. A diff touching none of
/// them leaves `cella check`'s cargo check and clippy out under `--since`.
pub fn rusty(root: &Path, rel: &str) -> bool {
    let name = rel.rsplit('/').next().unwrap_or(rel);
    if unread(rel) {
        return false;
    }
    if rel.ends_with(".rs")
        || ["Cargo.toml", "Cargo.lock", "flake.nix", "flake.lock"].contains(&name)
        || rel.starts_with("nix/")
    {
        return true;
    }
    Path::new(rel)
        .ancestors()
        .skip(1)
        .filter(|d| !d.as_os_str().is_empty())
        .any(|d| root.join(d).join("Cargo.toml").is_file())
}

/// What a diff reaches of `cella test` but its e2e, which [`reaches`]
/// judges scenario by scenario.
#[derive(Debug, PartialEq)]
pub struct Selection {
    /// Each part it reaches, by the first file reaching it.
    pub parts: BTreeMap<Part, String>,
    /// The slices it touches, or every one and why.
    pub slices: Reach,
    /// Each file the map does not place ([`mapped`]), which reaches nothing
    /// and which a run names, so the map can be taught it.
    pub unmapped: Vec<String>,
}

/// The files of a diff the map does not place ([`mapped`]): neither a
/// slice's nor a global file nor one no test reads.
pub fn unmapped(files: &[String]) -> Vec<String> {
    files
        .iter()
        .filter(|f| !unread(f) && !mapped(f))
        .cloned()
        .collect()
}

/// What a file neither the map nor the whole suite's record places is,
/// which a landing gate runs nothing for and says at its end: inert, a
/// doc or an asset no code runs, or a coverage gap, code or configuration
/// no scenario tests.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Unmapped {
    Gap,
    Inert,
}

/// The extensions of a doc or an asset: text, images, fonts and PDFs.
const INERT: [&str; 20] = [
    "md", "txt", "rst", "adoc", "png", "jpg", "jpeg", "gif", "svg", "webp", "avif", "ico", "bmp",
    "woff", "woff2", "ttf", "otf", "eot", "pdf", "csv",
];

/// The names of a project's plain-text notes, read by people alone,
/// where they carry no extension; with one, its extension says.
const NOTES: [&str; 7] = [
    "LICENSE",
    "LICENCE",
    "COPYING",
    "NOTICE",
    "AUTHORS",
    "README",
    "CHANGELOG",
];

impl Unmapped {
    /// What the file is, by its name: inert where it is a doc or an asset,
    /// a gap otherwise.
    pub fn of(rel: &str) -> Self {
        let name = rel.rsplit('/').next().unwrap_or(rel);
        let (stem, ext) = name.split_once('.').unwrap_or((name, ""));
        let ext = ext.rsplit('.').next().unwrap_or(ext).to_ascii_lowercase();
        if INERT.contains(&ext.as_str())
            || ext.is_empty() && NOTES.contains(&stem.to_ascii_uppercase().as_str())
        {
            Self::Inert
        } else {
            Self::Gap
        }
    }

    /// Its word in a run's lines.
    pub fn word(self) -> &'static str {
        match self {
            Self::Gap => "gap",
            Self::Inert => "inert",
        }
    }

    /// Why the gate runs nothing for it.
    pub fn why(self) -> &'static str {
        match self {
            Self::Gap => {
                "code or configuration no scenario tests: neither the map nor the record places it, so no suite runs for it before merge; the whole suite after merge tries it"
            }
            Self::Inert => "a doc or an asset no code runs: nothing needs to run for it",
        }
    }
}

/// What the diff's files reach: the parts, by [`parts`], and the slices,
/// by [`touched`], every one where any file reaches them all.
pub fn select(files: &[String]) -> Selection {
    let mut chosen = Selection {
        parts: BTreeMap::new(),
        slices: Reach::Slices(BTreeSet::new()),
        unmapped: unmapped(files),
    };
    for file in files {
        for part in parts(file) {
            chosen.parts.entry(part).or_insert_with(|| file.clone());
        }
        match (&mut chosen.slices, touched(file)) {
            (Reach::All(_), _) => {}
            (_, Reach::All(why)) => chosen.slices = Reach::All(why),
            (Reach::Slices(mine), Reach::Slices(s)) => mine.extend(s),
        }
    }
    chosen
}

/// Whether the slices a diff touches reach the slice tests of `slice`:
/// `Ok` its reason to run, `Err` its reason to be left out. It runs where
/// it shares a feat with a slice the diff touches, as a graft shares the
/// feats it joins and a nested feat its parent, and where the diff
/// touches every slice.
pub fn slice_reached(
    slice: &str,
    touched_slices: &Reach,
    tree: &Tree,
) -> std::result::Result<String, String> {
    let touched_slices = match touched_slices {
        Reach::All(why) => return Ok(why.clone()),
        Reach::Slices(s) => s,
    };
    let mine = feats(slice, tree);
    for t in touched_slices {
        if !feats(t, tree).is_disjoint(&mine) {
            return Ok(if t == slice {
                "the diff touches it".into()
            } else {
                format!("it shares a feat with {t}")
            });
        }
    }
    Err("the diff touches no slice sharing a feat with it".into())
}

/// Whether the slices a diff touches reach the pruned tree kept for
/// `slice` (`tools/prune.mjs --keep`), which `cella check --since`
/// type-checks: `Ok` its reason to be checked, `Err` its reason to be left
/// out. A feat's tree keeps that feat alone; a joint's keeps the joint, the
/// feats its name joins and every graft and plugin joining some of them;
/// so a tree keeps each slice whose name's feats are all among its own,
/// and is checked where the diff touches one of them, or every slice.
pub fn pruned_reached(slice: &str, touched_slices: &Reach) -> std::result::Result<String, String> {
    let touched_slices = match touched_slices {
        Reach::All(why) => return Ok(why.clone()),
        Reach::Slices(s) => s,
    };
    let mine = joined(slice, &[]);
    for t in touched_slices {
        if joined(t, &[]).is_subset(&mine) {
            return Ok(if t == slice {
                "the diff touches it".into()
            } else {
                format!("its tree keeps {t}, which the diff touches")
            });
        }
    }
    Err("its tree keeps no slice the diff touches".into())
}

/// The feats a slice the diff touches is made of: the tree's where it
/// holds it, else, for a slice the diff removes, its name's.
pub fn feats(slice: &str, tree: &Tree) -> BTreeSet<String> {
    tree.get(slice)
        .cloned()
        .unwrap_or_else(|| joined(slice, &[]))
}

/// What the diff from `rev` to the commit checked out touches, from where
/// they part (`REV...HEAD`), so a main that moved since adds nothing.
pub fn diff(root: &Path, rev: &str) -> Result<Vec<String>> {
    let out = Command::new("git")
        .current_dir(root)
        .args([
            "diff",
            "--name-only",
            "--no-renames",
            &format!("{rev}...HEAD"),
        ])
        .stderr(Stdio::inherit())
        .output()
        .map_err(|e| Fail::new(format!("git: {e}")))?;
    if !out.status.success() {
        return Err(Fail::new(format!("git diff {rev}...HEAD failed")));
    }
    Ok(String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::to_owned)
        .collect())
}

/// Whether a file is in an app's `_e2e/`, a markdown doc aside.
pub fn in_e2e(rel: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    parts.len() >= 7
        && parts[0] == "apps"
        && parts[2..6] == ["core", "shells", "web", "_e2e"]
        && !rel.ends_with(".md")
}

/// Whether the diff's files reach the scenario `me` of `suite`: `Ok` its
/// reason to run, `Err` its reason to be left out. A file in `_e2e/` reaches
/// the scenarios reading it: a scenario's own file that scenario alone, a
/// helper those importing it; another scenario's file, or one removed,
/// none; and one no scenario reads, every one, since what reads it is
/// outside the scenarios.
pub fn reaches(
    files: &[String],
    me: &str,
    suite: &Suite,
    tree: &Tree,
) -> std::result::Result<String, String> {
    let scenario = suite
        .get(me)
        .ok_or_else(|| format!("{me} is not a scenario of the run"))?;
    let mut touched_slices = BTreeSet::new();
    for file in files {
        if in_e2e(file) {
            if file == me {
                return Ok("its own file changed".into());
            }
            if scenario.reads.contains(file) {
                let name = file.rsplit('/').next().unwrap_or(file);
                return Ok(format!("it imports {name}, which changed"));
            }
            let read = suite.values().any(|s| s.reads.contains(file));
            if read || file.ends_with(".test.ts") {
                continue;
            }
            return Ok(format!("{file} is in _e2e/ and no scenario imports it"));
        }
        match touched(file) {
            Reach::All(why) => return Ok(why),
            Reach::Slices(s) => touched_slices.extend(s),
        }
    }
    if touched_slices.is_empty() {
        return Err("the diff touches no slice, nor its file or a helper it imports".into());
    }
    let mine = match &scenario.reach {
        Reach::All(why) => return Ok(why.clone()),
        Reach::Slices(s) => s,
    };
    for t in &touched_slices {
        let theirs = feats(t, tree);
        if let Some(s) = mine.iter().find(|s| !feats(s, tree).is_disjoint(&theirs)) {
            return Ok(if s == t {
                format!("it reaches {t}")
            } else {
                format!("it reaches {s}, which shares a feat with {t}")
            });
        }
    }
    let names: Vec<&str> = mine.iter().map(String::as_str).collect();
    Err(if names.is_empty() {
        "it reaches no slice".into()
    } else {
        format!("the diff reaches none of {}", names.join(", "))
    })
}

/// The diff's files a landing gate judges the scenarios by, and those it
/// sets aside: a file in `_e2e/` but a scenario's own that the diff
/// removes, `exists` saying it is gone, and that no scenario reads now.
/// Each file that imported it changed with it to import it no more, and
/// reaches its scenarios by its own change, as a rename's new path reaches
/// those importing it; so the removed path reaches none, where the map
/// would read it as a file no scenario imports and reach every one.
pub fn settled(
    files: &[String],
    suite: &Suite,
    exists: impl Fn(&str) -> bool,
) -> (Vec<String>, Vec<String>) {
    files.iter().cloned().partition(|f| {
        !in_e2e(f)
            || f.ends_with(".test.ts")
            || exists(f)
            || suite.values().any(|s| s.reads.contains(f))
    })
}

/// The scenarios of `suite` a diff reaching every one runs in their place:
/// the smoke set, and each scenario whose own file the diff changes, which
/// the smoke set alone would leave untried until after merge.
pub fn smoked(files: &[String], suite: &Suite) -> BTreeSet<String> {
    suite
        .iter()
        .filter(|(me, s)| s.smoke || files.contains(me))
        .map(|(me, _)| me.clone())
        .collect()
}

/// The feats of `tree` no scenario of the smoke set in `suite` reaches by
/// name: each a diff touching that feat alone would reach, as [`reaches`]
/// judges it, by none of the smoke set's slices. A scenario reaching every
/// slice by its covers line or the registry's whole list names no feat, and
/// counts for none.
pub fn unsmoked(suite: &Suite, tree: &Tree) -> Vec<String> {
    tree.iter()
        .filter(|(name, own)| own.contains(*name))
        .filter(|(name, _)| {
            let theirs = feats(name, tree);
            !suite.values().filter(|s| s.smoke).any(|s| match &s.reach {
                Reach::All(_) => false,
                Reach::Slices(mine) => mine.iter().any(|m| !feats(m, tree).is_disjoint(&theirs)),
            })
        })
        .map(|(name, _)| name.clone())
        .collect()
}

/// What a walking scenario walks under `--since`, as `CELLA_E2E_WALK` hands
/// it to `_e2e/walk.ts`: the slices of its walk the diff reaches, and their
/// collections and settings pages.
#[derive(Debug, Default, PartialEq)]
pub struct Walked {
    pub slices: BTreeSet<String>,
    pub collections: BTreeSet<String>,
    pub settings: BTreeSet<String>,
}

impl Walked {
    /// As the scenario reads it, one JSON object.
    pub fn json(&self) -> String {
        let list = |names: &BTreeSet<String>| {
            let quoted: Vec<String> = names
                .iter()
                .map(|n| format!("\"{}\"", n.replace('\\', "\\\\").replace('"', "\\\"")))
                .collect();
            format!("[{}]", quoted.join(","))
        };
        format!(
            "{{\"slices\":{},\"collections\":{},\"settings\":{}}}",
            list(&self.slices),
            list(&self.collections),
            list(&self.settings)
        )
    }
}

/// What the scenario `me` of `suite` walks of the diff's files, where it
/// walks: only the slices sharing a feat with a slice the diff touches, of
/// those its walk takes, and their collections and settings pages; `None`
/// where it walks whole, since it walks nothing, or the diff changes its
/// own file, a helper it imports, a file in `_e2e/` no scenario imports or
/// any file outside a slice's package.
pub fn walk(
    files: &[String],
    me: &str,
    suite: &Suite,
    tree: &Tree,
    shell: &Shell,
) -> Option<Walked> {
    let scenario = suite.get(me)?;
    scenario.walks?;
    let mut touched_slices = BTreeSet::new();
    for file in files {
        if in_e2e(file) {
            let read = suite.values().any(|s| s.reads.contains(file));
            if scenario.reads.contains(file) || !(read || file.ends_with(".test.ts")) {
                return None;
            }
            continue;
        }
        match touched(file) {
            Reach::All(_) => return None,
            Reach::Slices(s) => touched_slices.extend(s),
        }
    }
    let reached: BTreeSet<String> = touched_slices
        .iter()
        .flat_map(|t| {
            let theirs = feats(t, tree);
            tree.iter()
                .filter(move |(_, f)| !f.is_disjoint(&theirs))
                .map(|(s, _)| s.clone())
        })
        .collect();
    let within = |owner: &String| reached.contains(owner);
    Some(Walked {
        collections: (shell.collections.iter())
            .filter(|(_, o)| within(o))
            .map(|(c, _)| c.clone())
            .collect(),
        settings: (shell.settings.iter())
            .filter(|(_, o)| within(o))
            .map(|(p, _)| p.clone())
            .collect(),
        slices: reached,
    })
}

#[cfg(test)]
mod tests {
    use super::{
        Bound, Part, Reach, Scenario, Shell, Suite, Tree, Unmapped, blocks, imports, joined,
        mapped, package, parts, pruned_reached, reaches, reacting, rusty, select, settled,
        slice_reached, smoked, specs, through, touched, unmapped, unsmoked,
    };
    use std::collections::BTreeSet;
    use std::path::Path;

    fn tree() -> Tree {
        let mut t = Tree::new();
        for f in ["motion", "membership", "contact", "invoice"] {
            t.insert(f.into(), [f.to_owned()].into());
        }
        for g in ["membership-motion", "contact-invoice"] {
            t.insert(g.into(), joined(g, &[]));
        }
        t
    }

    fn slices(names: &[&str]) -> Reach {
        Reach::Slices(names.iter().map(|n| (*n).to_owned()).collect())
    }

    #[test]
    fn a_file_touches_the_slice_whose_package_holds_it() {
        assert_eq!(
            touched("apps/org/feats/contact/server/drivers/pg/contact.sql"),
            slices(&["contact"])
        );
        assert_eq!(
            touched("apps/org/grafts/contact-invoice/server/api/x.ts"),
            slices(&["contact-invoice"])
        );
        assert_eq!(
            touched("apps/org/feats/party/feats/membership/shared/x.ts"),
            slices(&["membership"])
        );
        assert_eq!(
            touched("apps/org/feats/party/grafts/a-b/server/drivers/pg/x.sql"),
            slices(&["a-b"])
        );
        assert_eq!(
            touched("apps/org/plugins/task-event/ts/src/index.ts"),
            slices(&["task-event"])
        );
        assert_eq!(
            touched("apps/org/feats/party/plugins/a-b/ts/x.ts"),
            slices(&["a-b"])
        );
    }

    #[test]
    fn a_file_outside_a_slice_touches_every_one_and_a_doc_none() {
        for f in [
            "apps/org/core/feats/circle/server/drivers/pg/circle.sql",
            "apps/org/core/grafts/circle-policy/server/drivers/pg/x.sql",
            "apps/org/core/shells/web/src/lib/server/slices.ts",
            "apps/org/fixtures/lanterne/motion.toml",
            "apps/org/core/shells/cli/src/test.rs",
            "apps/org/core/shells/cli/src/reach.rs",
            "apps/org/core/notary/jurisdiction.json",
            "apps/org/core/feats/circle/shared/models/_tests.ts",
            "apps/org/core/shells/web/_tests/x.test.ts",
            "tools/seed.mjs",
            "tools/migrate.mjs",
            "tools/registry.mjs",
            "tools/owned.mjs",
            "tools/layers.mjs",
            "pnpm-lock.yaml",
            "Cargo.lock",
            "flake.nix",
            "packages/brand/house.json",
        ] {
            assert!(matches!(touched(f), Reach::All(_)), "{f}");
        }
        for f in [
            "_corpus/doc/architecture.md",
            "apps/org/core/feats/circle/index.md",
            "apps/site/src/pages/index.astro",
            "packages/diagrams/src/x.ts",
            "apps/docs/src/content/docs/books/index.md",
            "apps/docs/astro.config.mjs",
            "tools/feat-check.mjs",
            "tools/feat-check/compiled.mjs",
            "tools/calls.mjs",
            "tools/sql.mjs",
            "tools/sql-check.mjs",
            "tools/ui-check.mjs",
            "tools/writes.mjs",
            "tools/_tests/writes.test.mjs",
            "apps/org/core/shells/cli/src/check.rs",
            "apps/org/core/shells/cli/src/pnpm.rs",
            "apps/org/core/notary/jurisdiction-data.json",
            "apps/org/core/shells/web/_e2e/lanterne.ts",
            "apps/org/core/shells/web/_e2e/contacts.test.ts",
        ] {
            assert_eq!(touched(f), slices(&[]), "{f}");
        }
        for (f, slice) in [
            (
                "apps/org/core/feats/circle/_tests/circles.test.ts",
                "circle",
            ),
            (
                "apps/org/core/grafts/circle-person/_tests/holder.test.ts",
                "circle-person",
            ),
            ("apps/org/core/libs/ui/ts/_tests/lanes.test.ts", "ui"),
            ("apps/org/core/shells/mcp/_tests/rpc.test.ts", "mcp"),
        ] {
            assert_eq!(touched(f), slices(&[slice]), "{f}");
        }
    }

    fn reached(f: &str) -> Vec<Part> {
        parts(f).into_iter().collect()
    }

    /// Each suite but the slice tests and the e2e is reached by the files
    /// it reads: a slice's file and a core slice's test reach none, a
    /// check's tool and a tools' test the tools' alone, `cella check`'s
    /// own code and the jurisdiction data the CLI's alone, a scenario's
    /// file or helper the CLI's and the tools', the notary and a Rust
    /// library every one but the guards', the device's signer the guards'
    /// too, what seeds the stories too, the guards' crate, the flake and
    /// the workspace's manifest every one, and the rest of core the CLI's,
    /// the tools' and the pruned tree's.
    #[test]
    fn a_file_reaches_the_suites_that_read_it() {
        use Part::{Cli, Guards, Notary, Pruned, Stories, Tools};
        for f in [
            "apps/org/feats/contact/server/drivers/pg/contact.sql",
            "apps/org/grafts/contact-invoice/server/api/x.ts",
            "apps/org/feats/contact/_tests/contact.test.ts",
            "apps/org/core/feats/circle/_tests/circles.test.ts",
            "apps/org/core/libs/ui/ts/_tests/lanes.test.ts",
            "_corpus/doc/architecture.md",
            "apps/org/core/notary/index.md",
            "apps/site/src/pages/index.astro",
            "apps/docs/astro.config.mjs",
        ] {
            assert_eq!(reached(f), [], "{f}");
        }
        for f in [
            "tools/feat-check.mjs",
            "tools/feat-check/compiled.mjs",
            "tools/feat-check/model.mjs",
            "tools/calls.mjs",
            "tools/forms.mjs",
            "tools/sql.mjs",
            "tools/sql-check.mjs",
            "tools/ui-check.mjs",
            "tools/writes.mjs",
            "tools/_tests/writes.test.mjs",
        ] {
            assert_eq!(reached(f), [Tools], "{f}");
        }
        for f in [
            "apps/org/core/shells/cli/src/check.rs",
            "apps/org/core/shells/cli/src/pnpm.rs",
            "apps/org/core/notary/jurisdiction-data.json",
        ] {
            assert_eq!(reached(f), [Cli], "{f}");
        }
        for f in [
            "apps/org/core/shells/web/_e2e/contacts.test.ts",
            "apps/org/core/shells/web/_e2e/browser.ts",
        ] {
            assert_eq!(reached(f), [Cli, Tools], "{f}");
        }
        for f in [
            "apps/org/core/libs/guards/rs/src/lib.rs",
            "Cargo.toml",
            "Cargo.lock",
            "flake.nix",
            "nix/module.nix",
        ] {
            assert_eq!(reached(f), Part::ALL, "{f}");
        }
        for f in [
            "apps/org/core/notary/rs/src/lib.rs",
            "apps/org/core/notary/rs/sql/cella--0.1.0.sql",
            "apps/org/core/libs/log/rs/src/lib.rs",
        ] {
            assert_eq!(reached(f), [Cli, Stories, Notary, Tools, Pruned], "{f}");
        }
        assert_eq!(
            reached("apps/org/core/libs/sign/ts/src/index.ts"),
            [Guards, Cli, Stories, Tools, Pruned]
        );
        for f in [
            "apps/org/core/shells/cli/src/test.rs",
            "apps/org/core/shells/analytics/src/lib.rs",
            "apps/org/fixtures/lanterne/motion.toml",
            "tools/seed.mjs",
            "tools/seed/found.mjs",
            "pnpm-lock.yaml",
            "package.json",
        ] {
            assert_eq!(reached(f), [Cli, Stories, Tools, Pruned], "{f}");
        }
        for f in [
            "apps/org/core/feats/circle/server/drivers/pg/circle.sql",
            "apps/org/core/libs/db/ts/src/index.ts",
            "apps/org/core/shells/web/src/routes/+page.svelte",
            "apps/org/app.toml",
            "packages/brand/house.json",
            "tsconfig.json",
        ] {
            assert_eq!(reached(f), [Cli, Tools, Pruned], "{f}");
        }
    }

    /// A file the map places nowhere, neither a slice's, nor a global
    /// file, nor one no test reads, reaches nothing in a landing gate: no
    /// suite, no slice test, no pruned tree and no scenario, never the
    /// whole suite, which runs after merge whatever the diff; the run names
    /// it as unmapped. A deleted or renamed file is mapped by its path, as
    /// the diff names both of a rename's.
    #[test]
    fn an_unmapped_file_runs_nothing_and_is_named() {
        let t = tree();
        let strays = [
            ".corpus/flows/gates.toml",
            "corpus.toml",
            "LICENSE",
            "secrets/dev.yaml",
            "somewhere/new.txt",
            "packages/newkit/src/x.ts",
        ];
        for f in strays {
            assert!(!mapped(f), "{f}");
            assert_eq!(reached(f), [], "{f}");
            assert_eq!(touched(f), slices(&[]), "{f}");
        }
        let chosen = select(&files(&strays));
        assert!(chosen.parts.is_empty(), "{:?}", chosen.parts);
        assert_eq!(chosen.slices, slices(&[]));
        assert_eq!(chosen.unmapped, files(&strays));
        assert!(
            t.keys()
                .all(|s| slice_reached(s, &chosen.slices, &t).is_err())
        );
        let s = suite(Reach::All("its covers line says all".into()), &[]);
        assert!(
            s.keys()
                .all(|me| reaches(&files(&strays), me, &s, &t).is_err())
        );
        // A doc is placed, as read by nothing, and named by no run.
        assert!(unmapped(&files(&["README.md", "_corpus/doc/x.md"])).is_empty());
        // A rename names both paths, each mapped by itself.
        let renamed = select(&files(&[
            "apps/org/feats/contact/server/api/old.ts",
            "apps/org/feats/contact/server/api/new.ts",
        ]));
        assert_eq!(renamed.slices, slices(&["contact"]));
        assert!(renamed.unmapped.is_empty());
    }

    /// A file the map places nowhere is inert where it is a doc or an
    /// asset, by its extension, or a project note's name with none, at any depth, and
    /// a coverage gap otherwise: code or configuration, a file with no
    /// extension but a note among them.
    #[test]
    fn an_unmapped_file_is_a_gap_or_inert_by_what_it_is() {
        for f in [
            "LICENSE",
            "LICENSE.txt",
            "somewhere/new/README",
            "packages/newkit/CHANGELOG.md",
            "notes.txt",
            "assets/logo.SVG",
            "fonts/face.woff2",
            "research/paper.pdf",
            "somewhere/data.csv",
        ] {
            assert_eq!(Unmapped::of(f), Unmapped::Inert, "{f}");
        }
        for f in [
            ".corpus/flows/gates.toml",
            "corpus.toml",
            "secrets/dev.yaml",
            "somewhere/new.sh",
            "packages/newkit/src/x.ts",
            "packages/newkit/src/license.ts",
            ".gitignore",
            "Makefile",
            "somewhere/archive.tar.gz",
        ] {
            assert_eq!(Unmapped::of(f), Unmapped::Gap, "{f}");
        }
    }

    /// Cargo reads a Rust source, a cargo manifest or lockfile, the flake,
    /// and any file in a crate's folder; a diff touching none leaves the
    /// check's cargo steps out.
    #[test]
    fn cargo_reads_the_crates_and_their_manifests() {
        let root = Path::new(env!("CARGO_MANIFEST_DIR")).join("../../../../..");
        for f in [
            "apps/org/core/shells/cli/src/test.rs",
            "apps/org/core/notary/rs/sql/new.sql",
            "apps/org/core/shells/cli/tests/fixture.json",
            "Cargo.lock",
            "apps/org/core/libs/guards/rs/Cargo.toml",
            "flake.nix",
        ] {
            assert!(rusty(&root, f), "{f}");
        }
        for f in [
            "apps/org/feats/contact/server/api/x.ts",
            "apps/org/core/libs/db/ts/src/index.ts",
            "apps/org/core/shells/web/_e2e/contacts.test.ts",
            "apps/org/core/shells/cli/index.md",
            "tools/seed.mjs",
        ] {
            assert!(!rusty(&root, f), "{f}");
        }
    }

    /// A diff in one feat reaches its slice tests and those sharing a feat
    /// with it, and no other suite; one touching core reaches every slice.
    #[test]
    fn a_diff_reaches_the_slice_tests_sharing_a_feat_with_it() {
        let t = tree();
        let feat = select(&files(&[
            "apps/org/feats/contact/server/drivers/pg/contact.sql",
        ]));
        assert!(feat.parts.is_empty(), "{:?}", feat.parts);
        let ran: Vec<&str> = t
            .keys()
            .map(String::as_str)
            .filter(|s| slice_reached(s, &feat.slices, &t).is_ok())
            .collect();
        assert_eq!(ran, ["contact", "contact-invoice"]);
        assert_eq!(
            slice_reached("contact-invoice", &feat.slices, &t),
            Ok("it shares a feat with contact".into())
        );
        let check = select(&files(&["tools/sql-check.mjs", "README.md"]));
        assert_eq!(check.slices, slices(&[]));
        assert_eq!(
            check.parts.keys().copied().collect::<Vec<_>>(),
            [Part::Tools]
        );
        let core = select(&files(&[
            "apps/org/feats/contact/server/drivers/pg/contact.sql",
            "apps/org/core/libs/db/ts/src/index.ts",
        ]));
        assert!(matches!(core.slices, Reach::All(_)));
        assert!(t.keys().all(|s| slice_reached(s, &core.slices, &t).is_ok()));
        assert_eq!(
            core.parts.get(&Part::Pruned).map(String::as_str),
            Some("apps/org/core/libs/db/ts/src/index.ts")
        );
    }

    /// The pruned trees `cella check --since` type-checks: a change in one
    /// feat checks that feat's tree and the joints' keeping it; one in a
    /// graft the trees of the joints whose feats hold its own, never a
    /// feat's; one in core every tree; one in docs, the records or a
    /// check's tool none.
    #[test]
    fn a_diff_reaches_the_pruned_trees_keeping_a_slice_it_touches() {
        let trees = [
            "contact",
            "invoice",
            "membership",
            "motion",
            "contact-invoice",
            "contact-invoice-motion",
            "membership-motion",
        ];
        let checked = |paths: &[&str]| -> Vec<&str> {
            let touched = select(&files(paths)).slices;
            trees
                .into_iter()
                .filter(|t| pruned_reached(t, &touched).is_ok())
                .collect()
        };
        assert_eq!(
            checked(&["apps/org/feats/contact/client/Contact.svelte"]),
            ["contact", "contact-invoice", "contact-invoice-motion"]
        );
        assert_eq!(
            checked(&["apps/org/grafts/contact-invoice/server/index.ts"]),
            ["contact-invoice", "contact-invoice-motion"]
        );
        assert_eq!(
            checked(&["apps/org/plugins/membership-motion/client/index.ts"]),
            ["membership-motion"]
        );
        let feat = select(&files(&[
            "apps/org/feats/contact/shared/models/commands.ts",
        ]));
        assert_eq!(
            pruned_reached("contact", &feat.slices),
            Ok("the diff touches it".into())
        );
        assert_eq!(
            pruned_reached("contact-invoice", &feat.slices),
            Ok("its tree keeps contact, which the diff touches".into())
        );
        assert_eq!(
            pruned_reached("motion", &feat.slices),
            Err("its tree keeps no slice the diff touches".into())
        );
        for shared in [
            "apps/org/core/libs/db/ts/src/index.ts",
            "apps/org/core/shells/web/src/routes/+layout.svelte",
            "apps/org/app.toml",
            "tools/prune.mjs",
            "tools/registry.mjs",
            "pnpm-lock.yaml",
            "flake.nix",
        ] {
            assert_eq!(
                checked(&["apps/org/feats/contact/index.ts", shared]),
                trees,
                "{shared}"
            );
        }
        let core = select(&files(&["apps/org/core/libs/db/ts/src/index.ts"]));
        assert_eq!(
            pruned_reached("motion", &core.slices),
            Ok("apps/org/core/libs/db/ts/src/index.ts is outside a slice's package".into())
        );
        assert!(
            checked(&[
                "_corpus/doc/architecture.md",
                "apps/org/feats/contact/index.md",
                "apps/site/src/pages/index.astro",
                "apps/docs/astro.config.mjs",
                "packages/diagrams/src/index.ts",
                "tools/feat-check.mjs",
            ])
            .is_empty()
        );
    }

    /// A change to a check's tool, `cella check`'s own code or the
    /// jurisdiction data reaches no scenario of the org's suite.
    #[test]
    fn a_check_s_tool_reaches_no_scenario() {
        let s = suite(Reach::All("covers: all".into()), &[]);
        for f in [
            "tools/feat-check.mjs",
            "tools/feat-check/compiled.mjs",
            "tools/calls.mjs",
            "tools/_tests/ui.test.mjs",
            "apps/org/core/shells/cli/src/check.rs",
            "apps/org/core/notary/jurisdiction-data.json",
        ] {
            assert!(reaches(&files(&[f]), X, &s, &tree()).is_err(), "{f}");
        }
    }

    /// A diff touching only a check's tool, `cella check`'s own code or the
    /// jurisdiction data reaches no slice test and no pruned tree, one
    /// touching a core slice's test that slice's and those sharing a feat
    /// with it, and one touching core's code every slice.
    #[test]
    fn a_check_s_own_files_reach_no_slice() {
        let mut t = tree();
        t.insert("circle-person".into(), joined("circle-person", &[]));
        for f in [
            "tools/calls.mjs",
            "apps/org/core/shells/cli/src/check.rs",
            "apps/org/core/notary/jurisdiction-data.json",
        ] {
            let chosen = select(&files(&[f]));
            assert_eq!(chosen.slices, slices(&[]), "{f}");
            assert!(
                t.keys()
                    .all(|s| slice_reached(s, &chosen.slices, &t).is_err())
            );
            assert!(t.keys().all(|s| pruned_reached(s, &chosen.slices).is_err()));
        }
        let core_test = select(&files(&[
            "apps/org/core/feats/circle/_tests/circles.test.ts",
        ]));
        let ran: Vec<&str> = (t.keys().map(String::as_str))
            .chain(["circle"])
            .filter(|s| slice_reached(s, &core_test.slices, &t).is_ok())
            .collect();
        assert_eq!(ran, ["circle-person", "circle"]);
        assert!(core_test.parts.is_empty(), "{:?}", core_test.parts);
        let core = select(&files(&["apps/org/core/feats/circle/server/api/x.ts"]));
        assert!(matches!(core.slices, Reach::All(_)));
    }

    /// Every tool [`CHECKS`] lists, and each of the feat check's rule
    /// modules, is read by the checks alone: no module of the repository
    /// but another of them and the tools' tests names one by its path,
    /// relative or from the root, as an import, a `new URL` or a file it
    /// reads, and no Rust but `cella check`'s own code names one, so no
    /// other suite reads what the tools' tests alone are run for.
    #[test]
    fn a_check_s_tool_is_read_by_the_checks_alone() {
        use super::{CHECKING, CHECKS, RULES, checked, quoted};
        use std::path::{Component, Path, PathBuf};
        fn walk(dir: &Path, out: &mut Vec<PathBuf>) {
            let Ok(read) = std::fs::read_dir(dir) else {
                return;
            };
            for e in read.flatten() {
                let name = e.file_name().to_string_lossy().into_owned();
                let skip = ["node_modules", "target", "dist", "build"].contains(&name.as_str());
                if name.starts_with('.') || skip {
                    continue;
                }
                let path = e.path();
                if path.is_dir() {
                    walk(&path, out);
                } else {
                    out.push(path);
                }
            }
        }
        let root = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../../../..")
            .canonicalize()
            .expect("the repository");
        let rules: Vec<String> = std::fs::read_dir(root.join(RULES))
            .expect("the feat check's rule modules")
            .flatten()
            .map(|e| format!("{RULES}{}", e.file_name().to_string_lossy()))
            .collect();
        assert!(rules.len() > 1, "{rules:?}");
        let listed: Vec<String> = CHECKS
            .iter()
            .map(|t| (*t).to_owned())
            .chain(rules)
            .collect();
        for tool in &listed {
            assert!(root.join(tool).is_file(), "{tool} is listed and gone");
        }
        let mut found = Vec::new();
        for dir in ["apps", "packages", "tools"] {
            walk(&root.join(dir), &mut found);
        }
        let rel = |p: &Path| {
            let mut parts: Vec<String> = Vec::new();
            for c in p.strip_prefix(&root).unwrap_or(p).components() {
                match c {
                    Component::ParentDir => {
                        parts.pop();
                    }
                    Component::Normal(s) => parts.push(s.to_string_lossy().into_owned()),
                    _ => {}
                }
            }
            parts.join("/")
        };
        let js = ["ts", "mts", "mjs", "js", "cjs", "svelte"];
        let mut stray = Vec::new();
        for file in &found {
            let me = rel(file);
            let ext = file.extension().and_then(|e| e.to_str()).unwrap_or("");
            let Ok(text) = std::fs::read_to_string(file) else {
                continue;
            };
            if js.contains(&ext) && !checked(&me) {
                let literals = quoted(&text)
                    .into_iter()
                    .map(|(start, end)| &text[start..end])
                    .filter(|l| l.len() > 1 && l.starts_with(['\'', '"', '`']))
                    .map(|l| l[1..l.len() - 1].to_owned());
                for path in specs(&text).into_iter().chain(literals) {
                    let target = if path.contains("${") {
                        continue;
                    } else if path.starts_with("./") || path.starts_with("../") {
                        rel(&file.parent().unwrap_or(&root).join(&path))
                    } else if path.starts_with("tools/") {
                        path
                    } else {
                        continue;
                    };
                    if checked(&target) && !target.starts_with("tools/_tests/") {
                        stray.push(format!("{me} reads {target}"));
                    }
                }
            }
            if ext == "rs" && !me.ends_with("/src/reach.rs") && !CHECKING.contains(&me.as_str()) {
                for tool in &listed {
                    let bare = tool.strip_prefix("tools/").unwrap_or(tool);
                    if text.contains(&format!("\"{tool}\""))
                        || text.contains(&format!("\"{bare}\""))
                    {
                        stray.push(format!("{me} runs {tool}"));
                    }
                }
            }
        }
        assert!(
            stray.is_empty(),
            "a tool reach.rs lists as a check's alone is read by another suite; take it off CHECKS: {stray:#?}"
        );
    }

    #[test]
    fn a_scenario_names_the_slices_of_the_packages_it_imports() {
        let text = "import { a } from '@cella/org-motion/api'\nimport {\n  b,\n} from '@cella/org-graft-membership-motion/api'\nimport { c } from '@cella/org-db'\nimport x from './lanterne.ts'\nconst y = await import('#lib/slices.ts')\n";
        assert_eq!(
            specs(text),
            [
                "@cella/org-motion/api",
                "@cella/org-graft-membership-motion/api",
                "@cella/org-db",
                "./lanterne.ts",
                "#lib/slices.ts"
            ]
        );
        let t = tree();
        assert_eq!(
            package("@cella/org-motion/api", &t).as_deref(),
            Some("motion")
        );
        assert_eq!(
            package("@cella/org-graft-membership-motion/api", &t).as_deref(),
            Some("membership-motion")
        );
        assert_eq!(package("@cella/org-db", &t), None);
        assert_eq!(package("pg", &t), None);
    }

    /// A suite of one scenario, `x`, reaching `reach` and reading its own
    /// file and `helpers`, beside `y`, which reads its own and `shared.ts`.
    fn suite(reach: Reach, helpers: &[&str]) -> Suite {
        let at = |f: &str| format!("apps/org/core/shells/web/_e2e/{f}");
        let mut x: BTreeSet<String> = helpers.iter().map(|h| at(h)).collect();
        x.insert(at("x.test.ts"));
        let y = [at("y.test.ts"), at("shared.ts")].into();
        [
            (
                at("x.test.ts"),
                Scenario {
                    reach,
                    reads: x,
                    walks: None,
                    smoke: false,
                },
            ),
            (
                at("y.test.ts"),
                Scenario {
                    reach: slices(&["contact"]),
                    reads: y,
                    walks: None,
                    smoke: false,
                },
            ),
        ]
        .into()
    }

    const X: &str = "apps/org/core/shells/web/_e2e/x.test.ts";

    fn files(f: &[&str]) -> Vec<String> {
        f.iter().map(|s| (*s).to_owned()).collect()
    }

    #[test]
    fn a_diff_reaches_a_scenario_whose_slices_share_a_feat_with_it() {
        let t = tree();
        let on = |files: &[String], reach: Reach| reaches(files, X, &suite(reach, &[]), &t);
        let motion = files(&["apps/org/feats/motion/server/drivers/pg/motion.sql"]);
        assert!(on(&motion, slices(&["motion"])).is_ok());
        assert!(on(&motion, slices(&["membership-motion"])).is_ok());
        assert!(on(&motion, slices(&["contact-invoice"])).is_err());
        let graft = files(&["apps/org/grafts/membership-motion/server/drivers/pg/x.sql"]);
        assert!(on(&graft, slices(&["membership"])).is_ok());
        assert!(on(&graft, slices(&["contact"])).is_err());
        assert!(on(&motion, slices(&[])).is_err());
        assert!(on(&motion, Reach::All("all".into())).is_ok());
        let core = files(&["apps/org/core/libs/db/ts/src/index.ts"]);
        assert!(on(&core, slices(&[])).is_ok());
        let doc = files(&["_corpus/doc/architecture.md"]);
        assert!(on(&doc, slices(&["motion"])).is_err());
        assert!(on(&doc, Reach::All("all".into())).is_err());
        let gone = files(&["apps/org/grafts/contact-motion/server/drivers/pg/x.sql"]);
        assert!(on(&gone, slices(&["contact"])).is_ok());
    }

    #[test]
    fn a_scenario_s_own_file_reaches_it_alone() {
        let t = tree();
        let s = suite(slices(&["motion"]), &[]);
        let mine = files(&[X]);
        assert_eq!(reaches(&mine, X, &s, &t), Ok("its own file changed".into()));
        let theirs = files(&["apps/org/core/shells/web/_e2e/y.test.ts"]);
        assert!(reaches(&theirs, X, &s, &t).is_err());
        assert!(reaches(&mine, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_err());
        // One that covers all is still left out by another's file.
        let all = suite(Reach::All("all".into()), &[]);
        assert!(reaches(&theirs, X, &all, &t).is_err());
        // Its file with a slice's: it runs, and the slice's other readers.
        let both = files(&[X, "apps/org/feats/contact/server/drivers/pg/contact.sql"]);
        assert!(reaches(&both, X, &s, &t).is_ok());
        assert!(reaches(&both, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_ok());
    }

    #[test]
    fn a_helper_reaches_the_scenarios_importing_it() {
        let t = tree();
        let s = suite(slices(&["motion"]), &["browser.ts", "front.ts"]);
        let front = files(&["apps/org/core/shells/web/_e2e/front.ts"]);
        assert_eq!(
            reaches(&front, X, &s, &t),
            Ok("it imports front.ts, which changed".into())
        );
        assert!(reaches(&front, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_err());
        let shared = files(&["apps/org/core/shells/web/_e2e/shared.ts"]);
        assert!(reaches(&shared, X, &s, &t).is_err());
        assert!(reaches(&shared, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_ok());
    }

    /// A diff reaching every scenario runs the smoke set and those whose
    /// own file it changes; the smoke set must reach each feat by name,
    /// and one covering all names none.
    #[test]
    fn the_smoke_set_stands_in_for_every_scenario_and_reaches_each_feat() {
        let t = tree();
        let mut s = suite(slices(&["membership-motion", "contact"]), &[]);
        let y = "apps/org/core/shells/web/_e2e/y.test.ts";
        assert!(smoked(&files(&["flake.nix"]), &s).is_empty());
        assert_eq!(
            unsmoked(&s, &t),
            ["contact", "invoice", "membership", "motion"]
        );
        s.get_mut(X).expect("x").smoke = true;
        assert_eq!(smoked(&files(&["flake.nix"]), &s), [X.to_owned()].into());
        assert_eq!(
            smoked(&files(&["flake.nix", y]), &s),
            [X.to_owned(), y.to_owned()].into()
        );
        // The graft reaches both its feats, contact its own; invoice no one.
        assert_eq!(unsmoked(&s, &t), ["invoice"]);
        s.get_mut(X).expect("x").reach = Reach::All("its covers line says all".into());
        assert_eq!(
            unsmoked(&s, &t),
            ["contact", "invoice", "membership", "motion"]
        );
    }

    #[test]
    fn a_removed_scenario_reaches_none_and_an_unread_helper_every_one() {
        let t = tree();
        let s = suite(slices(&["motion"]), &[]);
        let gone = files(&["apps/org/core/shells/web/_e2e/gone.test.ts"]);
        assert!(reaches(&gone, X, &s, &t).is_err());
        assert!(reaches(&gone, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_err());
        for f in [
            "apps/org/core/shells/web/_e2e/trace.ts",
            "apps/org/core/shells/web/_e2e/data.json",
        ] {
            let unread = files(&[f]);
            assert!(reaches(&unread, X, &s, &t).is_ok(), "{f}");
            assert!(reaches(&unread, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_ok());
        }
        let list = files(&["apps/org/core/shells/web/_e2e/overlap.md"]);
        assert!(reaches(&list, X, &s, &t).is_err());
    }

    /// A helper the diff removes that no scenario reads now is set aside:
    /// what imported it changed with it, and reaches its own scenarios, as
    /// a rename's new path does; one still imported, one still on disk, a
    /// removed scenario and a file outside `_e2e/` are judged as before.
    #[test]
    fn a_removed_helper_reaches_through_what_imported_it() {
        let t = tree();
        let s = suite(slices(&["motion"]), &["new.ts"]);
        let at = |f: &str| format!("apps/org/core/shells/web/_e2e/{f}");
        let diff = vec![
            at("old.ts"),
            at("new.ts"),
            at("shared.ts"),
            at("gone.test.ts"),
            at("data.json"),
        ];
        let gone = [at("old.ts"), at("shared.ts"), at("gone.test.ts")];
        let (kept, aside) = settled(&diff, &s, |f| !gone.iter().any(|g| g == f));
        assert_eq!(aside, [at("old.ts")]);
        assert_eq!(
            kept,
            [
                at("new.ts"),
                at("shared.ts"),
                at("gone.test.ts"),
                at("data.json")
            ]
        );
        assert_eq!(
            reaches(&kept, X, &s, &t),
            Ok("it imports new.ts, which changed".into())
        );
        let kept = &kept[..3];
        assert!(reaches(kept, "apps/org/core/shells/web/_e2e/y.test.ts", &s, &t).is_ok());
        // Left in, the removed path would reach every scenario.
        assert!(
            reaches(
                &files(&[&at("old.ts")]),
                "apps/org/core/shells/web/_e2e/y.test.ts",
                &s,
                &t
            )
            .is_ok()
        );
        let (_, none) = settled(&files(&["apps/org/feats/motion/x.ts"]), &s, |_| false);
        assert!(none.is_empty());
    }

    /// The org app's own scenarios: a diff touching one feat runs those
    /// reaching it, `contacts` among them and `editor` not, one touching
    /// core every one, one touching a scenario's file that one alone, and
    /// one touching a helper those importing it.
    #[test]
    fn the_org_scenarios_a_feat_reaches_and_core_reaches_all() {
        let app = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("../../..")
            .canonicalize()
            .expect("the org app");
        let root = app.join("../..").canonicalize().expect("the repository");
        let t = super::tree(&app);
        let sh = super::shell(&app);
        let mut names: Vec<_> = std::fs::read_dir(app.join("core/shells/web/_e2e"))
            .expect("the org's _e2e")
            .flatten()
            .map(|e| e.path())
            .filter(|p| p.to_string_lossy().ends_with(".test.ts"))
            .collect();
        names.sort();
        let s: Suite = names
            .iter()
            .map(|p| {
                let Ok(scenario) = super::scenario(&root, p, &t, &sh) else {
                    panic!("{}: no reach", p.display())
                };
                (super::rel(&root, p), scenario)
            })
            .collect();
        let ran = |file: &str| -> Vec<String> {
            s.keys()
                .filter(|me| reaches(&[file.to_owned()], me, &s, &t).is_ok())
                .map(|me| {
                    me.replace("apps/org/core/shells/web/_e2e/", "")
                        .replace(".test.ts", "")
                })
                .collect()
        };
        let contact = ran("apps/org/feats/contact/server/drivers/pg/contact.sql");
        assert!(contact.contains(&"contacts".to_owned()), "{contact:?}");
        assert!(!contact.contains(&"editor".to_owned()), "{contact:?}");
        assert!(contact.len() < names.len());
        assert_eq!(
            ran("apps/org/core/libs/db/ts/src/index.ts").len(),
            names.len()
        );
        assert!(ran("_corpus/doc/architecture.md").is_empty());
        assert_eq!(
            ran("apps/org/core/shells/web/_e2e/contacts.test.ts"),
            ["contacts"]
        );
        let story = ran("apps/org/core/shells/web/_e2e/story.ts");
        assert!(story.contains(&"governance".to_owned()), "{story:?}");
        assert!(!story.contains(&"editor".to_owned()), "{story:?}");
        assert_eq!(
            ran("apps/org/core/shells/web/_e2e/trace.ts").len(),
            names.len()
        );
        // Through the shell's source: the slices each declares, a scenario
        // calling `reacting` or a collection by a literal reaching what it
        // names, one taking the whole list of slices every one.
        assert_eq!(
            sh.collections.get("contacts").map(String::as_str),
            Some("contact")
        );
        assert_eq!(
            sh.collections.get("meetings").map(String::as_str),
            Some("meeting")
        );
        assert_eq!(
            sh.kinds.get("contacts").map(String::as_str),
            Some("contact")
        );
        assert_eq!(
            sh.kinds.get("invoices").map(String::as_str),
            Some("invoice-transaction")
        );
        assert!(!sh.kinds.contains_key("list"), "{:?}", sh.kinds);
        assert!(sh.hooks["account-motion"].contains("motion:policy:adopt"));
        assert!(sh.hooks["membership-motion"].contains("motion:motion:close"));
        let at = |n: &str| &s[&format!("apps/org/core/shells/web/_e2e/{n}.test.ts")].reach;
        for n in ["colour", "governance", "founding", "refs", "admission"] {
            assert!(matches!(at(n), Reach::Slices(_)), "{n}: {:?}", at(n));
        }
        let Reach::Slices(colour) = at("colour") else {
            unreachable!()
        };
        assert!(colour.contains("meeting"), "{colour:?}");
        // Those that walk the slices one at a time reach each slice their
        // walk takes, and under --since walk only those a feat's diff
        // reaches.
        let walking = [
            "a11y", "denial", "lenses", "new", "perf", "reads", "related", "view",
        ];
        for n in walking {
            assert!(matches!(at(n), Reach::Slices(_)), "{n}: {:?}", at(n));
            let me = format!("apps/org/core/shells/web/_e2e/{n}.test.ts");
            assert!(s[&me].walks.is_some(), "{n} walks");
            let sql = ["apps/org/feats/contact/server/drivers/pg/contact.sql".to_owned()];
            let walked = super::walk(&sql, &me, &s, &t, &sh).expect("a feat's diff narrows it");
            assert!(walked.slices.contains("contact"), "{n}: {walked:?}");
            assert!(!walked.slices.contains("motion"), "{n}: {walked:?}");
            let core = ["apps/org/core/libs/db/ts/src/index.ts".to_owned()];
            assert!(
                super::walk(&core, &me, &s, &t, &sh).is_none(),
                "{n}: core walks it whole"
            );
            let own = [me.clone()];
            assert!(
                super::walk(&own, &me, &s, &t, &sh).is_none(),
                "{n}: its own file walks it whole"
            );
        }
        let Some(walked) = super::walk(
            &["apps/org/feats/contact/server/drivers/pg/contact.sql".to_owned()],
            "apps/org/core/shells/web/_e2e/a11y.test.ts",
            &s,
            &t,
            &sh,
        ) else {
            unreachable!()
        };
        assert!(walked.collections.contains("contacts"), "{walked:?}");
        assert!(!walked.collections.contains("meetings"), "{walked:?}");
        assert!(!contact.contains(&"colour".to_owned()), "{contact:?}");
        // Those naming their collections by literals, through a map of the
        // sources they read, reach those slices alone: a change in another
        // feat leaves them out.
        for n in ["order", "filter", "group", "circle-views"] {
            assert!(matches!(at(n), Reach::Slices(_)), "{n}: {:?}", at(n));
            assert!(!contact.contains(&n.to_owned()), "{n}: {contact:?}");
        }
        let Reach::Slices(order) = at("order") else {
            unreachable!()
        };
        assert!(
            order.contains("expense") && order.contains("file"),
            "{order:?}"
        );
        // Each that still reaches every slice, and why: it reads the tree
        // as one whole, where no item belongs to one slice, or names a
        // collection through a function of its own, by a value no literal
        // spells, and walks nothing.
        let all: std::collections::BTreeMap<String, String> = s
            .iter()
            .filter_map(|(n, sc)| match &sc.reach {
                Reach::All(why) => Some((
                    n.replace("apps/org/core/shells/web/_e2e/", "")
                        .replace(".test.ts", ""),
                    why.clone(),
                )),
                Reach::Slices(_) => None,
            })
            .collect();
        let whole = [
            // The views the slices publish, reconciled across them: the
            // books, the projects' time and the payroll.
            ("analytics", "its covers line says all"),
            // The port's catalog, every published query declared once, and
            // reports joining the slices.
            ("analytics-shell", "imports slices from"),
            // Reading across the mandates, by the queries the slices
            // publish, whatever slice serves them.
            ("reading", "imports slices from"),
            // The layout's order, each item whichever feat provides it.
            ("sidebar", "its covers line says all"),
            // Every main page, and one write of each kind.
            ("shell", "its covers line says all"),
            // The description of every call the slices serve over HTTP.
            ("openapi", "its covers line says all"),
            // Every op's owning resolver, each slice's own, on a record of
            // each.
            ("owned", "its covers line says all"),
            // Each names an import kind through a function of its own, by a
            // value no literal spells.
            ("fold", "passes the shell's imported a value"),
            ("import", "passes the shell's imported a value"),
        ];
        let mut named: Vec<&str> = whole.iter().map(|(n, _)| *n).collect();
        named.sort_unstable();
        assert_eq!(all.keys().collect::<Vec<_>>(), named, "{all:#?}");
        for (n, why) in whole {
            assert!(all[n].contains(why), "{n}: {}", all[n]);
        }
        // The smoke set reaches every feat by name, and is a few of them.
        assert_eq!(unsmoked(&s, &t), Vec::<String>::new());
        let smoke = s.values().filter(|x| x.smoke).count();
        assert!(smoke > 0 && smoke * 5 < s.len(), "{smoke} of {}", s.len());
        println!("{} of {} reach every slice:\n{all:#?}", all.len(), s.len(),);
        println!(
            "contact reaches {} of {}: {contact:?}",
            contact.len(),
            s.len()
        );
    }

    fn shell() -> Shell {
        let mut sh = Shell::default();
        sh.collections.insert("motions".into(), "motion".into());
        sh.collections.insert("contacts".into(), "contact".into());
        sh.kinds.insert("contacts".into(), "contact".into());
        sh.hooks.insert(
            "membership-motion".into(),
            ["motion:motion:close".to_owned()].into(),
        );
        sh.hooks.insert(
            "contact-invoice".into(),
            ["membership:member:admit".to_owned()].into(),
        );
        sh
    }

    #[test]
    fn a_slice_s_declarations_are_read_by_their_keys() {
        let text = "export const slice = {\n  imports: { invoices },\n  on: {\n    'motion:motion:close': async (r, d) => carried((r as { motion: string }).motion, d),\n    // 'x:y:z': gone,\n    \"motion:policy:adopt\": adopted,\n  },\n  collections: {\n    imports: { list: listing, about: async () => ({ kinds: [] }) },\n    contacts,\n  },\n}\nconst rule = { on: { sql: 'c.on', notNull: true } }\n";
        let keys =
            |f: &str| -> Vec<Vec<String>> { blocks(text, f).into_iter().map(|b| b.2).collect() };
        assert_eq!(
            keys("on")[0],
            ["motion:motion:close", "motion:policy:adopt"]
        );
        assert_eq!(keys("on")[1], ["sql", "notNull"]);
        assert_eq!(keys("collections"), [["imports", "contacts"]]);
        assert_eq!(keys("imports"), [vec!["invoices"], vec!["list", "about"]]);
    }

    #[test]
    fn an_import_binds_its_names_a_type_none_and_a_module_whole_none_read() {
        let text = "import { a, b as c, type T } from '#lib/x.ts'\nimport type { R } from '#lib/y.ts'\nimport * as m from '../src/z.ts'\nimport d from '../src/w.ts'\nconst { e, f: g } = await import('#lib/v.ts')\nconst h = await import('#lib/u.ts')\nimport { imported } from '../src/lib/server/feats/import.ts'\n";
        let got: Vec<(String, Bound)> = imports(text).into_iter().map(|(s, n, _)| (s, n)).collect();
        let pair = |a: &str, b: &str| (a.to_owned(), b.to_owned());
        let find = |s: &str| got.iter().find(|g| g.0 == s).map(|g| g.1.clone()).expect(s);
        assert_eq!(
            find("#lib/x.ts"),
            Some(vec![pair("a", "a"), pair("b", "c")])
        );
        assert_eq!(find("#lib/y.ts"), Some(vec![]));
        assert_eq!(find("../src/z.ts"), None);
        assert_eq!(find("../src/w.ts"), None);
        assert_eq!(
            find("#lib/v.ts"),
            Some(vec![pair("e", "e"), pair("f", "g")])
        );
        assert_eq!(find("#lib/u.ts"), None);
        assert_eq!(
            find("../src/lib/server/feats/import.ts"),
            Some(vec![pair("imported", "imported")])
        );
    }

    /// Each call the shell's source offers reaches what its literal names;
    /// a value, a use that is not a call, another name or a whole module
    /// every slice, naming the line.
    #[test]
    fn a_scenario_reaches_what_it_calls_through_the_shell() {
        let mut t = tree();
        t.insert("import".into(), ["import".to_owned()].into());
        let sh = shell();
        let on = |text: &str| through(text, "x.test.ts", &t, &sh, None);
        let set = |n: &[&str]| n.iter().map(|s| (*s).to_owned()).collect::<BTreeSet<_>>();
        let src = "import { source, queried, reacting } from '../src/lib/server/slices.ts'\nimport type { Reader } from '#lib/server/calls.ts'\nimport { linking } from '#lib/server/calls.ts'\n";
        let r = on(&format!(
            "{src}test('the source of linking', () => {{\n  // source(name) is read here\n  read(source('contacts'), queried('membership-motion', 'q'))\n  linking(su, \"motions\", id)\n  write(reacting(deps))\n  source('mandates')\n}})\n"
        ));
        assert_eq!(r.all, None);
        assert_eq!(r.slices, set(&["contact", "membership-motion", "motion"]));
        assert!(r.reacting);
        let i = on(
            "import { imported } from '../src/lib/server/feats/import.ts'\nawait imported(as(x), 'contacts', 'c.csv', bytes, false)\n",
        );
        assert_eq!((i.slices, i.all), (set(&["contact", "import"]), None));
        let why = |text: &str| on(text).all.unwrap_or_default();
        assert_eq!(
            why(
                "import { source } from '#lib/server/slices.ts'\nconst rows = (name) => read(source(name))\n"
            ),
            "x.test.ts:2 passes the shell's source a value no literal spells"
        );
        assert_eq!(
            why("import { source } from '#lib/server/slices.ts'\n\nconst s = source\n"),
            "x.test.ts:3 takes the shell's source as a value"
        );
        assert_eq!(
            why("import { slices, source } from '#lib/server/slices.ts'\n"),
            "x.test.ts imports slices from the shell's #lib/server/slices.ts"
        );
        assert_eq!(
            why("const { look } = await import('#lib/slices.ts')\n"),
            "x.test.ts imports look from the shell's #lib/slices.ts"
        );
        assert_eq!(
            why("const m = await import('#lib/slices.ts')\n"),
            "x.test.ts imports the shell's #lib/slices.ts whole"
        );
        assert_eq!(
            on("import type { Reader } from '#lib/server/calls.ts'\n"),
            Default::default()
        );
    }

    /// `reacting` reaches the slices whose `on` hooks a command of a slice
    /// reached, or of their feats, and those hooking theirs in turn.
    #[test]
    fn reacting_reaches_the_slices_hooking_their_commands() {
        let t = tree();
        let sh = shell();
        let mut s: BTreeSet<String> = ["motion".to_owned()].into();
        reacting(&mut s, &t, &sh);
        // membership-motion hooks motion's close, and joins membership,
        // whose admission contact-invoice hooks here.
        assert_eq!(
            s,
            ["motion", "membership-motion", "contact-invoice"]
                .map(str::to_owned)
                .into()
        );
        let mut c: BTreeSet<String> = ["contact".to_owned()].into();
        reacting(&mut c, &t, &sh);
        assert_eq!(c, ["contact".to_owned()].into());
    }
}
