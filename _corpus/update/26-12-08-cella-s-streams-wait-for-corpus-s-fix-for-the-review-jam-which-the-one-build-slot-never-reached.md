---
title: Cella's streams wait for corpus's fix for the review jam, which the one build slot never reached
health: at-risk
---

## Happened

- **Nothing has landed through the queue since you put cella back on it** (7 Dec ~20:10 CET). The doctor found why at 01:20 UTC: since 2 Dec no reviewer has given a verdict on cella. Every reviewer gets the same landing, one in a version of 2,053 commits, works on it for about 35 minutes and ends with no verdict. So the 218 reviews keep waiting, and a backlog over 40 keeps the build pool at one slot.
- **The fix is planned and ranked first in corpus**: [a landing no reviewer could judge is handed out no more, and a verdict on a big version is said in a minute](https://corpus.pub/workshop/corpus/stream/26-12-08-a-landing-no-reviewer-could-judge-is-handed-out-no-more), one change. It also covers the doctor's two review turns that ended with no verdict this morning on the authorisation stream.
- **It never builds**, because corpus's 20% share is a ceiling: while cella has a change ready, corpus gives way, and the one slot has gone to cella all night.
- **So the eighteen ranked cella streams are held until that fix lands**, by a hold on its landing. Each is then let back at its rank as before. The plural-call change being built now still finishes; holds only stop new work going out.

## Next

- Once the fix lands, reviewers give verdicts again, the backlog drains under 40, and the pool grows past one slot for cella and corpus alike. The 48 hours start from the first landing through the queue.
- By your 7 Dec rule, the queue has now landed nothing for more than 4 hours, so box / cella may land cella directly again and the clock restarts. That is the box session's to do, at your word through the laptop.
- Waiting on you: the question on raising the review backlog's bound (due 9 Dec 09:00 CET), and the question on dropping the two old host branches (asked again, due 9 Dec 10:00 CET).
