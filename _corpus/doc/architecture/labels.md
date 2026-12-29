+++
title = "Labels"
updated = 2026-12-28
+++

# Labels

Every check below carries one label:

- **enforced**: a tool refuses a break. The label names the check: one
  of the `cella check feats` runs (`tools/feat-check.mjs` and, through
  it, `tools/sql-check.mjs`, `tools/writes.mjs`, `tools/powers.mjs`;
  `tools/ui-check.mjs`), or where it says so `cella migrate`, `cella
  test`, the registry as it loads, or the notary at run time. Each has
  its negative tests in `tools/_tests/`, which `cella test tools` runs,
  and [enforcement](../enforcement.md) lists them.
- **accepted**: ruled, not yet built; the docs say it, the code does
  not yet.
- **proposed**: not yet ruled.
- **convention**: review holds it; no tool sees it.

A check names the tool that holds it, or will once it is built; *no
tool yet* marks one no tool can hold today. A check holds no more than
its scope: what it cannot see is said beside it, as SQL built at run
time is beside `writes`.
