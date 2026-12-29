+++
title = "timesheet-employment"
updated = 2026-12-16
+++

A worker's months on their employment, from timesheet, its owner, to
employment, its host. It holds only a plug: timesheet's `hoursFor`, the
plug timesheet's `./bindings` offers, never its `HoursFor` component, in employment's
`panels` socket, so a worker's Work tab lists their months, a row for
each circle's, with who approved each, submitting their own open month
and approving someone else's submitted one. Its first plugin, it is the
pattern for each after it ([how a plugin
acts](../../../../_corpus/doc/architecture/plugins.md#how-a-plugin-acts)).

The owner serves the data and the socket passes it. Timesheet extends
core's people with a person's months and the two writes,
`timesheet:period:submit` and `timesheet:period:approve`, as any feat
extends a collection, so only timesheet reads its schema; employment's
`Panels`, on a worker's Work tab, draws each plug in `panels` with
`{ person, data }`, the person's address and its owner's own part of
the page. The plugin names neither feat's code: it imports only its
client barrel, `@cella/plugin/timesheet-employment/client`, which
`cella registry` writes, and core's `@cella/org-ui`.

It holds no SQL, commands, handlers or state, and has no server side:
it hooks no domain event. Whose time an entry is, within the worker's
employment, is a rule, which a plugin cannot hold; the
`employment-timesheet` graft keeps it
([graft](../../grafts/employment-timesheet/index.md)).

## Code

`ts/src/app/index.ts`, its `./app`: the tie, `timesheet-employment`,
with its one plug, which `cella registry` writes among the plugins of
the shell's client registry (`core/shells/web/src/lib/feats/registry.ts`)
wherever the coop installs timesheet and employment.

## Tests

The `people` scenario reads Inès's Work tab as the server draws it: a
row of its table for each of her circles' months, its month, circle and
standing, and her Submit, so an empty table fails it. The plugs' wiring
is core ui's (`core/libs/ui/ts/_tests/plugin.test.ts`).
