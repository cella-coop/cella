---
title: Files
description: The files the org keeps, its own papers and members' receipts, each uploaded once and never changed.
feats: [file]
sidebar:
  order: 9
---

Files are what the org keeps on file: its own papers, such as its signed statutes, and members' receipts. A file is uploaded once and never changes; the log keeps a fingerprint of its content (its BLAKE3 hash), so anyone can check it is the file that was uploaded.

## What you see

**Files** is not in the sidebar, since a file belongs to the record it is attached to: reach it from the command menu. It lists every file you may open, grouped by kind (receipt, employment record, personal record, the org's), the latest uploaded first, with who uploaded it (**By**), its **Size** and the day it was **Uploaded**.

A file's page opens on the **File** panel, its **Name**, **Type** and **Size**, with **Open** at its right, then **Notes**, a discussion of the file in the block editor. Its properties show its **Kind**, **Type**, **Uploaded**, **By**, whom it **Concerns** for a personal file, and its **BLAKE3**. Where a personal file was erased, the panel says its bytes were erased and the record of it stays.

In Lanterne, the org keeps its statutes as adopted in 2024 (`statutes-lanterne-2024.pdf`), and Sofia's and Chloé's receipts sit on their October expenses.

## How to upload a file of the org's own

1. Open **Files** from the command menu and press **New**.
2. Choose the **File** and press **Upload**.

It shows in the list once it is stored. A file holds at most 10 MiB.

Receipts, contracts and members' records do not come in here: they come in where they belong, on the expense, the worker or the member. A record's own files are its attachments; see [Attachments](/starting/attachments/).

## How to attach a receipt to an expense

When you claim an expense, the **New** form on **Expenses** takes a **Receipt** beside the claim (a photo or a PDF), and **Add expense** stores both at once. To add one later:

1. Open the expense and go to its **Receipts** tab.
2. Choose the file under **A receipt for** *expense* (or **Another receipt**) and press **Attach**.

The tab lists each receipt with its **Type** and the day it was **Attached**; clicking one opens it. See [Expenses](/books/expenses/).

## Showing a file inside a document

In the block editor, type `/` and choose **File**, then pick the file. The document shows a card with the file's name, kind, type and size, and **Open**. See [Documents](/work/documents/).

## Who may open a file

- The org's own files: anyone who reads the circle that keeps them.
- A receipt: the member it concerns, whoever uploaded it, and whoever approves or reimburses expenses. In Lanterne, Julien, as finance, opens Sofia's receipt; Thomas does not.

A file you may not open does not appear to you at all.

## Who may

| Action | Power | In Lanterne |
|---|---|---|
| Upload a file of the org's own | upload-file | every circle's members, by the org's grant |
| Attach a receipt to an expense | claim-expense, and upload-file | the members of Web, Brand, Marketing and Operations, where each hire makes its worker a member, by the org's grants |
| Write a file's notes | discuss | every seat, in every circle |

## When it is refused

| Refused when | What fixes it |
|---|---|
| "*name* holds *n* MiB; a file holds at most 10 MiB" | Upload a smaller file, such as a compressed scan. |
| "*expense* is another member's expense, and a receipt is attached only to one's own" | Attach it to an expense of your own. |
| "*expense* is reimbursed" (or refused) | Attach it to an expense still open. |
| "no expense *id*. Name an expense the org holds." | Open the expense from its list and attach it there. |

## Where it connects

- [Expenses](/books/expenses/): receipts on a claim.
- [Documents](/work/documents/): a file shown inside a document.
- [Attachments](/starting/attachments/): files attached to any record.
