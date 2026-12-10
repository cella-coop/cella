//! Which e2e scenarios a diff reaches (`cella test e2e --since REV`). A
//! scenario reaches the slices whose packages it imports, itself or through
//! the helpers beside it in `_e2e/`, and those its line `// covers: <slice>
//! …` names; `// covers: all`, or an import of the shell's source, whose
//! registry holds every slice, reaches them all. A diff reaches a scenario
//! where a slice it touches shares a feat with one the scenario reaches,
//! or where it changes the scenario's own file or a helper the scenario
//! imports, directly or through other helpers; another scenario's file, or
//! a removed one, reaches no other. It reaches every scenario where it
//! touches any other file outside a slice's package that a scenario may
//! read, a file in `_e2e/` no scenario imports among them
//! ([tests](../../../../../../_corpus/doc/architecture.md#tests)). The
//! other suites of `cella test --since REV` it picks by the same diff
//! ([`select`]): the slice tests of the slices sharing a feat with one it
//! touches, and the guards', the notary's, the CLI's, the tools' and the
//! pruned tree's where it touches what each reads.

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
#[derive(Debug, PartialEq)]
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
#[derive(Debug, PartialEq)]
pub struct Scenario {
    /// The slices it reaches.
    pub reach: Reach,
    /// Its own file and the helpers it imports, directly or through other
    /// helpers, each by its path from the repository's root.
    pub reads: BTreeSet<String>,
}

/// The scenarios of a run, by the path of each one's file from the
/// repository's root.
pub type Suite = BTreeMap<String, Scenario>;

/// What the scenario `file` reads and reaches, its helpers read from the
/// directory it sits in, each path taken from `root`.
pub fn scenario(root: &Path, file: &Path, tree: &Tree) -> Result<Scenario> {
    let dir = file.parent().unwrap_or(Path::new("."));
    let mut slices = BTreeSet::new();
    let mut all = None;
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
            } else if spec.starts_with("../") || spec.starts_with('#') {
                all.get_or_insert_with(|| format!("it imports the shell's {spec}"));
            } else if let Some(slice) = package(&spec, tree) {
                slices.insert(slice);
            }
        }
    }
    // Every file it reads, whatever it reaches, since a helper it imports
    // reaches it wherever the diff changes that helper.
    let reads = seen.iter().map(|p| rel(root, p)).collect();
    let reach = match all {
        Some(why) => Reach::All(why),
        None => Reach::Slices(slices),
    };
    Ok(Scenario { reach, reads })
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
        let mut rest = text;
        while let Some(at) = rest.find(lead) {
            rest = &rest[at + lead.len()..];
            if let Some(end) = rest.find(close) {
                out.push(rest[..end].to_owned());
                rest = &rest[end..];
            }
        }
    }
    out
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
/// root: a slice's package that slice; a file no scenario reads, a
/// markdown doc, the records, the research, the agents' settings, the
/// site, the diagrams, a tool only a check runs or a tools' test, none;
/// anything else, such as the app's core, the shell, the CLI, the
/// fixtures, the other tools, a manifest, a lockfile or the flake, every
/// slice. A file in an app's `_e2e/` is judged by what reads it before it
/// comes here ([`reaches`]).
pub fn touched(rel: &str) -> Reach {
    if unread(rel) || checked(rel) {
        return Reach::Slices(BTreeSet::new());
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
        None => Reach::All(format!("{rel} is outside a slice's package")),
    }
}

/// A file no test reads: a markdown doc, the records, the research, the
/// agents' settings, the site or the diagrams.
fn unread(rel: &str) -> bool {
    let first = rel.split('/').next().unwrap_or(rel);
    rel.ends_with(".md")
        || ["_corpus", "research", ".claude"].contains(&first)
        || rel.starts_with("apps/site/")
        || rel.starts_with("packages/diagrams/")
}

/// The tools only a check runs: the feat, SQL and UI checks and the
/// writes check, which `cella check` judges the tree by.
const CHECKS: [&str; 4] = [
    "tools/feat-check.mjs",
    "tools/sql-check.mjs",
    "tools/ui-check.mjs",
    "tools/writes.mjs",
];

/// A tool only a check runs, or a tools' test: what the tools' tests read
/// and no other suite does.
fn checked(rel: &str) -> bool {
    CHECKS.contains(&rel) || rel.starts_with("tools/_tests/")
}

/// Whether a file is in the core directory `dir` of an app,
/// `apps/<app>/core/<dir>/`.
fn in_core(rel: &str, dir: &str) -> bool {
    let parts: Vec<&str> = rel.split('/').collect();
    parts.len() > 4 && parts[0] == "apps" && parts[2] == "core" && parts[3] == dir
}

