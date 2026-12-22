use std::process::Command;

use crate::cli::Docs;
use crate::repo::Repo;
use crate::run::{Result, Steps, last_line};

/// The docs shell, `apps/docs`: Astro's dev server, or its static build
/// into `apps/docs/dist`.
pub fn run(repo: &Repo, steps: &Steps, command: Docs) -> Result {
    repo.install(steps)?;
    match command {
        Docs::Dev { port } => {
            println!("docs on http://localhost:{port}, dev mode");
            let mut dev = astro(repo);
            dev.args(["dev", "--port"]).arg(port.to_string());
            Steps::exec(&mut dev)
        }
        Docs::Build => {
            let mut build = astro(repo);
            build.arg("build");
            steps.run("docs", &mut [build], last_line)?;
            println!("built {}", repo.docs_dir().join("dist").display());
            Ok(())
        }
    }
}

/// The docs shell's `astro`, run from its directory, its telemetry off as
/// the site's is.
fn astro(repo: &Repo) -> Command {
    let mut cmd = Command::new("pnpm");
    cmd.current_dir(repo.docs_dir())
        .args(["exec", "astro"])
        .env("ASTRO_TELEMETRY_DISABLED", "1");
    cmd
}
