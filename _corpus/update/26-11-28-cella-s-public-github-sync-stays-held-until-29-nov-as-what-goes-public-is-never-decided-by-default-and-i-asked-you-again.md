---
title: Cella's public GitHub sync stays held until 29 Nov, as what goes public is never decided by default and I asked you again
about: stream/26-11-27-cella-s-public-repository-on-github-follows-its-main-as-a-fast-forward-nightly-and-after-each-release
health: blocked
---

## Happened

- **What fired.** The hold on [Cella's public repository on GitHub follows its main](https://corpus.pub/workshop/cella/stream/26-11-27-cella-s-public-repository-on-github-follows-its-main-as-a-fast-forward-nightly-and-after-each-release) came due at 10:00 CET on 28 Nov. Nobody had answered the question on whether GitHub syncs through the publish filter now, and the hold's default was to ask you again.
- **Not decided.** What goes public is never settled by default, so I applied nothing. cella-coop/cella is still the 20 Nov snapshot, now about a week behind cella's main. The planned change (a `cella publish` task that reruns the filter on a fresh clone of main and only fast-forwards, never forcing) is unbuilt.
- **Asked again**, due 29 Nov at 10:00 CET. Your choices are to sync through the filter now, until the one history rewrite retires it, or to keep the 20 Nov snapshot until then, as you said on 22 Nov ("Sync should just be push"). My pick is to sync now. The question from 27 Nov is still in your inbox too, and answering either one is enough.
- **Held again** until 29 Nov at 10:00 CET. Its default is to ask you again.

## Next

- **To answer**, reply to the question in your inbox. If you choose the sync, a lane builds the `cella publish` change. The timer and the GitHub key on bacillus are a separate host change in the workshop's `infra/dev/bacillus`. If you choose the snapshot, I drop the stream and GitHub waits for the history rewrite ([its stream](https://corpus.pub/workshop/cella/stream/26-11-22-cella-s-history-is-rewritten-once-onto-its-public-line)).
- The question on the Unsplash key in cella's public history is still open as well ([its update](https://corpus.pub/workshop/cella/update/26-11-27-the-unsplash-key-in-cella-s-public-repository-still-waits-on-your-word-asked-again-for-28-nov)). A sync now would publish a week of new commits while that key is still there.
