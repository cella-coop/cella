//! `cella`, the org app's root: the one entry point for development and
//! production. It orchestrates the tools where their logic lives — cargo,
//! cargo-pgrx, the Postgres binaries, pnpm and the node tools in `tools/` —
//! as subprocesses from the workspace root, one line per step.

mod backup;
pub mod call;
#[cfg(feature = "dev")]
mod check;
pub mod cli;
#[cfg(feature = "dev")]
mod clock;
#[cfg(feature = "dev")]
mod config;
mod data;
mod db;
mod demo;
#[cfg(feature = "dev")]
mod deploy;
mod device;
#[cfg(feature = "dev")]
mod docs;
pub mod fold;
mod key;
mod keychain;
#[cfg(feature = "dev")]
mod observed;
#[cfg(feature = "dev")]
mod overlap;
#[cfg(feature = "dev")]
mod pnpm;
#[cfg(feature = "dev")]
mod preview;
#[cfg(feature = "dev")]
mod pruned;
#[cfg(feature = "dev")]
mod reach;
#[cfg(feature = "dev")]
mod release;
mod remote;
mod repo;
pub mod run;
#[cfg(feature = "dev")]
mod scaffold;
mod scope;
#[cfg(feature = "dev")]
mod secret;
mod shell;
#[cfg(feature = "dev")]
mod site;
#[cfg(feature = "dev")]
mod test;
#[cfg(feature = "dev")]
mod tunnel;

#[cfg(feature = "dev")]
use cli::Ext;
use cli::{Algorithm, Command, Flag, Key, Log, Vault};
use repo::Repo;
use run::{Result, Steps};

