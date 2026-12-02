---
title: The one-cella-CLI stream goes back in the queue, since its twin built only the first of its five changes
about: stream/26-11-30-one-cella-cli-an-mcp-shell-and-agents-that-act-as-people-with-operators
health: on-track
---

## Happened

- **What fired.** The hold on [One cella CLI, an MCP shell, and agents that act as people with operators](https://corpus.pub/workshop/cella/stream/26-11-30-one-cella-cli-an-mcp-shell-and-agents-that-act-as-people-with-operators) came due at 01:00 CET today. It was held because its five changes were said to be built already on a twin branch (`…-built`), so no lane would build them twice. Its default: the twin's four remaining changes land from it, and this stream is then dropped as landed by its twin.
- **The twin holds only one built change.** Change 1, one `cella` for the user's, the admin's and the developer's commands, is built and on main since 1 Dec (b9ce8f5). Changes 2 to 5 on the twin are empty commits: their titles and change ids, with no docs and no code. Nothing of them can land from it, so the default rests on something that is not so.
- **Decided: the hold is lifted and the stream builds its own four changes**, at its rank, 7. That is what the default meant to reach (each change built once and landed), and it can be undone. Its next change is 2:
  2. an agent is a core person of kind agent, with its own key, its operator and its mandates;
  3. votes, approvals, payments, employment and membership commands are human-only, and the notary refuses an agent there;
  4. the MCP shell serves the served commands and queries as few broad tools, each agent's token scoped to its mandates;
  5. support is a mandate granted by motion: scoped, time-limited, revocable and held by named outside identities.

## Next

- A build lane takes change 2 once the queue reaches rank 7. Box / cella keeps the critical path (plugins and the reference index) and this stream is not on it.
- The twin branch carries nothing this stream lacks; it can be deleted once change 2 lands.
- **To reverse this**, send me a message about this stream, for example to give it to box / cella or hold it again. I will plan that as the reversal.
