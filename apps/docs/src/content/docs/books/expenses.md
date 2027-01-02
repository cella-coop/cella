---
title: Expenses
description: Claim back what you spent for the org, and approve, refuse or reimburse others' claims.
feats: [expense]
sidebar:
  order: 5
---

Expenses are what the org's workers spend for it from their own pocket and claim back. You claim an expense as a draft and submit it; someone with the power approves or refuses it; finance reimburses it from the bank. Approving and reimbursing each post an entry in the [journal](/books/journal/).

## What you see

**Expenses** is a board with one column per status: **draft**, **submitted**, **approved**, **reimbursed** and **refused**, the latest spent first. Each card shows who spent it, the amount and the day. Dragging a card into the next column makes that column's move, and a card's menu offers the same moves. A card only drops into a column its status can move to.

An expense's page is titled by what it was for, with its number (such as ex-0001) beneath. It shows:

- **Properties**: status, category, the receipt reference, the member who claimed it, and who approved or refused it.
- **Claim**: **Before VAT**, **VAT**, each tax the org's province adds on it, such as Quebec's **QST**, and **Claimed**, the day it was spent, and how far it has come, for example "A draft: submit it to claim it." or "Approved on *(day)*, waiting to be reimbursed."
- **Draft**: while it is a draft, and only to the member who claimed it, its fields to edit (see below).
- **Billed on to**: the project it was spent for, if any (see below).
- **Notes**: the expense's discussion.
- The **Receipts** tab: its receipt files, and a form to attach another.
- The **Postings** tab: the journal entries its approval and reimbursement posted.
- The next move as a button: **Submit** for a draft, **Approve** and **Refuse** once submitted, **Reimburse** once approved.

## How to claim an expense

1. In **Expenses**, open the new expense form.
2. Fill in **What for** and **Spent on** (today by default; it cannot be a future day).
3. Pick the **Category**, the account the expense is charged to. The form offers your country's: in France, Travel, Missions, Receptions, Supplies, or Post, telecoms and software; in Canada and the United States, Travel, Meals and entertainment, Office supplies, Telephone, internet and postage, or Software and subscriptions; in Spain, Travel and other services, Receptions, Supplies, or Utilities and telecoms.
4. Give the **Amount before VAT** and any **Deductible VAT**. In Canada the VAT is the GST or HST, and where the province adds a tax of its own, such as Quebec's **QST**, give what the receipt shows of it in its own field; leave it empty if the receipt shows none.
5. Attach the **Receipt**, a photo or PDF, if you have it to hand. Where the org has not installed [files](/work/files/), you type a reference to the receipt instead.
6. Select **Add expense**. It is saved as a draft.
7. When it is ready, open it and select **Submit**, or drag its card to **submitted**.

Once submitted, its figures never change.

## How to edit a draft

1. Open the draft. Its **Draft** panel holds what you claimed: **What for**, **Spent on**, **Category**, **Amount before VAT**, **Deductible VAT**, each tax the org's province adds on it, such as Quebec's **QST**, and **Receipt**, its categories those of the org's country.
2. Change what you need and select **Change draft**.

The page shows the change at once: the title, the amounts and the day read what you typed. If it is refused, the page goes back to what was saved and a mark after its fields says why. Only the member who claimed it sees the panel, and only while it is a draft: once it is submitted, it is gone.

## How to attach a receipt later

Open the expense's **Receipts** tab, choose the file and select **Attach**. Only the member who claimed it may attach a receipt, and not once it is refused or reimbursed.

## How to file an expense under a project

In the **Billed on to** panel, choose the project and select **File**. Filing it again under another project replaces the first. An expense under no project is the org's own. You file only your own expenses, while they are still open, under a project that is not archived.

## How to approve, refuse or reimburse

Your inbox lists each expense submitted by someone else that you may approve today, as "Approve" and its label, and each approved one you may reimburse, as "Reimburse" and its label.

1. Open the expense, or find its card on the board.
2. Select **Approve** or **Refuse**, or drag the card to that column.
3. Once it is approved, whoever reimburses selects **Reimburse**, or drags it to **reimbursed**, when the money has left the bank.

