---
title: Invoices
description: Issue an invoice, mark it sent, record what clients pay, and void one that is wrong.
feats: [invoice]
sidebar:
  order: 4
---

Invoices are what the coop bills its clients. You issue an invoice, mark it sent, record each payment against it, and void it if it is wrong. Every issue, payment and void also posts its entry in the [journal](/books/journal/).

## What you see

**Invoices** lists every invoice you can read, grouped by standing: overdue first, then partial, unpaid, paid, overpaid and voided, the soonest due first in each group. Each row shows the invoice number, whom it bills, its label, what is still owed, its due day and its standing. The calendar view places each invoice on the day it is due.

An invoice's page is titled by its label, with its number beneath. It shows:

- **Properties**: whom it bills, its standing, the days it was issued and sent, the billing address, and once voided, the day and **Why**.
- **Lines**: each line's description, quantity, unit price, VAT rate and amount, with **Net**, **VAT** and **Total** under them. Where the coop's province adds a second sales tax on top of the federal one, as Quebec's QST on the GST, each tax has its own rate column and its own total: **GST**, **QST**, then **Total**.
- **Payments**: **Paid**, **Owed** (marked when overdue), **Credit owed back** if a client paid too much, the due day, and each payment with its day, bank reference, method and amount.
- **Project** and **Client**, when those features are installed (see below).
- **Notes**: the invoice's discussion.
- The **Postings** tab: the journal entries the invoice posted, the **Record a payment** form and the **Void** form.
- **Download PDF** under Related: the invoice as issued, with the coop's legal mentions on every page. A voided invoice prints "VOID" and its date.

Paid, partial, unpaid, overdue and overpaid are not steps you take: the app reads them from the payments, the total and the due day.

## How to issue an invoice

1. In **Invoices**, open the new invoice form.
2. Pick the **Series**. It shows the next number, for example "F-2026, next 0059".
3. Fill in **Bill to** (names billed before are suggested), **Billing address** and **Label**.
4. Set **Due**, or leave it empty for 30 days after issue.
5. For each line, give a description, **Quantity**, **Unit price** and **VAT %** (20 by default). Use **Add a line** and **Remove line** as needed. In Quebec the rate field is **GST %** (5 by default), and each line also has **QST %** (9.975 by default); clear it on a line that bears no tax.
6. Select **Issue invoice**.

The app numbers the invoice next in its series, dates it today, and works out the net, VAT and total from the lines, each tax on its own where there are two. It copies the coop's legal particulars onto it as they stand that day; in Quebec its PDF prints the coop's QST registration number beside its GST/HST registration number, which a client needs to claim the QST back. An issued invoice never changes: to correct one, void it and issue a new one.

## How to mark an invoice sent

On the invoice's page, select **Mark sent**. The app records the day. A voided invoice cannot be sent, and the button is gone once the invoice is sent or voided.

## How to record a payment

1. Open the invoice's **Postings** tab.
2. Under **Record a payment**, fill in **Received on**, **Amount**, **Method** (transfer, card, cheque or cash) and **Bank reference**.
3. Select **Record payment**.

Payments add up in any order. If you record the same bank reference twice for one invoice, the app merges them into one payment and posts nothing more. A payment above what is owed is accepted: the extra shows as **Credit owed back**, and the invoice reads as overpaid.

## How to void an invoice

1. Open the invoice's **Postings** tab.
2. Under **Void**, write **Why**.
3. Select **Void and post a credit note**.

The invoice keeps its number, and the void posts a credit note that reverses its issue. An invoice that has received any payment cannot be voided.

In Lanterne, F-2026-0050 was voided the day after it was issued, before any payment: "wrong amount; reissued as F-2026-0051 at the solidarity rate". Vélo Solidaire has since paid half of F-2026-0051, so it reads as partial.

## How to name the client and the project

- **Client**: in the invoice's properties, pick the contact it bills. Only contacts with the client role are offered. The link changes nothing printed on the invoice, which keeps the name and address it was issued with.
- **Project**: in the **Project** panel, choose a project and select **Name project** (or **Move to project** if one is already named).

## Who may

- **Issue, mark sent, void**: **issue-invoice** over the invoice's circle. Issuing and voiding post entries, so they also need **post-approved** there.
- **Record a payment**: **record-receipt** over the invoice's circle.
- **Name the client**: **issue-invoice**, and **edit-contact** over the contact's circle.
- **Name the project**: **issue-invoice**, and **charge-project** over the project's circle.
- **Write in Notes**: **discuss** in the invoice's circle.

The coop grants these powers by a mandate it adopts by motion (see [motions](/deciding/motions/)). The invoices feature must also be enabled in the circle. In Lanterne, the finance role, held by Julien, holds issue-invoice, record-receipt, post-approved and charge-project.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*(invoice)* does not issue without *(what is missing)*: an issued invoice is corrected only by a void" | "Give it each before it is issued, the seller's by particulars the assembly adopts." A name and address billed are required, as are the coop's legal name, form, seat, SIREN and registry, its VAT number when a line carries VAT, and in Quebec its QST number when a line carries the QST: the assembly gives it on the **Organization** settings page by motion. |
| "the jurisdiction stacks no levy *(tax)* on its VAT" | The coop's province adds no such tax; give the line only the taxes it does. |
| "*(invoice)* leaves a gap: *(earlier number)* was never issued" | "Issue *(earlier number)* first." |
| "*(invoice)* is dated before an earlier number of *(series)*" | "Issue it on or after the day of the number before it." |
| "*(invoice)* has a payment, so it is not voided" | "Refund or apply what was paid." |
| "*(contact)* is no client, so no invoice bills it: set its client role on its page first" | Give the contact the client role on its page. |
| "*(period)* is closed: *(entry)* cannot post into it" | The day falls in a closed period of the [books](/books/accounts/); entries post only into an open one. |
| "no invoice *(number)*" | "Name an invoice the coop holds." You also see this for an invoice you cannot read. |
| "*(invoice)* moved on since it was read" | Someone else changed it first; reload the page and try again. |
| "the actor holds no mandate for *(power)* over *(circle)*'s records …" | The message ends with what would allow it, such as a tenure of a role holding the power or a motion granting it. |

## Where it connects

- [Journal](/books/journal/): each issue, payment and void posts its entry, listed in the **Postings** tab and linked from the entry's page. Each tax is owed in its own account: in Quebec the GST in `2200` and the QST in `2210`.
- [Accounts](/books/accounts/): entries post only into an open period.
- [Contacts](/work/contacts/): a client's page has an **Invoices** tab and shows what it owes; the contacts list has **Owes** and **Credit** columns.
- [Projects](/work/projects/): a project's **Budget** tab lists the invoices billing its work, with their net, and its page shows what was **Invoiced**.