pub fn dispatch(command: Command, verbose: bool) -> Result {
    let steps = Steps { verbose };
    match command {
        Command::Key {
            command: Key::Init { path, vault: false },
        } => key::create(&path),
        Command::Key {
            command: Key::Init { path, vault: true },
        } => key::vault(&path),
        Command::Key {
            command: Key::Extend { path },
        } => key::extend(&path),
        Command::Scope { command } => scope::run(command),
        Command::Device { command } => device::run(command),
        #[cfg(feature = "dev")]
        Command::Check {
            part,
            no_sql,
            since,
        } => check::run(&Repo::find()?, &steps, part, no_sql, since.as_deref()),
        #[cfg(feature = "dev")]
        Command::Db { command } => db::run(&Repo::find()?, &steps, command),
        Command::Analytics { command } => db::analytics(&Repo::find()?, command),
        #[cfg(feature = "dev")]
        Command::Ext {
            command: Ext::Build,
        } => db::ext_build(&Repo::find()?, &steps).map(|_| ()),
        Command::Migrate { url } => data::migrate(&Repo::find()?, &steps, url.as_deref()),
        Command::Backup { dir, url } => backup::backup(&Repo::find()?, &dir, url.as_deref()),
        Command::Restore {
            dir,
            db,
            url,
            erasures,
        } => backup::restore(
            &Repo::find()?,
            &steps,
            &dir,
            db.as_deref(),
            url.as_deref(),
            erasures.as_deref(),
        ),
        Command::Seed {
            fixture,
            scenario,
            url,
        } => data::seed(&Repo::find()?, &steps, &fixture, url.as_deref(), &scenario),
        #[cfg(feature = "dev")]
        Command::Scaffold { part, feat } => scaffold::run(&Repo::find()?, &steps, part, &feat),
        #[cfg(feature = "dev")]
        Command::Import {
            kind,
            file,
            actor,
            dry_run,
            url,
        } => data::import(
            &Repo::find()?,
            &steps,
            &data::Import {
                kind: &kind,
                file: &file,
                actor: &actor,
                dry: dry_run,
            },
            url.as_deref(),
        ),
        Command::Serve {
            port,
            prod,
            url,
            demo,
        } => {
            #[cfg(not(feature = "dev"))]
            if !prod {
                return Err(run::Fail::new(
                    "the dev server is a developer command, in a developer build alone; a host serves its scope with --prod",
                ));
            }
            shell::serve(
                &Repo::find()?,
                &steps,
                &shell::Serve {
                    port,
                    prod,
                    demo,
                    url: url.as_deref(),
                },
            )
        }
        Command::Mcp { server, agent } => {
            shell::mcp(&Repo::find()?, server.as_deref(), agent.as_deref())
        }
        Command::Demo { command } => demo::run(&Repo::find()?, &steps, command),
        Command::Build { app } => shell::build(&Repo::find()?, &steps, app.as_deref()),
        #[cfg(feature = "dev")]
        Command::Preview { command } => preview::run(&steps, command),
        #[cfg(feature = "dev")]
        Command::Registry { app, view } => {
            check::registry(&Repo::find()?, &steps, app.as_deref(), view.as_deref())
        }
        #[cfg(feature = "dev")]
        Command::Public => check::public(&Repo::find()?, &steps),
        #[cfg(feature = "dev")]
        Command::Flows => check::flows(&Repo::find()?, &steps),
        #[cfg(feature = "dev")]
        Command::Brand => check::brand(&Repo::find()?, &steps),
        #[cfg(feature = "dev")]
        Command::Docs { command } => docs::run(&Repo::find()?, &steps, command),
        #[cfg(feature = "dev")]
        Command::Site { command } => site::run(&Repo::find()?, &steps, command),
        #[cfg(feature = "dev")]
        Command::Release { command } => release::run(&Repo::find()?, &steps, command),
        #[cfg(feature = "dev")]
        Command::Test { only, since } => test::run(&Repo::find()?, &steps, only, since.as_deref()),
        Command::Fold {
            db,
            into,
            to,
            from,
            every,
            compare,
        } => fold::fold(
            &Repo::find()?,
            &steps,
            &fold::Fold {
                source: &db,
                into: &into,
                to,
                from,
                every,
                compare,
            },
        ),
        Command::Smoke { url, scope, site } => {
            let mut cmd = Repo::find()?.node("smoke.mjs");
            cmd.arg(&url);
            if scope {
                cmd.arg("--scope");
            }
            if let Some(site) = site {
                cmd.arg("--site").arg(site);
            }
            Steps::exec(&mut cmd)
        }
        Command::Log {
            command: Log::Verify { url },
        } => data::verify(&Repo::find()?, url.as_deref()),
        Command::Vault {
            command: Vault::Sweep { url },
        } => data::sweep(&Repo::find()?, url.as_deref()),
        Command::Vault {
            command: Vault::Rewrap { url },
        } => data::rewrap(&Repo::find()?, url.as_deref()),
        Command::Flag {
            command: Flag::On { feat, name, url },
        } => data::turn(&Repo::find()?, &feat, &name, true, url.as_deref()),
        Command::Flag {
            command: Flag::Off { feat, name, url },
        } => data::turn(&Repo::find()?, &feat, &name, false, url.as_deref()),
        Command::Flag {
            command: Flag::List { url },
        } => data::flags(&Repo::find()?, url.as_deref()),
        Command::Algorithm {
            command: Algorithm::Accept { alg, until, url },
        } => data::accept(&Repo::find()?, &alg, true, until.as_deref(), url.as_deref()),
        Command::Algorithm {
            command: Algorithm::Refuse { alg, url },
        } => data::accept(&Repo::find()?, &alg, false, None, url.as_deref()),
        Command::Algorithm {
            command: Algorithm::List { url },
        } => data::algorithms(&Repo::find()?, url.as_deref()),
    }
}

#[cfg(all(test, not(feature = "dev")))]
mod tests {
    use super::cli::Command;
    use super::dispatch;

    /// A host's `serve` refuses the dev server, which is a developer
    /// command; a developer build's would start it, so this runs in a
    /// host's build alone, as `cella check rust` runs it.
    #[test]
    fn a_host_s_serve_refuses_the_dev_server() {
        let serve = Command::Serve {
            port: 5173,
            prod: false,
            url: None,
            demo: false,
        };
        let refused = dispatch(serve, false).expect_err("a host's dev server");
        let msg = refused.msg.unwrap_or_default();
        assert!(msg.contains("developer build alone"), "{msg}");
    }
}
