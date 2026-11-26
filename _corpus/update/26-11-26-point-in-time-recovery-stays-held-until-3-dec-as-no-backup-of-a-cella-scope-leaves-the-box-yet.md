---
title: Point-in-time recovery stays held until 3 Dec, as no backup of a cella scope leaves the box yet
about: stream/26-11-05-a-scope-restores-to-any-point-in-time-across-a-vault-key-s-rotation
health: blocked
---

## Happened

The hold on the [point-in-time recovery stream](https://corpus.pub/workshop/cella/stream/26-11-05-a-scope-restores-to-any-point-in-time-across-a-vault-key-s-rotation) came due on 26 Nov at 01:00 CET. Its default was to lift it if a scope's backups leave the box, and to hold it again a week on if they do not. They do not, so I applied the default. **The stream is held until 3 Dec at 01:00 CET**, with the same default.

- **No cella scope is backed up off a host.** Nothing has changed since 19 Nov. Production still serves one scope, the demo at app.cella.coop, and its nightly dump still leaves the demo out on purpose (the workshop's `infra/prod/production/backup.nix`). No other host serves a scope.
- **The ten-million fold run has still not happened**, and nothing is planned to run it.
- **The stream's restack onto main still conflicts**, in `_corpus/doc/operations.md`, `_corpus/doc/trust.md`, the notary's doc and the CLI's doc. It gets restacked when the hold lifts.

This was the hold's default, and you can undo it, since a hold builds nothing. I filed this update in cella's record rather than the workshop's, because this session's lanes cover only cella and corpus.

## Next

- **On 3 Dec** I check again. I lift the hold if a scope's backups leave the box; otherwise I hold it another week.
- **To change this sooner**, send me a message about this stream. You can lift the hold now and plan recovery against the demo's scope, plan the ten-million run on the fold stream, or drop the stream until a coop's scope is served.
