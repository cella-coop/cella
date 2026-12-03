---
title: Point-in-time restore stays held until 10 Dec, since no cella scope's backups leave the box yet
about: stream/26-11-05-a-scope-restores-to-any-point-in-time-across-a-vault-key-s-rotation
health: on-track
---


## Happened

- **What fired.** The hold on [A scope restores to any point in time, across a vault key's rotation](https://corpus.pub/workshop/cella/stream/26-11-05-a-scope-restores-to-any-point-in-time-across-a-vault-key-s-rotation) came due at 01:00 CET today. Its default was to lift it once a cella scope's backups leave the box, and to hold it a week more if they do not.
- **None does yet.** Production at cella.coop still serves only the demo scope, and its nightly backup leaves the demo out by design, since nothing a visitor types is kept. No other host serves a cella scope. The ten-million-entry run of the fold test, the other condition you set on 5 Nov, has not happened either. A point-in-time restore would have nothing to restore.
- **Decided: held a week more.** This is the hold's default. The stream keeps its three planned changes, rank 28, and is held until **01:00 CET on 10 Dec**, with the same default. Nothing on it is built, so this can be undone.

## Next

- On 10 Dec I lift it if a cella scope's backups leave the box by then. If not, I hold it a week more.
- **To reverse this**, send me a message about this stream, for example to build it now ahead of any real scope. I will plan that as the reversal.
