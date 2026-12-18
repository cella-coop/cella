use std::ffi::OsString;
use std::process::ExitCode;

use cella_cli::cli::Cli;
use cella_cli::{call, dispatch};
use clap::Parser;

fn main() -> ExitCode {
    let args: Vec<OsString> = std::env::args_os().collect();
    let done = match call::routed(&args) {
        Some(words) => call::run(&words),
        None => {
            let cli = Cli::parse_from(args);
            dispatch(cli.command, cli.verbose)
        }
    };
    match done {
        Ok(()) => ExitCode::SUCCESS,
        Err(fail) => {
            if let Some(msg) = fail.msg {
                eprintln!("cella: {msg}");
            }
            ExitCode::from(fail.code)
        }
    }
}
