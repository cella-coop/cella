---
title: Cella is on corpus's queue now, two dash rulings lead it, and the lanes wait on 218 reviews
health: at-risk
---

## Happened

- **The start moved to now.** You, 7 Dec ~20:10 CET: "why not put everything back on corpus today already and start the test now?". The twenty-two cella streams that were held for Tue 09:00 are live in the queue tonight, in the order [the earlier update](26-12-07-cella-s-streams-return-to-corpus-s-queue-at-09-00-cet-on-tue-8-dec-twenty-four-of-them-ranked-for-the-lanes.md) gives. The 48 hours run from the first queue landing of real work.
- **One entry per call** (your dash ruling, ~20:20 CET) is its own stream, ranked first: [a plural call is one notary entry, signed once, with each item's outcome](https://corpus.pub/workshop/cella/stream/26-12-07-a-plural-call-is-one-notary-entry-signed-once-with-each-item-s-outcome), three changes: the docs, then the notary, then folds and replay. The every-call-is-plural stream waits for it to land.
- **Live write first** (your dash ruling, ~20:35 CET) is its own stream, ranked second: [expense's live write is load, decide, evolve, append, and its SQL folds stay replay's engine](https://corpus.pub/workshop/cella/stream/26-12-07-expense-s-live-write-is-load-decide-evolve-append-and-its-sql-folds-stay-replay-s-engine), two changes: the docs, then the handlers with replay equality. The older expense stream, whose first change said evolve replaces the folds, waits for it.
- **Corpus gets six streams back** that serve the queue's own flow: a change main already holds is never handed out, a held stream never withholds its base's change, a built change is proposed before the ones above it, the doctor lets a dead claim go, a failing check runs once more, and the dispatcher answers in seconds. The rest stay held as they were.

## Next

- **No lane can build yet.** The build pool waits: 218 landings wait on review against a bound of 40, and claude runs at 1.0%/h against its 0.4%/h pace. Left as is, the queue lands nothing and the 4-hour fallback trips. You have the question on raising the review backlog's bound in your inbox; my pick is to raise it until the backlog drains, since most of it is box / cella's landings, each reviewed as it landed. Unanswered by 09:00 CET, I ask again, as it is a cap.
