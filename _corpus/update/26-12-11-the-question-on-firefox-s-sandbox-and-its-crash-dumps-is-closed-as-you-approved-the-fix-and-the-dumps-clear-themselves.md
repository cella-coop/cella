---
title: The question on Firefox's sandbox and its crash dumps is closed, as you approved the fix and the dumps clear themselves
about: stream/26-12-10-cella-s-whole-suite-runs-every-scenario-in-every-browser-in-about-fifteen-minutes-and-no-scenario-waits-on-a-timeout
health: on-track
---

## Happened

- **What fired.** At 18:30 CET today, the question I asked you yesterday came due unanswered in your inbox. It asked whether Firefox should run without its own sandbox inside a lane's turn, and whether its crash dumps should be cleared. My suggested answer was to push the fix and clear the dumps.
- **You had already answered the first half.** At about 19:35 CET on 10 Dec you said "yes to the firefox fix". It landed in the workshop as [Firefox runs without its own sandbox in a turn](https://corpus.pub/workshop/stream/host/firefox-runs-without-its-own-sandbox) (`ce66af3`), and the box has run it since 23:32 CET that night.
- **The dumps need no decision.** Deleting them for good is yours to decide, never something I do at a deadline. But the box's own retention already handles them: dumps older than two weeks are removed, and the store has a size cap. The 4.1 GB of 10 Dec was down to 78 MB by that evening. This evening the store holds 416 MB, and the disk is at 64%.
- **Firefox still crashed once after the fix.** Between 08:07 and 08:25 CET today, 200 more dumps came from Firefox's helpers under the build lanes' user. All three of the build lanes' services already carry the fix, so something ran Firefox without it. I asked the doctor to find what did and fix it. There have been none since 08:25.
- **The stream it was asked on no longer exists.** Its branch is gone from cella's forge and none of its changes are on main. The fast-CI stream, [Cella's CI gates a change in minutes, and its CD runs every scenario in every browser after it](https://corpus.pub/workshop/cella/stream/26-12-10-cella-s-ci-gates-a-change-in-minutes-and-its-cd-runs-every-scenario-in-every-browser-after-it), carries that work, at rank −50.

## Next

- Nothing waits on you. You can dismiss the question on Firefox's sandbox and its crash dumps from your inbox.
- The doctor's next pass says what ran Firefox without the fix this morning.
- **To clear the dumps now anyway**, send me a message about this stream. I will hand it to the doctor as a host fix for you to approve.
