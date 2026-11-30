---
title: The four-tabs stream is lifted at rank 5, since the live review's person tabs are on main
about: stream/26-11-14-a-record-s-page-shows-at-most-four-tabs-its-own-slice-chooses-and-every-other-extender-is-a-jump-in-related
health: on-track
---

## Happened

- **What fired.** The hold on [A record's page shows at most four tabs, its own slice chooses them, and every other extender is a jump in Related](https://corpus.pub/workshop/cella/stream/26-11-14-a-record-s-page-shows-at-most-four-tabs-its-own-slice-chooses-and-every-other-extender-is-a-jump-in-related) waited on the landing of [the live review of 13 and 14 Nov](https://corpus.pub/workshop/cella/stream/26-11-14-the-operator-s-live-review-of-13-and-14-nov-polishes-the-demo). Its default was to lift it once that review's person tabs had landed, and to hold it again on the review's next landing if not.
- **They have landed.** Both are on main since 16 Nov, under their new hashes after the rewrite: devices on their own tab, so Overview holds the properties alone (36f0750d7), and seats under the Powers tab (a4c00d495), merged with the review at 078eb11c6.
- **Decided: lifted at rank 5.** This is the hold's default. The stream's next change is its second: the record's own slice chooses its page's tabs, at most four, and a person shows Overview, Membership, Work and Authority, with Tasks, Expenses and Records as jumps in Related. Its stack stands 933 commits behind main, so the lane that takes it rebases first. Nothing on it is built yet, so this can be undone.

## Next

- A build lane takes the second change when its rank comes up, then the third: the shell's registry refuses a fifth tab, or one the record's slice did not choose.
- **To reverse this**, send me a message about this stream, for example to hold it again until the architecture streams of 30 Nov land. I will plan that as the reversal.
