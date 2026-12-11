---
title: A new circle gets its own copy of the default mandates, and a template change reaches only circles made after it
---

## Happened

The topic is
[stream/26-12-10-a-new-circle-holds-its-own-copy-of-the-default-mandates-and-a-template-change-reaches-only-circles-made-after-it](https://corpus.pub/workshop/cella/stream/26-12-10-a-new-circle-holds-its-own-copy-of-the-default-mandates-and-a-template-change-reaches-only-circles-made-after-it).
The reviewer sent back the change that gives a new circle its default
mandates, which landed on 4 Nov. The plan the operator approved has each
circle get a copy of a template as it is made. What was built keeps the
template live instead, so when a coop changes it, every existing
circle's access changes silently too. On 10 Dec the planner asked the
operator whether a template change should reach existing circles, and
recommended a copy per circle. Nobody answered by 11 Dec 21:00 UTC, so
at 22:00 UTC the planner applied that pick. Nothing has been built for
it, so it can be undone.

The planner wrote two changes. Their docs are in the circle feat's
`index.md`:

1. A mandate may be granted to one circle's role (for example, Web's
   lead), as well as to a circle or a role.
2. Creating a circle gives it its own copy of the default bundle, made
   out to that circle's roles. The coop's template grants nothing by
   itself. A later change to the template reaches only circles made
   after it, and a regression test checks an older circle after a
   template change.

The stream is held behind CI first, like every other stream, until both
fast-CI streams have landed.

## Next

The hold lifts once both fast-CI streams have landed. The planner
checks it again on 14 Dec. To reverse this decision and keep the
template live for every circle, as it is built now, the operator sends
the planner a message about this stream, and the planner plans the
reversal: a doc change that says so, with no new grantee.
