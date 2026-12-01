---
title: Expense's state questions are settled by today's answers, and its second stream builds once the first lands
about: stream/26-11-30-expense-s-state-is-evolved-from-its-events-its-calls-are-plural-and-its-shells-are-generated
---

## Happened

On 30 Nov the planner asked the operator four open state questions from the v94 architecture page, for [expense's second stream](https://corpus.pub/workshop/cella/stream/26-11-30-expense-s-state-is-evolved-from-its-events-its-calls-are-plural-and-its-shells-are-generated). Its pick was to build with today's answers. The question came due at 21:00 UTC (22:00 CET) on 1 Dec with no answer. Nothing is live, migrations are rewritten in place until launch, and each answer is a choice of design that a later change can reverse, so the planner applied the pick:

1. **Two writes are kept from clashing by a version check on append.** An append is refused where the stream's version moved since its load. The load is not locked.
2. **Queries read SQL views through the drivers.** Evolve does not keep tables current for them.
3. **A graft's decide is run by the feat's handler,** calling it through a socket. The shell does not chain sockets.
4. **Who reads a row stays Postgres's row-level security,** never TypeScript.

The stream carries these answers as a remark its builder reads. The fifth question, whether membership is a tenure of the member role in the assembly circle, belongs to v94 step 2, which is not planned yet, and is not decided here.

The stream was held on the question. It is now held on the landing of [the pilot's first stream](https://corpus.pub/workshop/cella/stream/26-11-30-expense-lives-in-its-layers-its-sql-behind-ports-and-its-guards-written-as-rules), since evolving expense's state, plural calls and generated shells all build on the layers, ports and rules that stream lays down. When it lands, the hold lifts and the second stream builds at rank 2.

## Next

- Expense's first stream lands at rank 1, then the second builds: evolve in shared/models, plural calls, generated shells.
- The operator reverses any of the four answers with a message to the planner about this stream; the planner plans the reversal as the stream's next change, or rewrites a change not yet built.
