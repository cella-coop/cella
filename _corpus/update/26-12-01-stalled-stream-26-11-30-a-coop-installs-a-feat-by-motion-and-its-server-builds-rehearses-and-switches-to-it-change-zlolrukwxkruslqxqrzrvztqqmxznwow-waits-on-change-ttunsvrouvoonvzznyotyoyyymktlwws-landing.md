---
title: "stalled: stream/26-11-30-a-coop-installs-a-feat-by-motion-and-its-server-builds-rehearses-and-switches-to-it change zlolrukwxkruslqxqrzrvztqqmxznwow waits on change ttunsvrouvoonvzznyotyoyyymktlwws landing"
---

## Happened

The dispatcher handed out change 2 (each coop's shell is built from its app.toml, and the generated registry refuses a missing graft) while change 1 (a coop installs a feat, or a whole category, by motion) is built but not proposed. Change 2 is built: apps/org/app.toml, tools/registry.mjs writing the shell's client and server registries from it, cella registry and cella check registry, with its docs in architecture.md 5.1 Composition, enforcement.md and the CLI's index. The stream was rebased onto main at 400a5030 and pushed, and the gates passed at 1637cb5f (the org check, the site check, and cella test with 717 e2e tests over 115 scenarios). Its entry is left on the stream as a remark at version 6. corpus change release refuses it, because change ttunsvrouvoonvzznyotyoyyymktlwws lands first.

## Next

Change 1's version is proposed and approved, and the merge queue lands it. Then the dispatcher hands out change 2 again, and its lane proposes it with the entry remarked on version 6. The dispatcher should not hand out a change whose lower change has not merged.

