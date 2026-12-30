---
name: cella-ui
description: Writing or changing a slice's client in cella's org app (a slice's client/ layer or any .svelte file under apps/org): its views by core's specs, the kit's components, immediate intent and the write path, hooks and state, sockets and plugs. Says the steps, the pages that state each rule and the check that refuses a mistake.
---

# A slice's client

A slice's client is its `client/` layer: the views the shell mounts, its
components and its hooks. Each rule this skill rests on is stated once,
on the page it links; [enforcement](../../../_corpus/doc/enforcement.md#the-rules)
lists the check that refuses each. `ui-check` and the specs and faces
checks run inside `cella check feats`, and svelte-check in `cella check
shell`.

## Its views

1. Declare each view by core's specs, `collection`, `page`, `card` and
   `dashboard` from `@cella/org-ui`, and export their handles from the
   slice's `./app` as `views`
   ([the client's api](../../../_corpus/doc/architecture/code.md#the-clients-api)).
2. Reach another slice by importing its handle, its socket or a plug it
   offers from its `./bindings`, never by a string
   ([IV. Composition](../../../_corpus/doc/architecture/axioms.md#iv-composition)).
3. Lay a record's page out by its page's layout, its tabs as handles
   ([the shell](../../../_corpus/doc/architecture/the-shell.md),
   [record page layout](../../../_corpus/doc/architecture/the-shell.md#record-page-layout)).
4. From a graft or a plugin, extend and plug only what its own feats
   offer
   ([plugins](../../../_corpus/doc/architecture/plugins.md)).

## Its components

1. Compose the kit's components alone; take a tone from the feat's
   `models/` map and an icon or a format from the kit
   ([remote functions](../../../_corpus/doc/architecture/package.md#remote-functions),
   [the UI core](../../../apps/org/core/libs/ui/index.md#components),
   [never native](../../../apps/org/core/libs/ui/index.md#never-native)).
2. A create form opens in New's dialog; a panel's key actions are its
   footer's ([panels](../../../apps/org/core/libs/ui/index.md#panels)).
3. Keep state in a hook's state class, never at module level, and import
   no server layer ([client state](../../../_corpus/doc/architecture/package.md#client-state),
   [hooks](../../../_corpus/doc/architecture/code.md#hooks)).

## Its writes

1. Post every write through the kit's write path, `WriteState`
   ([posting a write](../../../apps/org/core/libs/ui/index.md#posting-a-write)).
2. Predict each form's result on a record's page by the evolve of the
   slice it changes, `intends`; mark a create `creates` and a verdict
   `verdict` ([immediate intent](../../../_corpus/doc/architecture/code.md#immediate-intent)).
3. Read through the slice's calls; a route has no `load` of its own
   ([remote functions](../../../_corpus/doc/architecture/package.md#remote-functions)).

## Check it

1. `cella check feats` runs `ui-check`, the specs and the faces checks;
   `cella check shell` runs svelte-check; `cella check registry` matches
   every plug to its socket.
2. `cella test e2e <name>` holds a flow across slices.
3. Say a choice of design by its principles
   ([design](../../../_corpus/doc/conventions.md#design)).
