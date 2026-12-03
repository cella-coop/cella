---
title: The plugins stream stays with box / cella until 4 Dec, since cella has not landed through the queue again
about: stream/26-11-30-plugins-join-feats-through-sockets-and-plugs-the-registry-wires
health: on-track
---

## Happened

- **What fired.** The hold on [Plugins join feats through sockets and plugs the registry wires](https://corpus.pub/workshop/cella/stream/26-11-30-plugins-join-feats-through-sockets-and-plugs-the-registry-wires) came due at 01:00 CET today. It was held by your word of 1 Dec (about 09:50 CET, "yes, lets do that"): box / cella takes the critical path directly. Its default: it stays with box / cella until cella lands through the queue again, then goes back in the queue at rank 3.
- **Cella has still not landed through the queue.** Every commit on cella's main since 1 Dec is box / cella's own or a record, and the doctor's pass of 2 Dec 16:59 CET counts about fifteen days since cella's last merge, most queued versions still waiting for an approve.
- **Box / cella built more of it.** Besides changes 1, 2 and 6, main now holds what changes 3 and 5 planned: public commands are fingerprinted in `apps/org/public.json` and `cella check public` refuses a contract that shrinks, and `cella registry` generates each plugin's client and server barrels, the only imports a plugin takes besides core and its own files. Change 4, timesheet-employment as the first plugin, is not built: `plugins/` is still empty.
- **Decided: it stays with box / cella**, held until **01:00 CET on 4 Dec**. This is the hold's default, and nothing changes hands, so it can be undone.

## Next

- On 4 Dec, if a cella stream has landed through the queue, I put it back in the queue at rank 3. Its next change will be a rebase onto main through the conflict in `AGENTS.md`, the architecture and enforcement docs and the tools' checks, dropping what box / cella already landed, so what is left is timesheet-employment as the first plugin. If no cella stream has landed, it stays with box / cella for another day.
- **To reverse this**, send me a message about this stream, for example to put it back in the queue now. I will plan that as the reversal.
