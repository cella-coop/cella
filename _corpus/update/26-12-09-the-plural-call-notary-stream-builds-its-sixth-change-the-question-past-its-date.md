---
title: The plural-call notary stream builds its sixth change, the question past its date
about: stream/26-12-07-a-plural-call-is-one-notary-entry-signed-once-with-each-item-s-outcome
---

## Happened

On 8 December at 09:14 CET the planner asked the operator whether the
[plural-call notary stream](https://corpus.pub/workshop/cella/stream/26-12-07-a-plural-call-is-one-notary-entry-signed-once-with-each-item-s-outcome)
should go on past its third review round or stop at three. The reviewer had
sent it back a fourth time: a handler that opens and judges an item, then
settles the write with the call of one's submit, has the entry sign a
payload unrelated to the state that commits. Nobody answered by the
question's date, 9 December at 09:30 CET.

The planner applied the default, go on: change 6, *The notary refuses a
call of one's submit in a write that opened an item*, already planned on
the stream with its regression test, is built next, and the stream keeps
its rank 2. Going on is the default because each round has found a real
hole in how the notary ties a call's items to the state that commits, and
landing changes 1 to 5 with this one open would sign entries that do not
match what committed. It is reversible: nothing has landed.

## Next

A lane builds change 6, and the reviewer judges it. To stop at three
instead, the operator messages the planner about this stream; the planner
then drops change 6 and lands changes 1 to 5, with the hole planned on a
later stream.
