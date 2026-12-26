---
title: Accounts
description: The chart of accounts, the months the books are kept in, the statutes' capital terms and each member's capital account.
feats: [account]
sidebar:
  order: 1
---

Accounts holds the org's chart of accounts, the months its books are kept in, the statutes' capital terms, and each member's capital: what they subscribe, pay in and draw, and what they are repaid once they leave. An account keeps no balance of its own: its balance is the sum of the lines the [journal](/books/journal/) posts to it.

## What you see

**Accounts** is the chart as a table, by code, grouped by kind: asset, liability, equity, income and expense. Each row shows its code, its name and its balance. The list's status reads **trial balance agrees** when every entry in the journal balances, **trial balance off** when not.

An account's page shows its **Kind**, a **Cash** pill on an account that holds the org's money (the bank, a till), a **Frozen** pill on a departed member's capital, and its **Holder**. Its **Overview** opens on its debits, credits, balance and latest lines; the **Ledger** tab lists every line posted to it. Its notes, a free discussion, sit below.

**Periods** lists the months of the books, the latest first, grouped open and closed. A period's page shows its **State** and **Closed on** day; its **Overview** sums its entries, and its **Entries** tab lists every entry dated in it.

**Capital** lists the statutes' capital terms: the day each applies from, a share's value, and whether it is **governing**, **to apply** or **replaced**. A terms page opens on its **Clauses**, as figures and then as a sentence: a share's value, the least subscription, the instalments it is paid in, and how one who leaves is repaid, with the interest the capital earns at most where the terms set one. It links the motion that adopted it.

A member's page shows their **Draw limit** among its figures and, under **Membership**, their capital: subscribed, shares, share value, account and whether it is open or frozen; their subscription and payments in; their draws; their instalments from pay; and, once they leave, their repayments.

In Lanterne the chart is part of the French one: `512` is the bank at Crédit Coopératif, its one cash account; each member holds a capital account under `1013`, from `101301` to `101310`; Paul's `101311` is frozen since he left.

In an org whose province adds a second sales tax, the chart holds an
account for each tax: a Quebec org has `2200` for the GST or HST it
owes and `2210` for the QST, and `1250` and `1260` for what each is
owed back.

There is no form to add an account by hand. A member's capital account opens when they subscribe, and books carried over from another tool open the accounts they name ([imports](/work/imports/)).

## How to open a month

Entries post only into a month the books hold and that is open.

1. Open **Periods** and press **New** (or `c`).
2. Press **Open** *month*: the form offers the month after the latest, as **Open 2027-01**.

The month shows in the list once it settles. Opening a month already open changes nothing.

## How to close a month

1. Open the month's page in **Periods**.
2. Press **Close the month**.

The page shows it closed on the day at once; if the close is refused, it returns as it was and says why. A closed month takes no new entries and never reopens: a correction to it is an entry dated in the first open month. In Lanterne, July to September 2026 are closed and October to December are open; Julien, who holds the finance role, closes each month in the first week of the next.

## How to adopt capital terms

Members adopt capital terms as a rule, by [motion](/deciding/motions/), like any [policy](/starting/policies/). The rule's wording marks a share's value, the fewest shares an associate subscribes, the most monthly instalments they pay them in, the months after leaving before the first repayment, and the number of yearly repayments; it may mark a highest rate of interest too. Once the motion passes, the app copies the rule into terms that govern from the day it applies. Adopted terms never change; later terms replace them from their own day.

Lanterne's founding assembly adopted rule `m-2021-001/43`: a share is worth 50 €; an associate subscribes at least 20 shares and pays them in at most 10 monthly instalments; one who leaves is repaid from 12 months after leaving, in 3 yearly repayments.

## Joining: subscribing capital

When a motion admitting a member passes, their subscription follows by itself: a capital account opens for them, the next code under `1013`, and their shares are called at the day's share value. If the subscription is refused, the admission falls with it. A motion asking fewer shares than the minimum, or dated in a closed month, is refused already when it is proposed. In Lanterne, Inès's 20 shares, 1 000 €, are subscribed as the motion admitting her closes.

## How to record a payment in

1. Open the member's page, **Membership** tab.
2. Under **Subscription**, enter the amount in **Paid in** and press **Record a payment**.

The form shows while something is left to pay. An associate may instead pay from their pay: on their own page, under **Instalments from pay**, they enter a number of **Instalments**, at most what the statutes allow less those already withheld, and press **Spread from my pay** ([payslips](/work/payslips/)).

## How to draw on your account

