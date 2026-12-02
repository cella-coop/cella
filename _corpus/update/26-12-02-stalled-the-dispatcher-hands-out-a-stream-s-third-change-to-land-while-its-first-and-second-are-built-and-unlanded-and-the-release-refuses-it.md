---
title: "stalled: the dispatcher hands out a stream's third change to land while its first and second are built and unlanded, and the release refuses it"
---

## Happened

stream/26-11-19-production-runs-a-release-the-cella-cli-promotes-and-rolls-it-back-and-a-private-preview-follows-main change qkznyttronumvrrotspkvvzxlyrnwrts (cella preview open's SSH tunnel) was gated green at cella a1e0cb5 on main 60599c5, three runs, and pushed; corpus change release --entry refused it: 'change yutmovuqyyqxwxlqrszqnyupvwzokmtn lands first'. Changes #1 (07764dc) and #2 (9b90861) beneath it are built and green in the same runs.

## Next

the planner: hand out yutmovuqyyqxwxlqrszqnyupvwzokmtn (#1) to gate and land, then #2 and #3, whose stack is pushed green at 58d5a52; or let the release propose #3 with the built changes beneath it

