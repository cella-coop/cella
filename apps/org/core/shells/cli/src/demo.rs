use crate::cli::Demo;
use crate::data;
use crate::repo::Repo;
use crate::run::{Fail, Result, Steps, last_line};

/// The mock coop every founded demo is founded as.
const FIXTURE: &str = "lanterne";

/// The scope an unfounded template names, its address and its timezone, as
/// a seed names a founded one's: the notary refuses every write, the
/// founding's among them, while `cella.scope` is unset.
const UNFOUNDED_SCOPE: (&str, &str) = ("new.example", "Europe/Paris");

/// The demo: its templates, built from nothing on a cluster whose keys are
/// the demo's own, Lanterne's and the unfounded one, and the copies of
/// them each served scope is made from (`tools/demo.mjs`). Nobody is
/// served a template itself: it is closed to every connection once built,
/// and a copy is a database of its own, made from it by `CREATE DATABASE …
/// TEMPLATE` with the settings the template's database and roles carry
/// there.
pub fn run(repo: &Repo, steps: &Steps, command: Demo) -> Result {
    match command {
        Demo::Template {
            url,
            scenario,
            unfounded,
            again,
        } => {
            let story = (!unfounded).then_some(scenario.as_str());
            template(repo, steps, &url, story, again)
        }
        Demo::Copy { name, url, replace } => {
            let mut cmd = tool(repo, &url);
            cmd.args(["copy", &name]);
            if replace {
                cmd.arg("--replace");
            }
            steps.run(&format!("copy {name}"), &mut [cmd], last_line)
        }
        how @ Demo::Serve { .. } => serve(repo, &how),
    }
}

/// The template made afresh at `url`: dropped if it is there, created and
/// migrated; with a `story`, Lanterne founded in it and the scenario's
/// story played on it through the notary and the guards, as `cella seed
/// --scenario` plays it, and with none, never seeded or founded, its log
/// empty, so a copy's server shows the founding page, its database set to
/// the scope's address and timezone (`UNFOUNDED_SCOPE`), which every copy
/// carries, so the notary takes the founding; then marked a
/// template, closed to connections and labelled with the build and the
/// story that made it, or with `unfounded`. A template this build made so
/// already is left as it is, unless `again`.
fn template(repo: &Repo, steps: &Steps, url: &str, story: Option<&str>, again: bool) -> Result {
    let made = made_by(repo, story);
    if !again {
        let mut label = tool(repo, url);
        label.arg("label");
        if Steps::read(&mut label)?.trim() == made {
            match story {
                Some(s) => {
                    println!("the template is built already, by this build with the {s} story")
                }
                None => println!("the template is built already, by this build and unfounded"),
            }
            return Ok(());
        }
    }
    let mut renew = tool(repo, url);
    renew.arg("renew");
    steps.run("renew template", &mut [renew], last_line)?;
    data::migrate(repo, steps, Some(url))?;
    if let Some(story) = story {
        data::seed(repo, steps, FIXTURE, Some(url), &[story.to_owned()])?;
    } else {
        let (address, timezone) = UNFOUNDED_SCOPE;
        let mut scope = tool(repo, url);
        scope.args(["scope", address, timezone]);
        steps.run("scope template", &mut [scope], last_line)?;
    }
    let mut close = tool(repo, url);
    close.args(["close", "--made-by"]).arg(made);
    steps.run("close template", &mut [close], last_line)
}

/// What a template is labelled with: the tree that built it and the story
/// it plays, or `unfounded` and its scope's address where it plays none,
/// so a new build, another story, another scope or the other template is a
/// template to build again.
fn made_by(repo: &Repo, story: Option<&str>) -> String {
    let root = repo.root.display();
    match story {
        Some(s) => format!("cella demo template: {root} {FIXTURE} {s}"),
        None => format!(
            "cella demo template: {root} unfounded {}",
            UNFOUNDED_SCOPE.0
        ),
    }
}

fn tool(repo: &Repo, url: &str) -> std::process::Command {
    let mut cmd = repo.node("demo.mjs");
    cmd.env("DATABASE_URL", url);
    cmd
}

/// The demo's front, `tools/demo-serve.mjs`, in place of this process, so
/// a host's unit stops it, and it ends every copy, by signalling it alone.
/// Each visitor is served a copy of the template of their own and a server
/// on it, the built shell as `cella-server` runs it, on a socket of its
/// own, which the front starts, passes the visitor's requests to and
/// ends after it is idle; one opening `/found`, a copy of the unfounded
/// template, where it is given.
fn serve(repo: &Repo, how: &Demo) -> Result {
    use std::os::unix::process::CommandExt;
    let Demo::Serve {
        template,
        unfounded,
        server,
        options,
    } = how
    else {
        unreachable!("serve is handed Demo::Serve")
    };
    let server = match server {
        Some(s) => s.clone(),
        None => repo.shell_dir().join("build").display().to_string(),
    };
    let mut cmd = repo.node("demo-serve.mjs");
    cmd.args(["--template", template, "--server", &server]);
    if let Some(unfounded) = unfounded {
        cmd.args(["--unfounded", unfounded]);
    }
    cmd.args(options);
    let e = cmd.exec();
    Err(Fail::new(format!("demo serve: {e}")))
}
