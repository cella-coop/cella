+++
title = "Analytics shell"
updated = 2026-12-19
+++

The analytics shell (`apps/org/core/shells/analytics`, package
`cella-analytics`) is what runs a scope's DuckDB 2.0 server, which reads
the views the slices publish and joins them
([the analytics shell](../../../../../_corpus/doc/architecture.md#the-analytics-shell)).
It is a Rust library of the workspace beside the cli shell, which starts
it ([`cella analytics`](../cli/index.md#commands)), and it depends on no
slice and on nothing of the CLI: DuckDB does the reads and the joins.

```
core/shells/analytics/
├── Cargo.toml
└── src/lib.rs     the shell: start, stop, its pid, its client, what it attaches
```

## What it is handed

`Shell::new` takes the data directory, `.data` or `CELLA_DATA`, and the
port it serves on, and keeps its state in `.data/analytics/<port>/`,
directories its group may write as it may the rest of `.data`: the
token it answers to, the SQL it starts with and a client attaches with,
what it attaches, all owner-only, its pid and its log. `start` takes the
database it attaches, one on the dev cluster by its port and name
(`Target::Dev`) or any by URL (`Target::Url`), which logs in as
`cella_analytics`, and how its token is made on first start, which the
CLI hands it as its own owner-only key write.

## What it does

`start` loads the extensions under `CELLA_DUCKDB_EXTENSIONS`, `httpfs`,
`quack` and `postgres_scanner`, attaches the database read-only, checks
its catalog for a migration's changes, answers to its token, then turns
off every access outside and locks its settings, serving over quack on
`127.0.0.1:<port>` alone; it runs in the background reading a fifo it
holds open, and is ready when it answers as `cella_analytics`, stopped
where it answers as any other role or not within 30 seconds. A port's
shell serves one database: a start where it runs reuses it only where it
attaches the database asked for, and is refused otherwise, saying what
it attaches, a URL without its password. `stop` ends it by its pid, only
while that pid is DuckDB's. `env` hands a server its address and its
token's file, `CELLA_ANALYTICS` and `CELLA_ANALYTICS_TOKEN_FILE`;
`client` is the DuckDB CLI connected to it.

## Tests

`src/lib.rs`'s tests check that a shell's directories are its group's
to write, one an earlier start made owner-only among them, and its
secrets its owner's alone, and that what it attaches is said without a
password, in a URL's user info or query and in a keyword string, quoted
or bare. The e2e scenario `analytics-shell` runs it through the CLI.
