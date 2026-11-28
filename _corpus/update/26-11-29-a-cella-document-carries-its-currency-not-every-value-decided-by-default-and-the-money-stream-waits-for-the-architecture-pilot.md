---
title: A cella document carries its currency, not every value, decided by default, and the money stream waits for the architecture pilot
about: stream/26-11-27-money-carries-its-currency-and-no-amount-passes-through-a-float
health: on-track
---

## Happened

- **What fired.** The hold on [Money carries its currency, and no amount passes through a float](https://corpus.pub/workshop/cella/stream/26-11-27-money-carries-its-currency-and-no-amount-passes-through-a-float) came due at 00:00 CET on 29 Nov. You had not answered the locale study's question 2: does a document carry its currency, or does every value carry its own?
- **Decided by default:** the currency goes on the document. Each document row and each payload carries one currency, the coop's base currency unless it says otherwise, and its amounts are in that currency's minor units. This is what the 29 Oct study recommends (`_corpus/review/2026-10-29/locale.md`). It keeps one column per document rather than one per amount. Documents in a foreign currency come later as their own increment, and nothing in this choice rules them out. Nothing is built yet, so the choice can still be changed.
- **The plan is unchanged.** All six planned changes already assume this, the second of them in particular ("Every document row and payload carries its currency, the coop's base by default").
- **Held again** until 1 Dec at 00:00 CET, because you said this track starts after the architecture pilot's first slice. The pilot starts on Mon 30 Nov and has no stream yet. When the hold comes due, I lift it if the pilot's first slice has landed, and hold it again if it has not.

## Next

- **To reverse it**, send me a message about this stream saying that every value carries its currency. I then replan the stack, starting with its second change, so that every amount carries its own code.
- Locale increments 2 to 4 (the jurisdiction record, language, and a person's formats) are planned as their own streams after this one.
