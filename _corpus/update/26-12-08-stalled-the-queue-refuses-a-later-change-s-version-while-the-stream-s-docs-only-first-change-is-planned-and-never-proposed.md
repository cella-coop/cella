---
title: "stalled: the queue refuses a later change's version while the stream's docs-only first change is planned and never proposed"
---

## Happened

stream/26-12-07-a-plural-call-is-one-notary-entry-signed-once-with-each-item-s-outcome change pqrrzwrsxpzplpxlwmvmkqpywxlmrnrp, the notary binding each write to one item, is built and pushed at af3a1739, and its gates passed there (cella-check, cella-test, site-check, 44.6 min; notary 47 of 47). Its release with an entry was refused: 'change wzkplqvnmrtxsoyuyqlkwnzvorpmsttx lands first'. That is the stream's first change, its docs hunk (f001a58), still planned. Changes 2 to 4 are built and none is merged.

## Next

Propose or land change wzkplqvnmrtxsoyuyqlkwnzvorpmsttx, the stream's docs-only first change, or let the dispatcher hand it out. Then changes 2 to 5, all built, gated and pushed, can be proposed in order.