/// A suite of `cella test` a diff reaches by its files, the slice tests
/// and the e2e aside, which it reaches by its slices.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum Part {
    Guards,
    Cli,
    Notary,
    Tools,
    Pruned,
}

impl Part {
    /// Every part, in the order `cella test` runs them.
    pub const ALL: [Part; 5] = [
        Part::Guards,
        Part::Cli,
        Part::Notary,
        Part::Tools,
        Part::Pruned,
    ];

    pub fn name(self) -> &'static str {
        match self {
            Part::Guards => "guards",
            Part::Cli => "cli",
            Part::Notary => "notary",
            Part::Tools => "tools",
            Part::Pruned => "pruned",
        }
    }
}

/// The parts a file the diff touches reaches: the workspace's manifest or
/// lockfile, the flake or the guards' crate, which every part builds on,
/// all of them; the notary every part but the guards'; a tool only a check
/// runs or a tools' test the tools' alone; any other file outside a slice's
/// package that a test reads the CLI's, whose tests migrate core and seed
/// Lanterne, the tools', which read the tools and the fixtures, and the
/// pruned tree's, which is core alone; a slice's file and a file no test
/// reads none.
pub fn parts(rel: &str) -> BTreeSet<Part> {
    if unread(rel) {
        return BTreeSet::new();
    }
    if checked(rel) {
        return [Part::Tools].into();
    }
    let built_on = ["Cargo.toml", "Cargo.lock", "flake.nix", "flake.lock"].contains(&rel)
        || in_core(rel, "guards");
    if built_on {
        return Part::ALL.into();
    }
    match touched(rel) {
        Reach::Slices(_) => BTreeSet::new(),
        Reach::All(_) if in_core(rel, "notary") => {
            [Part::Cli, Part::Notary, Part::Tools, Part::Pruned].into()
        }
        Reach::All(_) => [Part::Cli, Part::Tools, Part::Pruned].into(),
    }
}

/// What a diff reaches of `cella test` but its e2e, which [`reaches`]
/// judges scenario by scenario.
#[derive(Debug, PartialEq)]
pub struct Selection {
    /// Each part it reaches, by the first file reaching it.
    pub parts: BTreeMap<Part, String>,
    /// The slices it touches, or every one and why.
    pub slices: Reach,
}

