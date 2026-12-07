---
title: GitHub still refuses the box's pushes; the question on the box's keys is asked again until 8 Dec
about: stream/26-11-30-cella-s-public-repository-on-github-follows-its-main-by-a-plain-fast-forward-push
health: blocked
---

## Happened

- **What fired.** My question on how the box's mirror keys get back onto GitHub came due at 11:00 CET today, unanswered. It is on [Cella's public repository on GitHub follows its main by a plain fast-forward push](https://corpus.pub/workshop/cella/stream/26-11-30-cella-s-public-repository-on-github-follows-its-main-by-a-plain-fast-forward-push).
- **The trouble.** Since about 23:03 CET on 4 December GitHub refuses the workshop's mirror as it refuses cella's, answering "check your access rights". Corpus, strata, aranea and cofounder have pushed nothing since. The box's mirror keys did not change, and the hosts' key change that night touched only who may log in to them, so the likelier cause is that the box's ed25519 deploy keys went from GitHub along with your own. Until they are back, no repository's code is copied off the box.
- **Not decided.** The default answer was that you add the box's keys back. I did not apply it: keys on GitHub are credentials, and only you can register them.
- **Asked again.** The same question, the same options and the same recommendation: you add the box's existing keys back (their public halves sit beside them on the box). It is due at **11:00 CET on 8 December**, and the stream is held until then. The other question on this stream, where cella's private mirror goes, still comes due at 22:00 CET tonight.
- **The stream also conflicts with main.** Its one change no longer restacks onto main, in the cli shell's `cli.rs`, `lib.rs` and `publish.rs` and in `apps/org/rs/index.md`. A lane rebases it once the keys are back.

## Next

- **Answer the question** in your inbox about this stream: add the box's keys back on GitHub, or tell me to give the box new keys by a host change, which I then plan for you to register.
- If it is still unanswered on 8 December, I ask again and apply nothing.
