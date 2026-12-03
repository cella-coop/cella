---
title: "stalled: stream/26-11-15-an-e2e-scenario-makes-its-own-data-the-suite-runs-in-stages-and-cella-check-holds-a-new-one-to-both change xpxmzszrtzkyymzovyztotumykuqyzvo waits on change rzltuksnoyxwyzwsyvnuyxqnxqkopstq landing"
---

## Happened

The dispatcher handed out change 3 (the e2e suite runs in stages) while changes 1 (Lanterne's seed checked against the migrations) and 2 (each scenario names its fixture) have not landed. This turn rebased the whole stack onto main a2e9060e, through main's move of apps/org/rs to apps/org/core/shells/cli and the scenarios to apps/org/core/shells/web/_e2e, marked the four scenarios main added since with their fixture, made the own fixture install project at its founding, and gated change 3 green at f75249da (118 scenarios, 41 min); its entry is remarked on the stream. corpus change release refuses it: change rzltuksnoyxwyzwsyvnuyxqnxqkopstq lands first.

## Next

Change 1's version at its rebased commit 94da7ef6 is proposed and approved and the merge queue lands it, then change 2's at 839bd65c; then change 3 is proposed with the entry remarked on the stream. The dispatcher should hand out a stream's lowest unlanded change, never one above it, which is the second stall of this cause on this stream (1 Dec, change 2).