/// What the diff's files reach: the parts, by [`parts`], and the slices,
/// by [`touched`], every one where any file reaches them all.
pub fn select(files: &[String]) -> Selection {
    let mut chosen = Selection {
        parts: BTreeMap::new(),
        slices: Reach::Slices(BTreeSet::new()),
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

/// The feats a slice the diff touches is made of: the tree's where it
/// holds it, else, for a slice the diff removes, its name's.
fn feats(slice: &str, tree: &Tree) -> BTreeSet<String> {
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
fn in_e2e(rel: &str) -> bool {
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

#[cfg(test)]
mod tests {
    use super::{
        Part, Reach, Scenario, Suite, Tree, joined, package, parts, reaches, select, slice_reached,
        specs, touched,
    };
    use std::collections::BTreeSet;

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
            touched("apps/org/feats/contact/core/sql/contact.sql"),
            slices(&["contact"])
        );
        assert_eq!(
            touched("apps/org/grafts/contact-invoice/ts/src/api/x.ts"),
            slices(&["contact-invoice"])
        );
        assert_eq!(
            touched("apps/org/feats/party/feats/membership/core/ts/x.ts"),
            slices(&["membership"])
        );
        assert_eq!(
            touched("apps/org/feats/party/grafts/a-b/sql/x.sql"),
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
            "apps/org/core/feats/circle/sql/circle.sql",
            "apps/org/core/grafts/circle-policy/sql/x.sql",
            "apps/org/core/shells/web/src/lib/server/slices.ts",
            "apps/org/core/shells/web/_e2e/lanterne.ts",
            "apps/org/fixtures/lanterne/motion.toml",
            "apps/org/core/shells/cli/src/test.rs",
            "tools/seed.mjs",
            "pnpm-lock.yaml",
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
            "tools/feat-check.mjs",
            "tools/sql-check.mjs",
            "tools/ui-check.mjs",
            "tools/writes.mjs",
            "tools/_tests/writes.test.mjs",
        ] {
            assert_eq!(touched(f), slices(&[]), "{f}");
        }
    }

    fn reached(f: &str) -> Vec<Part> {
        parts(f).into_iter().collect()
    }

    /// Each suite but the slice tests and the e2e is reached by the files
    /// it reads: a slice's file reaches none, a check's tool and a tools'
    /// test the tools' alone, the notary every one but the guards', the
    /// guards' crate and the workspace's manifest every one.
    #[test]
    fn a_file_reaches_the_suites_that_read_it() {
        use Part::{Cli, Guards, Notary, Pruned, Tools};
        for f in [
            "apps/org/feats/contact/core/sql/contact.sql",
            "apps/org/grafts/contact-invoice/ts/src/api/x.ts",
            "apps/org/feats/contact/_tests/contact.test.ts",
            "_corpus/doc/architecture.md",
            "apps/org/core/notary/index.md",
            "apps/site/src/pages/index.astro",
        ] {
            assert_eq!(reached(f), [], "{f}");
        }
        for f in [
            "tools/feat-check.mjs",
            "tools/sql-check.mjs",
            "tools/ui-check.mjs",
            "tools/writes.mjs",
            "tools/_tests/writes.test.mjs",
        ] {
            assert_eq!(reached(f), [Tools], "{f}");
        }
        for f in [
            "apps/org/core/guards/rs/src/lib.rs",
            "Cargo.toml",
            "Cargo.lock",
            "flake.nix",
        ] {
            assert_eq!(reached(f), [Guards, Cli, Notary, Tools, Pruned], "{f}");
        }
        assert_eq!(
            reached("apps/org/core/notary/rs/src/lib.rs"),
            [Cli, Notary, Tools, Pruned]
        );
        for f in [
            "apps/org/core/shells/cli/src/test.rs",
            "apps/org/core/feats/circle/sql/circle.sql",
            "apps/org/core/shells/web/src/routes/+page.svelte",
            "apps/org/fixtures/lanterne/motion.toml",
            "tools/seed.mjs",
            "pnpm-lock.yaml",
        ] {
            assert_eq!(reached(f), [Cli, Tools, Pruned], "{f}");
        }
    }

    /// A diff in one feat reaches its slice tests and those sharing a feat
    /// with it, and no other suite; one touching core reaches every slice.
    #[test]
    fn a_diff_reaches_the_slice_tests_sharing_a_feat_with_it() {
        let t = tree();
        let feat = select(&files(&["apps/org/feats/contact/core/sql/contact.sql"]));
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
            "apps/org/feats/contact/core/sql/contact.sql",
            "apps/org/core/db/ts/src/index.ts",
        ]));
        assert!(matches!(core.slices, Reach::All(_)));
        assert!(t.keys().all(|s| slice_reached(s, &core.slices, &t).is_ok()));
        assert_eq!(
            core.parts.get(&Part::Pruned).map(String::as_str),
            Some("apps/org/core/db/ts/src/index.ts")
        );
    }

    /// A change to a check's tool reaches no scenario of the org's suite.
    #[test]
    fn a_check_s_tool_reaches_no_scenario() {
        let s = suite(Reach::All("covers: all".into()), &[]);
        for f in ["tools/feat-check.mjs", "tools/_tests/ui.test.mjs"] {
            assert!(reaches(&files(&[f]), X, &s, &tree()).is_err(), "{f}");
        }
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
            (at("x.test.ts"), Scenario { reach, reads: x }),
            (
                at("y.test.ts"),
                Scenario {
                    reach: slices(&["contact"]),
                    reads: y,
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
        let motion = files(&["apps/org/feats/motion/core/sql/motion.sql"]);
        assert!(on(&motion, slices(&["motion"])).is_ok());
        assert!(on(&motion, slices(&["membership-motion"])).is_ok());
        assert!(on(&motion, slices(&["contact-invoice"])).is_err());
        let graft = files(&["apps/org/grafts/membership-motion/sql/x.sql"]);
        assert!(on(&graft, slices(&["membership"])).is_ok());
        assert!(on(&graft, slices(&["contact"])).is_err());
        assert!(on(&motion, slices(&[])).is_err());
        assert!(on(&motion, Reach::All("all".into())).is_ok());
        let core = files(&["apps/org/core/db/ts/src/index.ts"]);
        assert!(on(&core, slices(&[])).is_ok());
        let doc = files(&["_corpus/doc/architecture.md"]);
        assert!(on(&doc, slices(&["motion"])).is_err());
        assert!(on(&doc, Reach::All("all".into())).is_err());
        let gone = files(&["apps/org/grafts/contact-motion/sql/x.sql"]);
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
        let both = files(&[X, "apps/org/feats/contact/core/sql/contact.sql"]);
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
                let Ok(scenario) = super::scenario(&root, p, &t) else {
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
        let contact = ran("apps/org/feats/contact/core/sql/contact.sql");
        assert!(contact.contains(&"contacts".to_owned()), "{contact:?}");
        assert!(!contact.contains(&"editor".to_owned()), "{contact:?}");
        assert!(contact.len() < names.len());
        assert_eq!(ran("apps/org/core/db/ts/src/index.ts").len(), names.len());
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
    }
}