1. Open your own page, **Membership** tab.
2. Under **Draws**, enter the **Amount** and press **Draw**.

The bank pays you and the draw counts against your limit; **Left to draw** shows what remains. The form shows only on your own page, while your account is not frozen and something is left. In Lanterne each member may draw up to 500 €.

## Leaving: freezing and repaying capital

When a member leaves, by a motion that excludes them or by their own withdrawal, their capital accounts freeze for good and take no draw. What they held moves to what the org owes them, what they had not paid of their subscription is cancelled, and their repayments are drawn up as the terms governing the day they left say. Their page then lists **Repayments**, each with the day it falls due.

To pay one, press **Pay repayment** *n* under **Repayments**. It shows repaid at once. Repayments are paid in their turn and not before their day; when all are paid the section reads **Repaid in full.** Paul left Lanterne on 30 November 2025: his 1 500 € is repaid 500 € a year on 30 November 2026, 2027 and 2028.

## Who may

Each action needs a power, granted by a mandate or a collective mandate the org adopts by motion, or by law for what the org's legal form gives every person ([circles](/starting/circles/)).

- **Open or close a month**: `close-period`. In Lanterne, the finance role.
- **Record a payment in**: `record-receipt`, and `record-entry` over the entry's circle. In Lanterne, the finance role.
- **Pay a repayment**: `repay-capital`, and `record-entry` over the entry's circle. In Lanterne, the finance role.
- **Draw**: `draw-account`, on your own account only. In Lanterne, the members of the assembly.
- **Spread from your pay**: `spread-capital`, on your own account only. In Lanterne, the members of the assembly.
- **Adopt terms, subscribe on admission, freeze and withdraw on exclusion**: the motion that adopts the rule, admits or excludes the member, carried out by whoever closes it.
- **Freeze and withdraw your own capital**: `withdraw-membership`, once you have withdrawn: every person, by law, over their own, where the org's legal form gives it, as in Lanterne.
- **Write notes** on an account, a month or terms: `discuss` in its circle, and you must be able to read it.

A capital account, and its payments, draws and repayments, shows only to its member and to whoever holds `repay-capital`, `record-entry`, `carry-books`, `close-period` or `distribute-surplus`. Every other account shows to anyone.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*month* is not over until *the day after it ends*" | Close it on that day or later. |
| "*month* closes after the periods before it, and *n* of them are open" | Close the earliest open period first. |
| "*month* leaves a gap: the books would hold *n* periods over *m* months, and they follow one another with no gap" | Open the month after the latest, or before the first. |
| "*month* is closed: *entry* cannot post into it" | Date the entry in an open month. |
| "the actor holds draw-account by no mandate covering *circle*'s records: … over its holder's own records alone, and the write concerns another person's" | Sign in as the member who draws. |
| "the member's capital account *account* is frozen" | Draw nothing until it is repaid. |
| "a draw of *amount* cents brings what the member drew to *total* cents, past their draw limit of *limit* cents" | Draw no more than is left of it. |
| "a payment of *amount* cents exceeds what the member owes on their subscription, *owed* cents" | Pay in no more than they owe. |
| "the member's repayment *n* falls due on *day*" | Pay it from the day it falls due. |
| "*n* shares are fewer than the *minimum* the capital's terms ask, by *rule*: ask at least *minimum* shares" | Propose the motion again with at least the minimum. |
| "no adopted terms value a share on *day*: the members adopt the capital's terms by motion first" | Adopt capital terms by motion. |
| "*month* is closed, so nothing subscribed on *day* posts into it: the first open month is *month*" | Admit them on a day whose month is open. |
| "the capital's terms repay a departing associate *n* months after the exit: a SCOP repays within five years" | Repay within 60 months of leaving. |
| "the capital's terms replace the latest, *rule*, which apply from *day*: a rule replacing them names them and applies on or after that day" | Name the terms to replace and propose again. |
| "no terms govern the day they exited, *day*" | Adopt capital terms for that day. |

## Where it connects

- [Journal](/books/journal/): every line posts to an account of the chart; money leaves a cash account only through the writes made for it, a supplier payment, a draw, an expense paid back or a pay run.
- [Reports](/books/reports/): the financial statements, drawn from the chart over its months, quarters and years.
- [Returns](/books/returns/): the rate of interest the capital earns, and the shares a worker's part of the work share buys, credited to their capital account.
- [Membership](/work/membership/): admissions and exits, which open, freeze and empty capital accounts.
- [Payslips](/work/payslips/): instalments on a subscription withheld from pay.
- [Imports](/work/imports/): books carried over from another tool, opening the accounts they name.
