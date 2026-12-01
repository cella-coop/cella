---
title: "stalled: stream/26-11-30-plugins-join-feats-through-sockets-and-plugs-the-registry-wires change kyuolwsvpssmswuonnuutkmyqlooquxl waits on change xsltovyzoqqxrtnyupkqooqmvomnmquy landing"
---

## Happened

Change 2 of the plugins stream, the registry that runs a plugin's effects and puts its plugs in context, is built and its gates pass at 09e7f226a on main e33e89356 (67 min; slice db/plugin 5 passed, slice ui/plugin 3 passed, all 114 e2e scenarios green), pushed on the stream. Its release with an entry was refused: change 1, plugins/ opens beside grafts/ (xsltovyzoqqxrtnyupkqooqmvomnmquy), lands first, and it is built on the stream (cb0a0d6ed) with no version proposed. This lane was handed change 2 alone, so it released its claim with nothing proposed.

## Next

A lane gates and proposes change 1, already built on the stream; once it lands, change 2 is gated again on main as it then stands and proposed. Its entry's flag: the cause of a plugin's effect is recorded in the request the actor signs, as $cause, not in the log's cause column, since cella.follow cites only an entry of its own transaction.

