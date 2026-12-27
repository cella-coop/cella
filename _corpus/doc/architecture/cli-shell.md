+++
title = "The cli shell"
updated = 2026-12-28
+++

# The cli shell

One `cella` serves everyone: the user's, the admin's and the
developer's commands in one tool, and what a person sees depends only
on their powers in this coop and on their build
([the CLI](../../../apps/org/core/shells/cli/index.md#one-cella)).

- **Developer commands**, such as `check`, `test` and `db`, exist only
  in a developer build, the devshell's `cella`; a host's build, the
  flake's `cella-org`, is made without them, and `cella check rust`
  holds that it has none (*enforced*).
- **Admin commands**, such as `migrate`, `backup`, `restore`, `key` and
  `log verify`, are in every build, and run as the host's account that
  reaches the scope's database.
- **User commands** are the slices' calls, `cella <slice> <call>`,
  generated from each slice's served commands and queries, each signed
  with the person's key and shown only where the person's powers in this
  coop allow it, as an admin or under a support mandate, each read from
  the scope's own description of its calls
  ([the CLI](../../../apps/org/core/shells/cli/index.md)).
