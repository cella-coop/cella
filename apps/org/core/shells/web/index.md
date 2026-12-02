+++
title = "Web shell"
updated = 2026-12-02
+++

The web shell (`apps/org/core/shells/web`, `@cella/org`) is the org
app's SvelteKit server and the pages it serves: the root layout around
every page, the routes, and the remote functions through which every
page reads and writes ([web](../../../../../_corpus/doc/architecture.md#web),
[remote functions](../../../../../_corpus/doc/architecture.md#remote-functions)).
Its end-to-end scenarios are in `_e2e/` ([tests](../../../../../_corpus/doc/architecture.md#tests)).

## Page loads

A page is measured in Chromium by Playwright, each load in a fresh
context, so every script is fetched as on a first visit, as the median
of five loads after one that warms the server, on Lanterne signed in as
Camille: the sign-in (`/sign-in`, signed out), home (`/inbox`), a
collection's list (`/projects`), a record's page (`/projects/halles-shop`)
and a settings page (`/settings/features/web`). For each it records the
first byte (TTFB), the first paint, the largest paint, when the page is
ready, which is when the root layout marks it hydrated
(`html[data-hydrated]`, every component of the route drawn and
listening), the script it runs and the fetches its script asks for
before it is ready. The server renders every page whole, so the largest
paint is the first. A move inside the app, a click on a link once a page
is ready, is measured from the click until the next page's heading is
drawn.

### The baseline

On 2 Dec 2026, locally on the box, the built shell (`cella build`) on
the dev cluster, at a load average of 9 to 12 on its sixteen cores; and
on the demo, app.cella.coop, from the box. Times are in milliseconds:

| Route | Local: TTFB | paint | ready | Demo: TTFB | paint | ready |
|---|---|---|---|---|---|---|
| sign-in | 36 | 92 | 156 | 181 | 376 | 449 |
| home | 121 | 208 | 301 | 475 | 680 | 776 |
| list | 163 | 268 | 376 | 486 | 716 | 807 |
| record | 224 | 312 | 466 | 846 | 1088 | 1320 |
| settings | 65 | 156 | 228 | 277 | 484 | 580 |

Every route runs the same 2.0 MB of script, 405 KB as sent, 310 KB of it
one chunk, and the record's page 190 KB more: as its body mounts, it
imports the live editor (`LazyState` in the body's `Body.svelte`),
which fetches Loro, 841 KB of WebAssembly, beside the page's own
hydration, and asks for one read of its own before it is ready; every other read a page makes the server
awaits as it renders it. The record's waterfall on the demo: its
document until 812 ms; its stylesheet and twenty modules at once, until
960 ms; the fonts; the record's own four modules, from 1073 ms; Loro,
from 1116 to 1184 ms; ready at 1320 ms. Moving inside the app on the
demo, the median of five: from home to the list 395 ms, from the list
to a record 643 ms, from the record to home 151 ms. The time is the
server's: the first
byte is about 60% of a signed-in page's time on the demo, and of the server's
time, the Node process's own is about 30 ms a page, the rest waiting on
Postgres.

The causes, ranked by what they cost the slowest page:

1. **A record's reads run one after another.** Its page reads the
   record, each of its extensions' data on it, about twenty reads for a
   project, its writes judged, its jumps counted, its links and its
   embeds, every one on the one connection its query borrowed, which
   Postgres runs one statement at a time: most of the record's
   first byte.
2. **Every read pays for the row-level policies.** A table's policy asks
   which circles the reader reads in (`circle.reads`, from their
   mandates), once for each table a statement reads, 2 to 5 ms each; a
   statement over many tables, as home's count of what waits on the
   reader is, pays it for every one: that count, which the shell reads
   on every signed-in page, takes about 45 ms, 14 of them planning.
3. **The shell's reads hold back the page's.** The root layout awaits
   the shell's read before any page under it starts its own, so every
   signed-in page waits on the count above first, about 45 ms.
4. **Every route runs the whole app's script**, the sign-in's too: the
   root layout imports every slice's client modules, so each page
   parses and runs 2.0 MB before it is ready, 60 to 110 ms locally.
5. **The record's page runs more.** It runs 190 KB more script than a
   list, and its live editor and Loro's WebAssembly load beside its
   hydration, sharing the browser's time with it: it is ready about
   50 ms after a list's, its paint to its ready, locally; how much of
   that is Loro's this profile does not tell.

### Fixed

A record's reads run at once (cause 1): its query lends each of its
reads a connection of its own (`borrowing` in `#lib/remote/serve.ts`,
`item.read` in `#lib/server/calls.ts`), the record and its extensions'
data first, then, once the record is read and so the reader's, its
writes judged, its jumps, its links and its embeds. Each read holds its
connection only while it runs, never while it waits on another: pages
share the pool's six connections and wait their turn for one, but no
read holds one while it waits for the next. The record's first byte,
the median of 41 loads on the same server, went from 210 ms to 130 ms
locally.

What is left is each under the margin a budget allows a route, four
times its measured time ([budgets](#budgets)), and each needs more
than a fix of the shell's: the policies' cost (cause 2) is
the trust model's, asking a reader's circles once a transaction in
place of once a table; the shell's reads holding back the page's (cause
3) is how async Svelte renders a layout's awaits; the whole app's script
on every route (cause 4) is the registry's, each slice's client modules
loaded by the routes that draw them; and the record's own (cause 5) is
the body editor's, which would load its live editor once the page is
ready.

## Budgets

`cella test perf` holds each main route to its budget in
`_e2e/perf.json` ([the CLI](../cli/index.md#commands)): the e2e scenario
`perf`, which measures as above, run alone, so no other scenario's load
is counted against it. A budget names three measures:

- `js`, the script the route runs, in bytes, counted once every script
  it asked for has come, a module a component imports as it mounts
  too, however slowly, set 5% over the measured,
  so a heavier bundle fails it whatever the box's load;
- `reads`, the fetches the route's script asks for before it is ready,
  counted as they are asked, so one still on its way counts, set to the
  measured count, so a read moved from the server to the browser, or a
  new one before the page is ready, fails it;
- `ready`, in milliseconds, set to about four times the measured median:
  the box runs other builders' gates beside it, so a time is only as
  steady as the load it shares, and the median of five, after a load
  that warms the server, takes the worst of that out, but not all of it.
  `ready` catches a page that becomes much slower, a read that waits on
  something new or a waterfall the server did not have; a smaller
  slowing is what the other two measures and this baseline are for.

A load that lands anywhere but its route, answers other than 200,
draws a read's error or misses a script that failed to come, by the
network or by its answer, is no measure, and fails the run, never
counted as a fast one. Each load keeps the timing of 10,000 fetches, past the
browser's 250, so a heavy route's scripts are all counted; one that
filled even that fails the run too. The budgets were
set on 2 Dec 2026 from the fixed shell, at a load average of 13 to 16:
ready at 157 ms for the sign-in, 331 for home, 385 for the list, 410
for the record and 234 for settings; 2.05 MB of script, the record's
2.24 MB; no fetch before ready but the record's two, Loro and its one
read. A budget is changed in the commit that changes what it measures,
with the new numbers in this section.

The budget's negative test is in the same scenario, which runs itself
again, as `cella test perf` runs it, on the record's page alone: its
document held back 500 ms past its `ready` budget, as a slower read on
the server would hold it, the run fails, naming the route and the
budget; with nothing holding it back, the same run passes.
