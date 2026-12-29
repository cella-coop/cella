+++
title = "The analytics shell"
updated = 2026-12-28
+++

# The analytics shell

Analytics are read apart from everything else, by the **analytics
shell**: a DuckDB 2.0 server per scope that reads the views the slices
publish in their analytical contracts ([above](sql.md#analytical-contracts))
and joins them. Every join across slices for a report happens there and
only there; a guard that decides a write stays in its slice, through the
notary, and the shell only describes.

It is a package of its own, `apps/org/core/shells/analytics/`, a Rust
crate of the workspace beside the cli shell ([the analytics
shell](../../../apps/org/core/shells/analytics/index.md)): what starts,
stops, checks and queries the server, the flake's DuckDB 2.0 with the
extensions it loads, with its settings and its state in
`.data/analytics/<port>/`. It assembles nothing of the slices and
depends on none: DuckDB does the reads and the joins. The CLI starts it
through that crate beside the Postgres cluster ([`cella
analytics`](../../../apps/org/core/shells/cli/index.md#commands)), handing
it the data directory, the port, the database it attaches and how its
token is made, and the crate imports nothing of the CLI. The port's
implementation is the org app's server's, which it holds through
`core/feats/analytics` ([the port](../../../apps/org/core/feats/analytics/index.md)).

The server attaches the scope's database read-only, logging in as
`cella_analytics` (`ATTACH … (TYPE postgres, READ_ONLY)`), with its
filters and its columns pushed down to Postgres and its catalog checked
for a migration's changes before it serves a cached one. It serves over
quack, DuckDB's client-server protocol, on localhost, to whoever holds its
token, `.data/analytics/<port>/token`, made owner-only on first start.
Before it serves, it turns off every access outside: no file read or
written, no other database attached, no extension loaded, and no setting
changed after ([trust](../trust.md#the-analytics-role)). DuckDB's remote
pushdown, which ships a whole query to Postgres, is a `CONNECT` to
Postgres and not an attach, so the shell does not use it: the joins
stay in the shell.

A feat or a page reads through **the port**, `core/feats/analytics`: it hands
the port a report, the views it reads, how they join, the fields, the
filters, the groupings and the measures, never SQL. The port checks it
against the catalog, the views the role reads and their columns, refuses
every field, join or value the catalog does not allow, and compiles it
to one statement. The shell's implementation runs it on a connection of
its own in one transaction, which the attach opens as one Postgres
transaction, repeatable read and read-only: it reads the log's head,
which the port publishes as `analytics.head`, the catalog and the report
on one snapshot, and stamps the result with that head. The org app's
server makes the implementation at assembly from what `cella` hands it,
and a feat calls the port it is handed: the `report` feat's server side
is made with it (`slice(port)`). Where `cella` hands no shell, a run
fails with why and a report's page says so.

In development `cella db start` starts the shell on the dev database at
`CELLA_ANALYTICS_PORT` (54343) after the cluster, `cella db stop` stops
it first, and `cella serve` starts it when it is stopped. A shell serves
the one database it attaches: a start on a port whose shell attaches
another is refused, so no start is answered from another scope's views
and head. A host runs it as a unit of its own beside Postgres
([operations](../operations.md#the-analytics-shell)).
