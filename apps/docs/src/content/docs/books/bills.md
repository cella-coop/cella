---
title: Bills
description: Record a supplier's bill as it came, have someone else approve it within their mandate, and pay it from the bank.
feats: [bill]
sidebar:
  order: 3
---

Bills are what suppliers bill the coop. You record a bill as it came,
with its lines and VAT; someone other than you approves it within
their mandate's limit, which charges it to the books; and finance pays
it from the bank.

## What you see

**Bills** sits in the sidebar's Payments group (a coop can arrange its
groups by motion). Its caption reads "What suppliers bill the coop,
approved within a mandate and paid from the bank". Bills are grouped by
standing, **overdue** first, then **recorded** (the approval queue),
**approved** and **paid**, the soonest due first in each. Each row
shows:

- **Supplier**, and what the bill is **For** beneath it;
- **Due**, the day it must be paid by;
- **Total**, VAT included, in the bill's currency;
- **Status**: recorded, approved or paid, or overdue, in amber, once
  its due day has passed and it is not yet paid. Overdue is read from
  the due day, not set by anyone.

You can show the hidden columns: **Id** (`bi-0001` and up), **Their
reference**, **Category**, **Before VAT**, **VAT**, **Dated**,
**Recorded** and **Circle**.

A bill's page is titled by its supplier, with its id beneath. Its
properties are its **Status**, what it is **For**, **Their reference**,
its **Category**, the day it is **Dated** and the day it is **Due**. Its
**Overview** tab opens on its **Lines**: each line's **Description**,
**Quantity**, **Unit price**, **VAT** rate and **Amount**, then its VAT
by rate where it has more than one, and its totals, **Before VAT**,
**VAT** and **Total**; where the coop's province adds a second sales
tax, as Quebec's QST on the GST, each tax has its own rate column and
its own total. Below them are its **Notes**, where members
discuss it. Its activity shows who recorded it, who approved it and
when it was paid. Its **Postings** tab lists the journal entries it
posted.

In Lanterne, Julien recorded seven bills in October 2026, none yet
approved: among them Imprimerie du Parc's paper stock for Brand
(1 200 € and 240 € of VAT) and Atelier Lumen's studio rent for October
(900 € and 180 €).

## How to record a bill

1. In **Bills**, choose **New** (or press <kbd>C</kbd>).
2. Fill in **Supplier** (the suppliers already billing the coop are
   suggested), **Their reference** (the supplier's own number for the
   bill) and **What for**.
3. Set **Dated**, the date the bill bears; it starts at today. Leave
   **Due (30 days if empty)** blank to make it due thirty days after
   that date.
4. Pick a **Category**: Supplies (606), Rent and hire (613), Post,
   telecoms and software (626), Travel (6251) or Receptions (6257).
5. For each line, fill in its description, **Quantity**, **Unit price**
   and **VAT %** (20 by default). Use **Add a line** for more, and
   **Remove line** to drop one. In Quebec the rate field is **GST %**
   (5 by default), and each line also has **QST %** (9.975 by default);
   clear it on a line that bears no tax.
6. Choose **Record bill**.

The app works out each line's amount, the VAT by rate, the net and the
total. A bill's figures and lines never change once recorded: a bill
recorded wrong is for the supplier to correct.

If you record the same supplier's reference twice, the second merges
into the bill already recorded and nothing new is added. A bill
recorded with this form belongs to the assembly.

## How to approve a bill

1. Open a bill whose status is **recorded**.
2. Choose **Approve**.

The bill is approved today, for its whole total, and its charge is
posted to the journal in the same step: its category is debited by the
net and deductible VAT by the VAT, against what the coop owes its
suppliers (in France, `6xx` and `44566` against `401`). Each tax is
owed back in its own account: in Quebec the GST in `1250` and the QST
in `1260`. A tax nothing claims back, such as British Columbia's PST,
is charged to the category with the net. The page shows
the bill approved at once; if the approval is refused, it returns as it
was and says why.

## How to pay a bill

1. Open a bill whose status is **approved**.
2. Choose **Pay**.

The bill is paid today, for its whole total, and the payment is posted
in the same step: what the coop owes its suppliers is debited and the
bank credited (in France, `401` against `512`). A bill is approved and
paid once each, in that order.

## Who may

Powers come from a mandate, a collective mandate or a right the coop
adopts by motion, each over the circles it names.

- **Record a bill**: `record-bill`. In Lanterne, Julien as finance.
- **Approve a bill**: `approve-bill`, within the mandate's limit for
  the bill's whole total, and never on a bill you recorded yourself.
  In Lanterne, Camille as manager approves up to 5 000 € a bill, and
  Sofia, Brand's print buyer, approves Brand's bills up to 1 200 €.
  Imprimerie du Parc's bill comes to 1 440 €, so it is Camille's to
  approve.
- **Pay a bill**: `pay-supplier`, within the mandate's limit for the
  bill's whole total. In Lanterne, Julien as finance, up to 3 000 €.
- **Post the entry** an approval or payment carries: approving and
  paying also need `post-approved` over the bill's circle. Lanterne's
  assembly grants it to finance, the manager and, for Brand's bills,
  the print buyer.
- **Read bills**: you see the bills of the circles you read, and those
  in the circles where you may record, approve or pay bills.
- **Discuss a bill** in its Notes: `discuss` in the bill's circle, and
  being able to read it.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "who recorded *bill* may not approve it too. Ask another approver." | Someone else approves it. |
| "*bill* is approved already" (or paid already) | Nothing to do: it was approved or paid before. |
| "*bill* is recorded, and cannot become paid" | Approve it before paying it. |
| "*bill* moved on since it was read" | Someone acted on it meanwhile; reload the bill and act again if it still needs it. |
| "no bill *id*. Name a bill the coop holds." | The bill is not there, or you cannot read it. |
| The total is above your mandate's limit, or you lack the power in the bill's circle | Someone whose mandate covers the total, in that circle, approves or pays it. |
| "*period* is closed: *entry* cannot post into it" | The month is closed in the books; the period has to be open on the day you approve or pay. |
| "“*category*” is no category of bill" | Pick one of the listed categories. |
| "the jurisdiction stacks no levy *tax* on its VAT" | The coop's province adds no such tax; give the line only the taxes it does. |

## Where it connects

- [The journal](/books/journal/): approving a bill posts its charge
  and paying it posts the payment, each in the same step; the bill's
  **Postings** tab lists them, and each entry's page names the bill it
  charges or pays.
- [Accounts](/books/accounts/): the category, deductible VAT, the
  suppliers' account and the bank are accounts in the chart, and an
  approval or payment posts only into an open period.
