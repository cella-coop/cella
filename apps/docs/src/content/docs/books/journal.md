---
title: The journal
description: The coop's journal of balanced entries, where every movement of money is recorded once and never changed.
feats: [transaction]
sidebar:
  order: 2
---

The journal is the coop's record of every movement of money, as
double-entry entries. Each entry is a set of lines, each debiting or
crediting one account, and its debits always equal its credits. Every
balance and statement in the app is summed from the journal; nothing
stores a balance beside it.

## What you see

**Transactions** sits in the sidebar's Books group (a coop can arrange
its groups by motion). Its caption reads "The journal: every
transaction in order", and it lists entries month by month, the latest
first. Each row shows:

- **Label**: what the entry records, such as "Studio rent, 2026-10" or
  "Payment of F-2026-0049".
- **Date**: the accounting date.
- **Amount**: the sum of its debits, in its currency.
- **Category**: a chip naming the accounts it is about, green for money
  that came in, amber for money spent, plain for a move between
  balance-sheet accounts.

The entry's number (`je-0001` and up, with no gaps) and the entry it
corrects, if any, are hidden columns you can show.

An entry's page is titled by its label, with its number beneath. Its
properties are its **Date**, its **Receipt** (its place in the coop's
log) and, for a correction, the entry it **Corrects**. It opens on its
**Lines**: each line's **Account**, **Debit** and **Credit**, each
account linking to its page. Below them are its **Notes**, where
members discuss the entry. **Related** lists the entries that correct
it and the record it posts: the bill it charges or pays, the invoice
it issues, the expense it reimburses, the pay run it accrues or pays.

In Lanterne, the journal opens with je-0001, "Opening balances carried
over from the previous accounting tool", and runs through the invoices,
rent, payroll and VAT returns from July to October 2026.

## How an entry reaches the journal

You don't type entries into the journal page: the app does not offer
posting there. Each entry is posted by the feature whose event it
records, in the same step as that event:

- approving a bill charges it, and paying it pays the supplier from
  the bank ([Bills](/books/bills/));
- issuing an invoice, recording its payment or voiding it
  ([Invoices](/books/invoices/));
- approving an expense, and reimbursing it ([Expenses](/books/expenses/));
- approving a pay run, and paying it ([Payslips](/work/payslips/));
- distributing a year's surplus ([Returns](/books/returns/));
- a member's subscription, payments in, draws and capital repaid
  ([Accounts](/books/accounts/));
- entries carried over from the coop's previous tool by an import
  ([Imports](/work/imports/)).

If the entry is refused, the event is refused with it: a bill is never
approved without its charge in the books.

## Entries never change

Once posted, an entry is permanent. Nothing in the journal is edited
or deleted. A mistake is corrected by a new entry that names the one
it corrects; the correcting entry shows **Corrects** on its page, and
the corrected entry lists it under **Related** as "corrects it". An
entry can be corrected only once from the same starting point: a
second correction has to build on the latest one.

## Currency

Each entry carries one currency, the currency of the document it
posts. Today the journal is kept in the coop's base currency only, and
an entry in any other is refused until foreign exchange is built.

## Sales taxes

Each sales tax the coop charges or pays is posted to its own accounts.
In France or Spain that is the VAT alone. In Quebec the GST and the QST
stacked on it are each owed in their own account, `2200` and `2210`,
and each is claimed back on purchases, bills and expenses alike, in its
own, `1250` and `1260`, so each is filed apart, the GST with the Canada
Revenue Agency and the QST with Revenu Québec. In British Columbia,
Saskatchewan and Manitoba the provincial sales tax a sale collects is
owed in `2220` and filed apart too; what a purchase pays of it is never
claimed back, so it is charged with the purchase as its cost. The app sums what each tax collected, what is owed
back of it and what is owed, month by month, for its return.

## Lines that are personal

A line that is one person's own figure, such as a member's draw or the
capital they pay in, names that person. Its amount is their personal
data: the coop's log keeps only a sealed commitment to it, never the
figure itself.

## Who may

Powers come from a mandate, a collective mandate or a right the coop
adopts by motion.

- **Post an entry or correct one**: `record-entry`, with no limit,
  since keeping the books is a duty. In Lanterne, Julien holds it as
  finance.
- **Pay a supplier with no bill behind it**: `pay-supplier`, within
  the mandate's limit for the amount paid. In Lanterne, Julien as
  finance, up to 3 000 € a payment.
- **Post the entry another feature's approval or payment carries**:
  `post-approved`, over the circle of the record being approved or
  paid. It lets its holder post that entry and no other. In Lanterne
  the assembly grants it to finance, the manager, team leads for
  expenses, and Brand's print buyer for Brand's bills.
- **Read the journal**: whoever holds `record-entry`, `carry-books` or
  `close-period` reads every line. Every other member reads the lines
  on the coop's own accounts in the circles they read, and the lines on
  their own capital account. An entry shows wherever one of its lines
  does.
- **Discuss an entry** in its Notes: `discuss` in the entry's circle,
  and being able to read it.

## When it is refused

These refusals come back on the write that posts the entry, whichever
feature it is.

| Refused when | What fixes it |
|---|---|
| "*entry* does not balance: *n* lines debit *x* and credit *y* cents", or before the write is made only "*entry* does not balance: *n* lines", since some of its lines may post to accounts you cannot read | Post lines whose debits equal their credits. |
| "*entry* posts to *code*, which is no account" | Open the account in the chart first, or post to one that exists. |
| "*entry* is dated *day*, in no period of the books" | Date the entry in a period the books hold. |
| "*period* is closed: *entry* cannot post into it" | Date it in an open period. |
| "*entry* posts to *code*, a cash account: money moves through pay or payroll" | Move money through the write that pays it: a bill's, an expense's, a pay run's, or a payment to a supplier. |
| "an entry in *currency* is refused: the journal is kept in the coop's base, *base*, until foreign exchange is built: record it in *base*" | Record it in the base currency. |
| "*corrected* moved: its correction is *latest*, not *base*. Read its latest correction and correct again." | Someone corrected it since you read it; correct the latest correction. |

## Where it connects

- [Accounts](/books/accounts/): each line posts to an account in the
  chart; the journal checks the account exists and its period is open,
  and feeds every balance and the trial balance.
- [Bills](/books/bills/): a bill's approval and payment.
- [Invoices](/books/invoices/): an invoice's issue, payments and void.
- [Expenses](/books/expenses/): an expense's approval and
  reimbursement.
- [Returns](/books/returns/): a year's distribution, and the shares a
  member's part buys.
- [Payslips](/work/payslips/): a pay run's accrual and payment, and
  instalments of capital withheld from pay.
- Members' capital: subscriptions, payments in, draws and repayments,
  on their [capital accounts](/books/accounts/).