Approving charges the expense to its category and records what is owed to the member, every tax included. Each tax the org claims back goes to its own account, in Quebec the GST to `1250` and the QST to `1260`, and is filed apart; a tax nothing claims back, such as British Columbia's PST, is charged to the category with the expense; reimbursing pays that from the bank. No one decides their own expense.

## Who may

- **Claim, edit a draft, submit, attach a receipt**: **claim-expense**, used only for your own expenses. Storing a receipt also takes **upload-file**.
- **File under a project**: **claim-expense** for your own expense, and **charge-project** over the project's circle.
- **Approve**: **approve-expense** over the expense's circle, within its mandate's limit for the expense's total and its budget for the month or year, and **post-approved** there to post the entry.
- **Refuse**: **approve-expense** over the expense's circle.
- **Reimburse**: **reimburse-expense** within its mandate's limit, and **post-approved**.
- **See an expense**: whoever reads its circle, and whoever holds approve-expense or reimburse-expense over it. A receipt opens to the member it is about, who uploaded it, and holders of those two powers.

The org grants powers by a mandate it adopts by motion (see [motions](/deciding/motions/)), and the expenses feature must be enabled in the circle. In Lanterne:

- the members of Web, Brand, Marketing and Operations claim their own expenses, and each hire makes its worker a member of one of them, so every employee claims, member of the org or not;
- each circle's lead approves within 1 000 € a month of their own; Camille, as manager, approves up to 2 000 € an expense;
- Julien, as finance, reimburses up to 3 000 € at a time;
- a project member files their expenses onto the project they work on, and finance onto any project;
- by the org's rule, only a person, never an agent, approves, refuses or reimburses an expense.

For example, Chloé's taxi back from the Nuvola workshop was refused by Malik, Marketing's lead, and Yusuf's train to Lyon was approved by Camille and reimbursed.

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*(expense)* is another member's expense, and a member claims, edits and submits only their own" | "Sign in as the member who spent it." |
| "an expense on *(day)* is in the future" | "Date it *(today)* or earlier." |
| "*(expense)* is submitted, and only a draft is edited" | "Edit a draft: a submitted claim's figures never change." |
| "*(expense)* moved on since it was read" | It was submitted while you edited it: open it again. |
| "the claimant may not decide their own expense, *(expense)*" | "Ask another approver." |
| "the approver's approvals this month come to *(amount)* in minor units of *(currency)*, beyond their approve-expense budget of *(budget)*" | "Have it approved by someone whose approve-expense budget allows it." |
| "the actor holds no mandate for approve-expense up to *(amount)* …" | The message names the mandate and its limit; a motion raising the limit, or a tenure of a role holding it up to that amount, would allow it. |
| "*(expense)* is *(status)*, and cannot become *(status)*" | Move it along its steps: submit a draft, decide a submitted one, reimburse an approved one. |
| "*(expense)* is *(status)*", attaching a receipt or filing under a project | "Attach it to an expense still open." or "File an expense still open." |
| "*(project)* was archived on *(day)*" | "File it under a live project." |
| "*(op)* is a command only a person makes, by the org's rule *(policy)*, and the actor is an agent" | A person makes it, or a motion of the assembly ending the rule lets an agent make it. |
| "no expense *(number)*" | "Name an expense the org holds." You also see this for an expense you cannot read. |
| "the jurisdiction stacks no levy *(tax)* on its VAT" | The org's province adds no such tax; give the expense only the taxes it does. |
| "*(expense)* moved on since it was read" | Someone else moved it first; reload the page. |

## Where it connects

- [Journal](/books/journal/): approval and reimbursement post their entries, listed in the **Postings** tab and linked from the entry's page.
- [Accounts](/books/accounts/): each category is an account, and entries post only into an open period.
- [Membership](/work/membership/): the board names who claimed each expense, and a person's expenses are a jump from their page.
- [Files](/work/files/): receipts are kept as files.
- [Projects](/work/projects/): a project's **Budget** tab lists **Expenses to bill on**, with their **Approved** and **Pending** totals, which are withheld when too few people spent for the project for open books to share them.
